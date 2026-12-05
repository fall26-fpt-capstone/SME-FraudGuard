const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');

const LCS_ROOT = path.resolve(__dirname, '..');
const LANDING_ROOT = path.resolve(__dirname, '../../LCS_landingpage');
const moduleCache = new Map();

function resolveTsModulePath(rootDir, fromDir, spec) {
  const base = spec.startsWith('@/')
    ? path.join(rootDir, 'src', spec.slice(2))
    : path.resolve(fromDir, spec);
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  throw new Error(`Cannot resolve module "${spec}" from "${fromDir}"`);
}

function loadFromRoot(rootDir, relative, imports = {}) {
  const filename = path.isAbsolute(relative)
    ? relative
    : path.join(rootDir, relative);
  const hasOverrides = Object.keys(imports).length > 0;
  if (!hasOverrides && moduleCache.has(filename)) {
    return moduleCache.get(filename);
  }
  const source = fs.readFileSync(filename, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  if (!hasOverrides) {
    moduleCache.set(filename, mod.exports);
  }

  const localRequire = (spec) => {
    if (spec in imports) return imports[spec];
    if (spec.endsWith('.css')) {
      return new Proxy(
        {},
        {
          get: (_, prop) =>
            prop === '__esModule' || prop === 'then' || typeof prop === 'symbol'
              ? undefined
              : String(prop),
        },
      );
    }
    if (spec === 'lucide-react' || spec === 'recharts') {
      return new Proxy({}, { get: () => () => null });
    }
    if (spec.startsWith('@/') || spec.startsWith('.')) {
      return loadFromRoot(
        rootDir,
        resolveTsModulePath(rootDir, path.dirname(filename), spec),
        imports,
      );
    }
    return require(spec);
  };

  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`,
    { filename },
  );
  fn(mod.exports, localRequire, mod, filename, path.dirname(filename));
  if (!hasOverrides) {
    moduleCache.set(filename, mod.exports);
  }
  return mod.exports;
}

const loadLcs = (rel, imports) => loadFromRoot(LCS_ROOT, rel, imports);
const loadLanding = (rel, imports) => loadFromRoot(LANDING_ROOT, rel, imports);

function makeStatefulHarness() {
  const instances = new Map();
  let activeInstance = null;
  let pendingEffects = [];

  function depsChanged(prev, next) {
    if (!prev || !next) return true;
    if (prev.length !== next.length) return true;
    for (let i = 0; i < prev.length; i += 1) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  }

  function getInstance(id) {
    if (!instances.has(id)) {
      instances.set(id, {
        states: [],
        refs: [],
        memos: [],
        effectDeps: [],
        cleanups: [],
        sIdx: 0,
        rIdx: 0,
        mIdx: 0,
        eIdx: 0,
      });
    }
    return instances.get(id);
  }

  const mockReact = {
    ...React,
    useState(init) {
      const inst = activeInstance;
      const i = inst.sIdx++;
      if (!(i in inst.states)) {
        inst.states[i] = typeof init === 'function' ? init() : init;
      }
      return [
        inst.states[i],
        (next) => {
          inst.states[i] =
            typeof next === 'function' ? next(inst.states[i]) : next;
        },
      ];
    },
    useRef(init) {
      const inst = activeInstance;
      const i = inst.rIdx++;
      if (!(i in inst.refs)) {
        inst.refs[i] = { current: init };
      }
      return inst.refs[i];
    },
    useMemo(factory, deps) {
      const inst = activeInstance;
      const i = inst.mIdx++;
      if (!inst.memos[i] || depsChanged(inst.memos[i].deps, deps)) {
        inst.memos[i] = { value: factory(), deps };
      }
      return inst.memos[i].value;
    },
    useCallback(fn, deps) {
      return mockReact.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const inst = activeInstance;
      const i = inst.eIdx++;
      if (!(i in inst.effectDeps) || depsChanged(inst.effectDeps[i], deps)) {
        inst.effectDeps[i] = deps;
        pendingEffects.push({ inst, i, fn });
      }
    },
  };

  function resolveElementTree(node, pathKey = 'root') {
    if (node === null || node === undefined || typeof node === 'boolean') {
      return node;
    }
    if (typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) {
      return node.map((child, idx) =>
        resolveElementTree(child, `${pathKey}.${child?.key ?? idx}`),
      );
    }
    if (node.type === React.Fragment) {
      return resolveElementTree(node.props?.children, pathKey);
    }
    if (typeof node.type === 'function') {
      const compName = node.type.displayName || node.type.name || 'Anon';
      const instKey = `${pathKey}:${compName}`;
      const prevInst = activeInstance;
      const inst = getInstance(instKey);
      inst.sIdx = 0;
      inst.rIdx = 0;
      inst.mIdx = 0;
      inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prevInst;
      return resolveElementTree(rendered, instKey);
    }
    if (node.props && node.props.children !== undefined) {
      return {
        ...node,
        props: {
          ...node.props,
          children: resolveElementTree(node.props.children, pathKey),
        },
      };
    }
    return node;
  }

  return {
    mockReact,
    render(renderRootFn) {
      pendingEffects = [];
      const rootInst = getInstance('__root__');
      rootInst.sIdx = 0;
      rootInst.rIdx = 0;
      rootInst.mIdx = 0;
      rootInst.eIdx = 0;
      activeInstance = rootInst;
      const rawTree = renderRootFn();
      activeInstance = null;
      const resolved = resolveElementTree(rawTree, '__root__');
      const effects = pendingEffects;
      pendingEffects = [];
      for (const eff of effects) {
        if (typeof eff.inst.cleanups[eff.i] === 'function') {
          eff.inst.cleanups[eff.i]();
        }
        eff.inst.cleanups[eff.i] = eff.fn();
      }
      return resolved;
    },
    unmount() {
      for (const inst of instances.values()) {
        for (const cleanup of inst.cleanups) {
          if (typeof cleanup === 'function') cleanup();
        }
      }
      instances.clear();
    },
  };
}

function findNodes(node, predicate, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, acc);
    return acc;
  }
  if (predicate(node)) acc.push(node);
  const children = node.props?.children;
  if (children !== undefined) findNodes(children, predicate, acc);
  return acc;
}

function flattenText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (typeof node === 'object' && node.props) {
    return flattenText(node.props.children);
  }
  return '';
}

function renderHtml(tree) {
  return renderToStaticMarkup(tree)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

async function settleHarness(renderFn) {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
    renderFn();
  }
  return renderFn();
}

function createContractConsultationStore(initialItems = []) {
  const records = initialItems.map((item) => ({ ...item }));
  let clockCounter = 1;
  const calls = [];

  return {
    calls,
    records,
    async submitPublic(payload) {
      calls.push({ op: 'POST /api/v1/consultation-requests', payload });
      const ts = `2026-12-02T03:${String(10 + clockCounter++).padStart(2, '0')}:00Z`;
      const created = {
        id: crypto.randomUUID(),
        enterpriseName: payload.enterpriseName,
        contactName: payload.contactName,
        contactEmail: payload.contactEmail,
        contactPhone: payload.contactPhone,
        website: payload.website,
        message: payload.message,
        status: 'PENDING',
        version: 0,
        createdAt: ts,
        updatedAt: ts,
        consultedAt: null,
        consultedBy: null,
      };
      records.push(created);
      return created;
    },
    async listAdmin(query) {
      calls.push({ op: 'GET /api/v1/consultation-requests', query: { ...query } });
      const filtered = [...records]
        .filter((r) => (query.status === 'ALL' ? true : r.status === query.status))
        .sort((a, b) => {
          const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
          if (diff !== 0) return diff;
          return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
        });
      const totalElements = filtered.length;
      const totalPages =
        totalElements === 0 ? 0 : Math.ceil(totalElements / query.size);
      const start = query.page * query.size;
      const items = filtered.slice(start, start + query.size).map((r) => ({ ...r }));
      return {
        items,
        page: query.page,
        size: query.size,
        totalElements,
        totalPages,
      };
    },
    async markConsultedAdmin(id, payload, actorId = '99999999-9999-4999-8999-999999999999') {
      calls.push({
        op: `POST /api/v1/consultation-requests/${id}/consult`,
        payload: { ...payload },
      });
      const idx = records.findIndex((r) => r.id === id);
      if (idx < 0) {
        const err = new Error('Not found');
        err.status = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (records[idx].version !== payload.version) {
        const err = new Error('Version conflict');
        err.status = 409;
        err.code = 'CONFLICT';
        throw err;
      }
      const ts = `2026-12-02T04:${String(10 + clockCounter++).padStart(2, '0')}:00Z`;
      const updated = {
        ...records[idx],
        status: 'CONSULTED',
        version: records[idx].version + 1,
        updatedAt: ts,
        consultedAt: ts,
        consultedBy: actorId,
      };
      records[idx] = updated;
      return { ...updated };
    },
  };
}

test('1. Phân quyền, điều hướng và trang mặc định: chỉ Platform Admin có mục Yêu cầu tư vấn; giữ nguyên trang mặc định sau đăng nhập', () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const { getSectionsForRole } = loadLcs('src/routes/navigation.ts');
  const { getRoleHomeView } = loadLcs('src/routes/role-home.ts');
  const { canAccessView } = loadLcs('src/utils/permissions.ts');

  assert.equal(getRoleHomeView('Platform Admin'), 'platform-health');
  assert.equal(canAccessView('Platform Admin', 'consultation-requests'), true);

  for (const role of [
    'Implementation Staff',
    'SME Admin',
    'Operator',
    'Investigator',
    'Viewer',
  ]) {
    assert.equal(
      canAccessView(role, 'consultation-requests'),
      false,
      `Role ${role} must not access consultation-requests`,
    );
    const items = getSectionsForRole(role, translations.vi).flatMap(
      (sec) => sec.items,
    );
    assert.equal(
      items.some((i) => i.id === 'consultation-requests'),
      false,
      `Role ${role} sidebar must not show consultation-requests`,
    );
  }

  const adminVi = getSectionsForRole('Platform Admin', translations.vi)[0].items;
  const adminEn = getSectionsForRole('Platform Admin', translations.en)[0].items;
  assert.equal(
    adminVi.find((i) => i.id === 'consultation-requests')?.label,
    'Yêu cầu tư vấn',
  );
  assert.equal(
    adminEn.find((i) => i.id === 'consultation-requests')?.label,
    'Consultation requests',
  );
});

test('2. Landing page form: kiểm tra trường bắt buộc, ít nhất 1 kênh liên hệ, website tùy chọn (dienminhhoa.vn), chặn bấm liên tiếp và giữ nguyên dữ liệu khi gửi lỗi', async () => {
  const landingValidation = loadLanding('src/app/Landing.tsx');
  const { validateConsultationInput } = landingValidation;

  // Missing required fields + missing both email and phone
  const emptyCheck = validateConsultationInput({
    enterpriseName: '  ',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    website: '',
    message: '',
  });
  assert.equal(emptyCheck.ok, false);
  assert.ok(emptyCheck.fieldErrors.enterpriseName);
  assert.ok(emptyCheck.fieldErrors.contactName);
  assert.ok(emptyCheck.fieldErrors.contactEmail);
  assert.ok(emptyCheck.fieldErrors.contactPhone);
  assert.ok(emptyCheck.fieldErrors.message);
  assert.equal(emptyCheck.fieldErrors.website, undefined);

  // Valid with phone ONLY + optional website dienminhhoa.vn
  const phoneOnlyCheck = validateConsultationInput({
    enterpriseName: 'Công ty TNHH Điện Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: '',
    contactPhone: '0909 123 456',
    website: 'dienminhhoa.vn',
    message: 'Cần tư vấn kiểm soát giao dịch.',
  });
  assert.equal(phoneOnlyCheck.ok, true);
  assert.deepEqual(phoneOnlyCheck.payload, {
    enterpriseName: 'Công ty TNHH Điện Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: null,
    contactPhone: '0909 123 456',
    website: 'dienminhhoa.vn',
    message: 'Cần tư vấn kiểm soát giao dịch.',
  });

  // Invalid website rejected; https:// website accepted
  const badWeb = validateConsultationInput({
    enterpriseName: 'Điện Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: 'hoa@dienminhhoa.vn',
    contactPhone: '',
    website: 'khong hop le',
    message: 'Tư vấn gói AI.',
  });
  assert.equal(badWeb.ok, false);
  assert.ok(badWeb.fieldErrors.website);

  const fullUrlWeb = validateConsultationInput({
    enterpriseName: 'Điện Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: 'hoa@dienminhhoa.vn',
    contactPhone: '',
    website: 'https://dienminhhoa.vn/gioi-thieu',
    message: 'Tư vấn gói AI.',
  });
  assert.equal(fullUrlWeb.ok, true);

  // Component interaction: validation errors, duplicate-submit guard, and error preserving draft
  let submitCalls = 0;
  let resolveSubmit;
  let rejectSubmit;
  let nextMode = 'hang_then_fail';

  const harness = makeStatefulHarness();
  try {
    const Landing = loadLanding('src/app/Landing.tsx', {
      react: harness.mockReact,
    }).default;

    const renderLanding = () =>
      harness.render(() =>
        Landing({
          submitConsultation: () => {
            submitCalls += 1;
            if (nextMode === 'hang_then_fail') {
              return new Promise((resolve, reject) => {
                resolveSubmit = resolve;
                rejectSubmit = reject;
              });
            }
            return Promise.resolve();
          },
        }),
      );

    let tree = renderLanding();
    const getForm = (t) => findNodes(t, (n) => n.type === 'form')[0];

    // Submit empty -> 0 API calls, aria-invalid on required inputs
    getForm(tree).props.onSubmit({ preventDefault() {} });
    tree = renderLanding();
    assert.equal(submitCalls, 0);
    const enterpriseInput0 = findNodes(
      tree,
      (n) => n.type === 'input' && n.props.name === 'enterpriseName',
    )[0];
    assert.equal(enterpriseInput0.props['aria-invalid'], true);

    // Fill fields including website & multiline message
    const setInput = (name, value) => {
      const node = findNodes(
        tree,
        (n) =>
          (n.type === 'input' || n.type === 'textarea') && n.props.name === name,
      )[0];
      node.props.onChange({ target: { value } });
      tree = renderLanding();
    };
    setInput('enterpriseName', 'Công ty TNHH Điện Minh Hòa');
    setInput('contactName', 'Nguyễn Văn Hòa');
    setInput('contactEmail', 'hoa@dienminhhoa.vn');
    setInput('website', 'dienminhhoa.vn');
    setInput('message', 'Cần tư vấn cảnh báo giao dịch đêm.\nƯu tiên gói có dự phòng.');

    // Rapid double-submit while in-flight -> called once, submit button disabled & aria-busy
    const submitPromise1 = getForm(tree).props.onSubmit({ preventDefault() {} });
    tree = renderLanding();
    const submitBtnInFlight = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.type === 'submit',
    )[0];
    assert.equal(submitBtnInFlight.props.disabled, true);
    assert.equal(submitBtnInFlight.props['aria-busy'], true);

    getForm(tree).props.onSubmit({ preventDefault() {} });
    assert.equal(submitCalls, 1, 'Duplicate submit while pending must be blocked');

    // Reject API -> draft is preserved verbatim, NO fake success shown
    rejectSubmit(new Error('Network timeout'));
    await submitPromise1;
    tree = renderLanding();

    const htmlAfterFail = renderHtml(tree);
    assert.equal(htmlAfterFail.includes('Đã gửi yêu cầu tư vấn'), false);
    assert.equal(
      htmlAfterFail.includes('Nội dung bạn đã nhập vẫn được giữ nguyên'),
      true,
    );
    assert.equal(
      findNodes(tree, (n) => n.props?.name === 'enterpriseName')[0].props.value,
      'Công ty TNHH Điện Minh Hòa',
    );
    assert.equal(
      findNodes(tree, (n) => n.props?.name === 'website')[0].props.value,
      'dienminhhoa.vn',
    );
    assert.equal(
      findNodes(tree, (n) => n.props?.name === 'message')[0].props.value,
      'Cần tư vấn cảnh báo giao dịch đêm.\nƯu tiên gói có dự phòng.',
    );
    void resolveSubmit;
  } finally {
    harness.unmount();
  }
});

test('3. Luồng xuyên suốt Landing -> Platform Admin Dashboard: gửi form -> tìm trong Chưa tư vấn -> mở chi tiết xem website & nội dung dài không đổi trạng thái -> lỗi khi lưu giữ trạng thái cũ -> lưu thành công biến mất khỏi Chưa tư vấn, sang Đã tư vấn và giữ nguyên sau khi tải lại', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const store = createContractConsultationStore([
    {
      id: 'a0000000-0000-4000-8000-000000000001',
      enterpriseName: 'Doanh nghiệp Đã Tư Vấn Trước Đó',
      contactName: 'Phạm Minh Anh',
      contactEmail: 'anh@old.vn',
      contactPhone: null,
      website: null,
      message: 'Yêu cầu cũ đã xử lý.',
      status: 'CONSULTED',
      version: 1,
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: '2026-12-01T09:00:00Z',
      consultedAt: '2026-12-01T09:00:00Z',
      consultedBy: '99999999-9999-4999-8999-999999999999',
    },
  ]);

  // Step A: Submit from Landing page into shared contract store
  const landingHarness = makeStatefulHarness();
  try {
    const Landing = loadLanding('src/app/Landing.tsx', {
      react: landingHarness.mockReact,
    }).default;
    const renderLanding = () =>
      landingHarness.render(() =>
        Landing({
          submitConsultation: (payload) => store.submitPublic(payload),
        }),
      );

    let lTree = renderLanding();
    const setField = (name, value) => {
      findNodes(
        lTree,
        (n) =>
          (n.type === 'input' || n.type === 'textarea') && n.props.name === name,
      )[0].props.onChange({ target: { value } });
      lTree = renderLanding();
    };
    setField('enterpriseName', 'Công ty TNHH Điện Minh Hòa');
    setField('contactName', 'Nguyễn Văn Hòa');
    setField('contactEmail', 'hoa@dienminhhoa.vn');
    setField('contactPhone', '0909123456');
    setField('website', 'dienminhhoa.vn');
    setField(
      'message',
      'Dòng 1: Đối soát giao dịch QR tại 12 cửa hàng.\nDòng 2: Cảnh báo đơn vượt hạn mức sau 22h và quy trình duyệt 2 cấp.',
    );

    await findNodes(lTree, (n) => n.type === 'form')[0].props.onSubmit({
      preventDefault() {},
    });
    lTree = renderLanding();
    const successHtml = renderHtml(lTree);
    assert.equal(successHtml.includes('Đã gửi yêu cầu tư vấn'), true);
    assert.equal(successHtml.includes('Chưa tư vấn'), false);
    assert.equal(successHtml.includes('Mã tiếp nhận'), false);
    assert.equal(successHtml.includes('Gửi yêu cầu khác'), true);
    assert.equal(store.records.length, 2);
    assert.equal(store.records[1].status, 'PENDING');
  } finally {
    landingHarness.unmount();
  }

  // Step B: Platform Admin opens Consultation Requests view
  let failNextMark = true;
  const adminHarness = makeStatefulHarness();
  try {
    const { PlatformConsultationRequestsView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
      {
        react: adminHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: 'vi',
            t: translations.vi,
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );

    const renderAdmin = () =>
      adminHarness.render(() =>
        PlatformConsultationRequestsView({
          viewerRole: 'PLATFORM_ADMIN',
          loadPage: (q) => store.listAdmin(q),
          markConsulted: async (id, payload) => {
            if (failNextMark) {
              failNextMark = false;
              const err = new Error('Simulated server error');
              err.status = 500;
              throw err;
            }
            return store.markConsultedAdmin(id, payload);
          },
        }),
      );

    let tree = renderAdmin();
    // Initial render shows loading state
    assert.equal(renderHtml(tree).includes('Đang tải danh sách yêu cầu tư vấn'), true);

    tree = await settleHarness(renderAdmin);
    // Default filter is ALL, newest request ("Công ty TNHH Điện Minh Hòa") is Row 0!
    let bodyRows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    assert.equal(bodyRows.length, 2);
    assert.equal(
      flattenText(bodyRows[0]).includes('Công ty TNHH Điện Minh Hòa'),
      true,
    );
    assert.equal(
      flattenText(bodyRows[1]).includes('Doanh nghiệp Đã Tư Vấn Trước Đó'),
      true,
    );

    // Filter "Chưa tư vấn" -> sends status="PENDING", page=0, shows only Điện Minh Hòa (1 yêu cầu)
    const clickFilter = (label) => {
      findNodes(
        tree,
        (n) =>
          n.type === 'button' &&
          n.props['aria-pressed'] !== undefined &&
          flattenText(n) === label,
      )[0].props.onClick();
    };
    clickFilter('Chưa tư vấn');
    tree = renderAdmin();
    tree = await settleHarness(renderAdmin);

    assert.equal(store.calls.at(-1).query.status, 'PENDING');
    assert.equal(store.calls.at(-1).query.page, 0);
    assert.equal(renderHtml(tree).includes('1 yêu cầu'), true);
    bodyRows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    assert.equal(bodyRows.length, 1);
    assert.equal(
      flattenText(bodyRows[0]).includes('Công ty TNHH Điện Minh Hòa'),
      true,
    );

    // Open detail modal -> verify full multiline message & website "dienminhhoa.vn" -> close -> status STILL "Chưa tư vấn"
    findNodes(
      bodyRows[0],
      (n) => n.type === 'button' && flattenText(n) === 'Xem chi tiết',
    )[0].props.onClick();
    tree = renderAdmin();

    const dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.ok(dialog, 'Detail modal must open');
    const dialogHtml = renderHtml(dialog);
    assert.equal(dialogHtml.includes('dienminhhoa.vn'), true);
    assert.equal(
      dialogHtml.includes(
        'Dòng 1: Đối soát giao dịch QR tại 12 cửa hàng.\nDòng 2: Cảnh báo đơn vượt hạn mức sau 22h và quy trình duyệt 2 cấp.',
      ),
      true,
    );
    assert.equal(dialogHtml.includes('Chưa tư vấn'), true);

    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n) === 'Đóng',
    )[0].props.onClick();
    tree = renderAdmin();
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
    assert.equal(store.records[1].status, 'PENDING');

    // Attempt 1 to mark consulted -> opens confirm modal -> confirm -> FAILS -> keeps "Chưa tư vấn" in list and shows retryable error
    bodyRows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    findNodes(
      bodyRows[0],
      (n) => n.type === 'button' && flattenText(n) === 'Đánh dấu đã tư vấn',
    )[0].props.onClick();
    tree = renderAdmin();
    const confirmDialog1 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    assert.ok(confirmDialog1, 'Row action must open confirmation dialog');
    findNodes(
      confirmDialog1,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn',
    )[0].props.onClick();
    tree = await settleHarness(renderAdmin);

    const htmlAfterMarkFail = renderHtml(tree);
    assert.equal(
      htmlAfterMarkFail.includes('Không cập nhật được trạng thái yêu cầu'),
      true,
    );
    bodyRows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    assert.equal(bodyRows.length, 1);
    assert.equal(flattenText(bodyRows[0]).includes('Chưa tư vấn'), true);

    // Attempt 2 (retry) -> opens confirm modal -> confirm -> SUCCEEDS -> disappears from "Chưa tư vấn" filter immediately!
    findNodes(
      bodyRows[0],
      (n) => n.type === 'button' && flattenText(n) === 'Đánh dấu đã tư vấn',
    )[0].props.onClick();
    tree = renderAdmin();
    const confirmDialog2 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    findNodes(
      confirmDialog2,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn',
    )[0].props.onClick();
    tree = await settleHarness(renderAdmin);

    assert.equal(renderHtml(tree).includes('0 yêu cầu'), true);
    assert.equal(
      renderHtml(tree).includes('Không có yêu cầu phù hợp với bộ lọc'),
      true,
    );

    // Switch filter to "Đã tư vấn" -> Điện Minh Hòa appears with status "Đã tư vấn" (2 yêu cầu)
    clickFilter('Đã tư vấn');
    tree = renderAdmin();
    tree = await settleHarness(renderAdmin);

    assert.equal(store.calls.at(-1).query.status, 'CONSULTED');
    assert.equal(renderHtml(tree).includes('2 yêu cầu'), true);
    bodyRows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    assert.equal(bodyRows.length, 2);
    assert.equal(
      flattenText(bodyRows[0]).includes('Công ty TNHH Điện Minh Hòa'),
      true,
    );
    assert.equal(flattenText(bodyRows[0]).includes('Đã tư vấn'), true);
    assert.equal(
      findNodes(
        bodyRows[0],
        (n) => n.type === 'button' && flattenText(n) === 'Đánh dấu đã tư vấn',
      ).length,
      0,
      'Consulted row must not render Mark as consulted button',
    );
  } finally {
    adminHarness.unmount();
  }

  // Step C: Fresh remount ("Tải lại trang") confirms status "Đã tư vấn" persisted
  const reloadHarness = makeStatefulHarness();
  try {
    const { PlatformConsultationRequestsView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
      {
        react: reloadHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: 'vi',
            t: translations.vi,
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );
    const renderReloaded = () =>
      reloadHarness.render(() =>
        PlatformConsultationRequestsView({
          viewerRole: 'PLATFORM_ADMIN',
          loadPage: (q) => store.listAdmin(q),
          markConsulted: (id, payload) => store.markConsultedAdmin(id, payload),
        }),
      );
    renderReloaded();
    const reloadedTree = await settleHarness(renderReloaded);
    const rows = findNodes(reloadedTree, (n) => n.type === 'tr').slice(1);
    assert.equal(rows.length, 2);
    assert.equal(
      flattenText(rows[0]).includes('Công ty TNHH Điện Minh Hòa'),
      true,
    );
    assert.equal(flattenText(rows[0]).includes('Đã tư vấn'), true);
  } finally {
    reloadHarness.unmount();
  }
});

test('4. Danh sách rỗng, không có quyền (role khác / 403 / 401), trạng thái chờ nối API BE, chuyển trang EN và kiểm toán tĩnh', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const { ConsultationServiceError } = loadLcs('src/types/consultation.ts');

  // 4A. Non-Platform-Admin viewerRole blocked immediately without calling loadPage
  let loadCalledForStaff = 0;
  const staffHarness = makeStatefulHarness();
  try {
    const { PlatformConsultationRequestsView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
      {
        react: staffHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: 'vi',
            t: translations.vi,
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );
    const renderStaff = () =>
      staffHarness.render(() =>
        PlatformConsultationRequestsView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => {
            loadCalledForStaff += 1;
            return { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
          },
        }),
      );
    renderStaff();
    const tree = await settleHarness(renderStaff);
    assert.equal(loadCalledForStaff, 0);
    assert.equal(
      renderHtml(tree).includes('Không có quyền truy cập yêu cầu tư vấn'),
      true,
    );
  } finally {
    staffHarness.unmount();
  }

  // 4B. Backend 403 & 401 handling + English empty state + default API_NOT_CONNECTED state
  let expiredCount = 0;
  let mode = 'empty_en';
  const stateHarness = makeStatefulHarness();
  try {
    const { PlatformConsultationRequestsView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
      {
        react: stateHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: 'en',
            t: translations.en,
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );
    const renderView = () =>
      stateHarness.render(() =>
        PlatformConsultationRequestsView({
          viewerRole: 'PLATFORM_ADMIN',
          onSessionExpired: () => {
            expiredCount += 1;
          },
          loadPage: async () => {
            if (mode === 'empty_en') {
              return {
                items: [],
                page: 0,
                size: 20,
                totalElements: 0,
                totalPages: 0,
              };
            }
            if (mode === '503') {
              throw new ConsultationServiceError('BACKEND_UNAVAILABLE', 503);
            }
            if (mode === '403') {
              throw new ConsultationServiceError('FORBIDDEN', 403);
            }
            throw new ConsultationServiceError('SESSION_EXPIRED', 401);
          },
        }),
      );

    renderView();
    let tree = await settleHarness(renderView);
    assert.equal(
      renderHtml(tree).includes('No consultation requests yet'),
      true,
    );

    // Backend unavailable error state (no fake empty list!)
    mode = '503';
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Refresh'),
    )[0].props.onClick();
    tree = await settleHarness(renderView);
    assert.equal(
      renderHtml(tree).includes('Unable to load consultation requests'),
      true,
    );

    // 401 triggers onSessionExpired
    mode = '401';
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Retry'),
    )[0].props.onClick();
    tree = await settleHarness(renderView);
    assert.equal(expiredCount, 1);

    // 403 transitions to forbidden and clears data
    mode = '403';
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Retry'),
    )[0].props.onClick();
    tree = await settleHarness(renderView);
    assert.equal(
      renderHtml(tree).includes(
        'Permission required to view consultation requests',
      ),
      true,
    );
  } finally {
    stateHarness.unmount();
  }

  // 4C. Static hygiene audit: no localStorage bridge, no @/data/ in production view, no em dashes
  const viewSrc = fs.readFileSync(
    path.join(
      LCS_ROOT,
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
    ),
    'utf8',
  );
  const landingSrc = fs.readFileSync(
    path.join(LANDING_ROOT, 'src/app/Landing.tsx'),
    'utf8',
  );
  const consultationsServiceSrc = fs.readFileSync(
    path.join(LCS_ROOT, 'src/services/consultations.ts'),
    'utf8',
  );
  const landingApiSrc = fs.readFileSync(
    path.join(LANDING_ROOT, 'src/lib/consultation-api.ts'),
    'utf8',
  );
  assert.equal(/localStorage|sessionStorage/.test(viewSrc), false);
  assert.equal(/localStorage|sessionStorage/.test(landingSrc), false);
  assert.equal(/@\/data\//.test(viewSrc), false);
  assert.equal(viewSrc.includes('\u2014'), false);
  assert.equal(landingSrc.includes('\u2014'), false);
  assert.equal(consultationsServiceSrc.includes('\u2014'), false);
  assert.equal(landingApiSrc.includes('\u2014'), false);
  for (const lang of ['vi', 'en']) {
    assert.equal(
      JSON.stringify(translations[lang].platformConsultations).includes('\u2014'),
      false,
    );
  }
});

test('5. Landing page public bridge & defaultSubmitConsultation: gửi đúng 6 trường không kèm cookie/auth, chỉ thành công khi 201 + receipt hợp lệ, không auto-retry khi lỗi mơ hồ', async () => {
  const { handlePublicConsultationPostBridgeRequest } = loadLanding(
    'src/lib/consultation-api.ts',
  );
  const { defaultSubmitConsultation, ConsultationSubmitError } = loadLanding(
    'src/app/Landing.tsx',
  );

  const validPayload = {
    enterpriseName: 'QA Tư vấn Bridge',
    contactName: 'Nguyễn Minh',
    contactEmail: 'qa@example.invalid',
    contactPhone: '0909 123 456',
    website: 'example.invalid',
    message: 'Dòng 1\nDòng 2',
  };

  // Rejects unknown fields like status / version / consultedBy
  const rejectedUnknown = await handlePublicConsultationPostBridgeRequest({
    readBodyText: async () =>
      JSON.stringify({ ...validPayload, status: 'CONSULTED' }),
    fetchImpl: async () => {
      throw new Error('Must not call upstream for invalid payload');
    },
  });
  assert.equal(rejectedUnknown.status, 400);

  // Forwards exact 6 fields with no Cookie or Authorization headers and validates 201 receipt
  const receiptId = '11111111-1111-4111-8111-111111111111';
  let capturedUrl = '';
  let capturedInit = null;
  const okResult = await handlePublicConsultationPostBridgeRequest({
    readBodyText: async () => JSON.stringify(validPayload),
    backendBaseUrl: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          id: receiptId,
          status: 'PENDING',
          createdAt: '2026-12-05T03:00:00Z',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(capturedUrl, 'http://127.0.0.1:8080/api/v1/consultation-requests');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(capturedInit.headers.Cookie, undefined);
  assert.equal(capturedInit.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(capturedInit.body), validPayload);
  assert.equal(okResult.status, 201);
  assert.deepEqual(okResult.body, {
    id: receiptId,
    status: 'PENDING',
    createdAt: '2026-12-05T03:00:00Z',
  });

  // 200 instead of 201 or malformed 201 receipt is NOT treated as success
  const non201 = await handlePublicConsultationPostBridgeRequest({
    readBodyText: async () => JSON.stringify(validPayload),
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          id: receiptId,
          status: 'PENDING',
          createdAt: '2026-12-05T03:00:00Z',
        }),
        { status: 200 },
      ),
  });
  assert.equal(non201.status, 502);

  // Client defaultSubmitConsultation: no auto-retry on network failure, explicit unconfirmed message
  const origFetch = global.fetch;
  try {
    let fetchCount = 0;
    global.fetch = async () => {
      fetchCount += 1;
      throw new Error('ECONNRESET');
    };
    await assert.rejects(
      () => defaultSubmitConsultation(validPayload),
      (err) => {
        assert.equal(err instanceof ConsultationSubmitError, true);
        assert.equal(err.kind, 'unconfirmed');
        assert.equal(err.message.includes('Chưa xác nhận được kết quả gửi'), true);
        return true;
      },
    );
    assert.equal(fetchCount, 1, 'Must never auto-retry POST on ambiguous network failure');

    // 400 validation error
    global.fetch = async () =>
      new Response(JSON.stringify({ detail: 'Email không hợp lệ' }), { status: 400 });
    await assert.rejects(
      () => defaultSubmitConsultation(validPayload),
      (err) => {
        assert.equal(err instanceof ConsultationSubmitError, true);
        assert.equal(err.kind, 'validation');
        assert.equal(err.message, 'Email không hợp lệ');
        return true;
      },
    );
  } finally {
    global.fetch = origFetch;
  }
});

test('6. Dashboard server bridges: GET list, GET detail, POST consulted với CSRF, whitelisting { version } và ánh xạ 401/403/404/409', async () => {
  const {
    handleConsultationListBridgeRequest,
    handleConsultationDetailBridgeRequest,
    handleConsultationMarkConsultedBridgeRequest,
  } = loadLcs('src/services/consultations.ts');
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs(
    'src/services/auth.ts',
  );

  const sampleId = '22222222-2222-4222-8222-222222222222';
  const sampleItem = {
    id: sampleId,
    enterpriseName: 'Công ty Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: 'hoa@minhhoa.vn',
    contactPhone: '0909123456',
    website: 'minhhoa.vn',
    message: 'Cần tư vấn triển khai',
    status: 'PENDING',
    version: 0,
    createdAt: '2026-12-05T03:00:00Z',
    updatedAt: '2026-12-05T03:00:00Z',
    consultedAt: null,
    consultedBy: null,
  };

  const authHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=test-jwt-token`,
    host: 'localhost:3000',
  });

  // GET list valid
  let lastPath = '';
  const listRes = await handleConsultationListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/consultation-requests?status=PENDING&page=0&size=20',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      lastPath = String(url);
      assert.equal(init.headers.Authorization, 'Bearer test-jwt-token');
      return new Response(
        JSON.stringify({
          items: [sampleItem],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(
    lastPath,
    'http://127.0.0.1:8080/api/v1/consultation-requests?status=PENDING&page=0&size=20',
  );

  // GET detail 404
  const notFoundRes = await handleConsultationDetailBridgeRequest({
    method: 'GET',
    requestUrl: `http://localhost:3000/api/consultation-requests/${sampleId}`,
    headers: authHeaders,
    consultationId: sampleId,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ detail: 'Consultation request not found' }), {
        status: 404,
      }),
  });
  assert.equal(notFoundRes.status, 404);

  // POST consulted without CSRF header rejected 403
  const noCsrfRes = await handleConsultationMarkConsultedBridgeRequest({
    method: 'POST',
    requestUrl: `http://localhost:3000/api/consultation-requests/${sampleId}/consulted`,
    headers: new Headers({
      cookie: `${AUTH_COOKIE_NAME}=test-jwt-token`,
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
    }),
    consultationId: sampleId,
    readBodyText: async () => JSON.stringify({ version: 0 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Should not hit upstream without CSRF');
    },
  });
  assert.equal(noCsrfRes.status, 403);

  const csrfHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=test-jwt-token`,
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
  });

  // POST consulted rejects extra fields beyond { version }
  const extraFieldRes = await handleConsultationMarkConsultedBridgeRequest({
    method: 'POST',
    requestUrl: `http://localhost:3000/api/consultation-requests/${sampleId}/consulted`,
    headers: csrfHeaders,
    consultationId: sampleId,
    readBodyText: async () => JSON.stringify({ version: 0, status: 'CONSULTED' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Should not hit upstream with extra body keys');
    },
  });
  assert.equal(extraFieldRes.status, 400);

  // POST consulted 409 Conflict mapped cleanly
  const conflictRes = await handleConsultationMarkConsultedBridgeRequest({
    method: 'POST',
    requestUrl: `http://localhost:3000/api/consultation-requests/${sampleId}/consulted`,
    headers: csrfHeaders,
    consultationId: sampleId,
    readBodyText: async () => JSON.stringify({ version: 0 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(
        String(url),
        `http://127.0.0.1:8080/api/v1/consultation-requests/${sampleId}/consulted`,
      );
      assert.equal(init.body, '{"version":0}');
      return new Response(JSON.stringify({ detail: 'Record changed by another user' }), {
        status: 409,
      });
    },
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.errorCode, 'CONFLICT');
});

test('7. PlatformConsultationRequestsView: mở chi tiết gọi loadDetail, chặn dữ liệu cũ khi mở A -> đóng -> mở B, và xử lý 409 Conflict không auto-retry', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const { ConsultationServiceError } = loadLcs('src/types/consultation.ts');

  const itemA = {
    id: '33333333-3333-4333-8333-333333333331',
    enterpriseName: 'Doanh nghiệp A',
    contactName: 'Người A',
    contactEmail: 'a@example.invalid',
    contactPhone: null,
    website: null,
    message: 'Nội dung tóm tắt A',
    status: 'PENDING',
    version: 0,
    createdAt: '2026-12-05T03:00:00Z',
    updatedAt: '2026-12-05T03:00:00Z',
    consultedAt: null,
    consultedBy: null,
  };
  const itemB = {
    id: '33333333-3333-4333-8333-333333333332',
    enterpriseName: 'Doanh nghiệp B',
    contactName: 'Người B',
    contactEmail: 'b@example.invalid',
    contactPhone: null,
    website: null,
    message: 'Nội dung tóm tắt B',
    status: 'PENDING',
    version: 0,
    createdAt: '2026-12-05T02:00:00Z',
    updatedAt: '2026-12-05T02:00:00Z',
    consultedAt: null,
    consultedBy: null,
  };

  let resolveDetailA;
  let listLoadCount = 0;
  let markCallCount = 0;
  const harness = makeStatefulHarness();
  try {
    const { PlatformConsultationRequestsView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformConsultationRequestsView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: 'vi',
            t: translations.vi,
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );

    const renderView = () =>
      harness.render(() =>
        PlatformConsultationRequestsView({
          viewerRole: 'PLATFORM_ADMIN',
          loadPage: async () => {
            listLoadCount += 1;
            return {
              items: [itemA, itemB],
              page: 0,
              size: 20,
              totalElements: 2,
              totalPages: 1,
            };
          },
          loadDetail: async (id) => {
            if (id === itemA.id) {
              return new Promise((resolve) => {
                resolveDetailA = resolve;
              });
            }
            return {
              ...itemB,
              message: 'Nội dung chi tiết mới nhất của B từ server',
            };
          },
          markConsulted: async () => {
            markCallCount += 1;
            throw new ConsultationServiceError('CONFLICT', 409);
          },
        }),
      );

    renderView();
    let tree = await settleHarness(renderView);

    // Open A (hangs), close A, open B -> B resolves -> then A resolves late -> modal must still show B!
    const detailBtns = findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Xem chi tiết',
    );
    detailBtns[0].props.onClick();
    tree = renderView();

    const closeBtn = findNodes(
      tree,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Đóng chi tiết yêu cầu tư vấn',
    )[0];
    closeBtn.props.onClick();
    tree = renderView();

    detailBtns[1].props.onClick();
    tree = await settleHarness(renderView);
    resolveDetailA({ ...itemA, message: 'Dữ liệu cũ của A không được ghi đè B' });
    tree = await settleHarness(renderView);

    const modalHtml = renderHtml(
      findNodes(tree, (n) => n.props?.role === 'dialog')[0],
    );
    assert.equal(modalHtml.includes('Nội dung chi tiết mới nhất của B từ server'), true);
    assert.equal(modalHtml.includes('Dữ liệu cũ của A'), false);

    // Click Mark Consulted inside modal -> opens confirm dialog -> confirm -> 409 Conflict -> shows conflict notice, reloads list, NO auto-retry
    const listBeforeConflict = listLoadCount;
    const markBtnInModal = findNodes(
      findNodes(tree, (n) => n.props?.role === 'dialog')[0],
      (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn',
    )[0];
    markBtnInModal.props.onClick();
    tree = renderView();
    const confirmDialog = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    assert.ok(confirmDialog, 'Detail modal action must open confirmation dialog');
    assert.equal(markCallCount, 0, 'Opening confirmation dialog must not send mutation');
    await findNodes(
      confirmDialog,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn',
    )[0].props.onClick();
    tree = await settleHarness(renderView);

    assert.equal(markCallCount, 1, '409 Conflict must not auto-retry markConsulted');
    assert.equal(listLoadCount > listBeforeConflict, true, '409 Conflict must reload latest list');
    assert.equal(
      renderHtml(tree).includes('đã được cập nhật bởi quản trị viên khác'),
      true,
    );
  } finally {
    harness.unmount();
  }
});
