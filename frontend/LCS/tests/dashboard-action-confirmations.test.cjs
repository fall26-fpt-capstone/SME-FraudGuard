'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const LCS_ROOT = path.resolve(__dirname, '..');

function loadLcs(relPath, extraMocks = {}) {
  const fullPath = path.join(LCS_ROOT, relPath);
  const cache = new Map();

  function loadModule(absPath) {
    if (cache.has(absPath)) return cache.get(absPath).exports;
    const ext = path.extname(absPath);
    if (ext === '.css') {
      return new Proxy({}, { get: (_, k) => String(k) });
    }
    const source = fs.readFileSync(absPath, 'utf8');
    const transpiled = ts.transpileModule(source, {
      fileName: absPath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    }).outputText;

    const mod = { exports: {} };
    cache.set(absPath, mod);

    function customRequire(spec) {
      if (Object.prototype.hasOwnProperty.call(extraMocks, spec)) {
        return extraMocks[spec];
      }
      if (spec.endsWith('.module.css') || spec.endsWith('.css')) {
        return new Proxy({}, { get: (_, k) => String(k) });
      }
      if (spec === 'lucide-react') {
        return new Proxy(
          {},
          {
            get: (_, iconName) => (props) =>
              React.createElement('svg', {
                'data-icon': String(iconName),
                ...props,
              }),
          },
        );
      }
      if (spec.startsWith('@/')) {
        return resolveAndLoad(path.join(LCS_ROOT, 'src', spec.slice(2)));
      }
      if (spec.startsWith('.')) {
        return resolveAndLoad(path.resolve(path.dirname(absPath), spec));
      }
      return require(spec);
    }

    function resolveAndLoad(candidate) {
      const trials = [
        candidate,
        `${candidate}.ts`,
        `${candidate}.tsx`,
        `${candidate}.js`,
        path.join(candidate, 'index.ts'),
        path.join(candidate, 'index.tsx'),
      ];
      for (const t of trials) {
        if (fs.existsSync(t) && fs.statSync(t).isFile()) {
          return loadModule(t);
        }
      }
      throw new Error(`Cannot resolve ${candidate} from ${absPath}`);
    }

    const fn = new vm.Script(
      `(function (exports, require, module, __filename, __dirname) { ${transpiled}\n})`,
      { filename: absPath },
    ).runInThisContext();
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
}

function makeStatefulHarness() {
  const instances = new Map();
  let activeInstance = null;
  let pendingEffects = [];

  function getInstance(key) {
    let inst = instances.get(key);
    if (!inst) {
      inst = {
        states: [],
        refs: [],
        memos: [],
        effects: [],
        cleanups: [],
        sIdx: 0,
        rIdx: 0,
        mIdx: 0,
        eIdx: 0,
      };
      instances.set(key, inst);
    }
    return inst;
  }

  const mockReact = {
    ...React,
    useState(initial) {
      const inst = activeInstance;
      const i = inst.sIdx++;
      if (!(i in inst.states)) {
        inst.states[i] = typeof initial === 'function' ? initial() : initial;
      }
      const setState = (val) => {
        inst.states[i] =
          typeof val === 'function' ? val(inst.states[i]) : val;
      };
      return [inst.states[i], setState];
    },
    useRef(initial) {
      const inst = activeInstance;
      const i = inst.rIdx++;
      if (!(i in inst.refs)) inst.refs[i] = { current: initial };
      return inst.refs[i];
    },
    useMemo(factory, deps) {
      const inst = activeInstance;
      const i = inst.mIdx++;
      const prev = inst.memos[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        const value = factory();
        inst.memos[i] = { deps, value };
        return value;
      }
      return prev.value;
    },
    useCallback(fn, deps) {
      return mockReact.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const inst = activeInstance;
      const i = inst.eIdx++;
      const prev = inst.effects[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        inst.effects[i] = { deps };
        pendingEffects.push({ inst, i, fn });
      }
    },
  };

  function resolveElementTree(node, pathKey) {
    if (node === null || node === undefined || typeof node !== 'object') {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) =>
        resolveElementTree(child, `${pathKey}[${child?.key ?? idx}]`),
      );
    }
    if (typeof node.type === 'function') {
      const childKey = `${pathKey}/${node.type.name || 'Comp'}:${node.key ?? ''}`;
      const prev = activeInstance;
      const inst = getInstance(childKey);
      inst.sIdx = 0;
      inst.rIdx = 0;
      inst.mIdx = 0;
      inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prev;
      return resolveElementTree(rendered, childKey);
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
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (typeof node === 'object' && node.props) return flattenText(node.props.children);
  return '';
}

function renderHtml(tree) {
  return renderToStaticMarkup(tree)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

async function settle(renderFn) {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
    renderFn();
  }
  return renderFn();
}

test('A. Consultation Requests: same enterprise different contacts, row & detail open same modal, cancel keeps state (0 mutation), double-confirm sends 1 exact ID+version', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const req1 = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    enterpriseName: 'Công ty TNHH Minh Hòa',
    contactName: 'Nguyễn Văn An',
    contactEmail: 'an@minhhoa.vn',
    contactPhone: null,
    website: null,
    message: 'Yêu cầu 1 từ chi nhánh Hà Nội',
    status: 'PENDING',
    version: 2,
    createdAt: '2026-12-05T03:00:00Z',
    updatedAt: '2026-12-05T03:00:00Z',
    consultedAt: null,
    consultedBy: null,
  };
  const req2 = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    enterpriseName: 'Công ty TNHH Minh Hòa',
    contactName: 'Trần Thị Bình',
    contactEmail: 'binh@minhhoa.vn',
    contactPhone: '0909123456',
    website: 'minhhoa.vn',
    message: 'Yêu cầu 2 từ chi nhánh TP.HCM',
    status: 'PENDING',
    version: 5,
    createdAt: '2026-12-05T02:00:00Z',
    updatedAt: '2026-12-05T02:00:00Z',
    consultedAt: null,
    consultedBy: null,
  };

  const markCalls = [];
  let resolveMark;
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
          loadPage: async (q) => ({
            items: [req1, req2],
            page: q.page,
            size: q.size,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === req1.id ? req1 : req2),
          markConsulted: (id, payload) => {
            markCalls.push({ id, payload });
            return new Promise((resolve) => {
              resolveMark = resolve;
            });
          },
        }),
      );

    renderView();
    let tree = await settle(renderView);

    // Switch filter to PENDING so we verify cancel preserves filter
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Chưa tư vấn')[0].props.onClick();
    tree = await settle(renderView);

    // 1) Click row button for req2 (Trần Thị Bình) -> modal shows exact contact & enterprise, 0 mutations
    const rows = findNodes(tree, (n) => n.type === 'tr').slice(1);
    findNodes(rows[1], (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn')[0].props.onClick();
    tree = renderView();

    let confirmDialog = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    assert.ok(confirmDialog);
    const confirmHtml = renderHtml(confirmDialog);
    assert.equal(confirmHtml.includes('Đánh dấu đã tư vấn?'), true);
    assert.equal(
      confirmHtml.includes('Bạn đã tư vấn cho Trần Thị Bình của Công ty TNHH Minh Hòa chưa? Hệ thống sẽ ghi nhận bạn là người thực hiện.'),
      true,
    );
    assert.equal(markCalls.length, 0);

    // Cancel ("Quay lại") -> returns to list with PENDING filter preserved, 0 mutations
    findNodes(confirmDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Quay lại')[0].props.onClick();
    tree = renderView();
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
    assert.equal(
      findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Chưa tư vấn')[0].props['aria-pressed'],
      true,
    );
    assert.equal(markCalls.length, 0);

    // 2) Open detail of req1 (Nguyễn Văn An) -> click Mark -> opens SAME modal with Nguyễn Văn An -> Cancel keeps detail open
    findNodes(rows[0], (n) => n.type === 'button' && flattenText(n).trim() === 'Chi tiết')[0].props.onClick();
    tree = await settle(renderView);
    const detailDialog = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-detail-title',
    )[0];
    findNodes(detailDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn')[0].props.onClick();
    tree = renderView();

    confirmDialog = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    assert.equal(renderHtml(confirmDialog).includes('Nguyễn Văn An'), true);
    assert.equal(markCalls.length, 0);

    findNodes(confirmDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Quay lại')[0].props.onClick();
    tree = renderView();
    assert.equal(
      findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'platform-consultation-detail-title').length,
      1,
      'Cancel from detail confirm must keep detail modal open',
    );
    assert.equal(markCalls.length, 0);

    // Close detail, open confirm for req2, rapid double-click Confirm -> sends EXACTLY 1 request with req2.id & version 5
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Đóng')[0].props.onClick();
    tree = renderView();
    const rowsAgain = findNodes(tree, (n) => n.type === 'tr').slice(1);
    findNodes(rowsAgain[1], (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn')[0].props.onClick();
    tree = renderView();
    confirmDialog = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-consultation-confirm-title',
    )[0];
    const confirmBtn = findNodes(
      confirmDialog,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Đánh dấu đã tư vấn',
    )[0];
    confirmBtn.props.onClick();
    confirmBtn.props.onClick();
    assert.equal(markCalls.length, 1);
    assert.equal(markCalls[0].id, req2.id);
    assert.deepEqual(markCalls[0].payload, { version: 5 });

    resolveMark({ ...req2, status: 'CONSULTED', version: 6 });
    await settle(renderView);
  } finally {
    harness.unmount();
  }
});

test('B & C. Workspace Edit diff/unchanged/cancel + Specification Edit changed sections, dirty discard, clean close, and 2-layer Esc isolation', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const ws = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    workspaceKey: 'minh-hoa',
    enterpriseName: 'Công ty Minh Hòa',
    contactName: 'Nguyễn Văn Hòa',
    contactEmail: 'hoa@minhhoa.vn',
    contactPhone: '0909111222',
    version: 3,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
  const spec = {
    workspaceId: ws.id,
    businessSpecification: 'Đặc tả nghiệp vụ ban đầu',
    fieldDescriptions: 'Mô tả trường ban đầu',
    knownAnomalyConditions: 'Điều kiện bất thường ban đầu',
    version: 2,
    updatedAt: '2026-12-02T00:00:00Z',
  };

  // Part B: Platform Admin workspace edit
  const saveMetadataCalls = [];
  const adminHarness = makeStatefulHarness();
  try {
    const { PlatformWorkspaceListView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: adminHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );

    const loadPageAdmin = async () => ({ items: [ws], page: 0, size: 20, totalElements: 1, totalPages: 1 });
    const loadDetailAdmin = async () => ws;
    const saveMetadataAdmin = async (id, payload) => {
      saveMetadataCalls.push({ id, payload });
      return { ...ws, ...payload, version: 4 };
    };
    const renderAdmin = () =>
      adminHarness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'PLATFORM_ADMIN',
          loadPage: loadPageAdmin,
          loadDetail: loadDetailAdmin,
          saveMetadata: saveMetadataAdmin,
        }),
      );

    renderAdmin();
    let tree = await settle(renderAdmin);
    const adminRowBtn = findNodes(
      tree,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Xem chi tiết doanh nghiệp Công ty Minh Hòa',
    )[0];
    assert.ok(adminRowBtn, `Expected enterprise row button in: ${renderHtml(tree).slice(0, 300)}`);
    adminRowBtn.props.onClick();
    tree = await settle(renderAdmin);
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa'))[0].props.onClick();
    tree = renderAdmin();

    // Unchanged form (whitespace-only change) -> NO modal, 0 PUTs
    let editDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const inputs = findNodes(editDialog, (n) => n.type === 'input');
    inputs[0].props.onChange({ target: { value: '  Công ty Minh Hòa  ' } });
    tree = renderAdmin();
    editDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(editDialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderAdmin();
    assert.equal(
      findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title').length,
      0,
      'Unchanged normalized form must not open confirmation modal',
    );
    assert.equal(saveMetadataCalls.length, 0);

    // Change enterpriseName and clear phone -> modal shows ONLY those 2 fields with before -> after
    editDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(editDialog, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'Công ty Minh Hòa Mới' } });
    findNodes(editDialog, (n) => n.type === 'input')[3].props.onChange({ target: { value: '' } });
    tree = renderAdmin();
    editDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(editDialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderAdmin();

    const confirmDialog = findNodes(
      tree,
      (n) => n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title',
    )[0];
    assert.ok(confirmDialog);
    const cHtml = renderHtml(confirmDialog);
    assert.equal(cHtml.includes('Lưu thay đổi thông tin doanh nghiệp?'), true);
    assert.equal(cHtml.includes('Công ty Minh Hòa Mới'), true);
    assert.equal(cHtml.includes('Đã xóa (trống)'), true);
    assert.equal(cHtml.includes('hoa@minhhoa.vn'), false, 'Unchanged email must not be listed');
    assert.equal(saveMetadataCalls.length, 0);

    // Cancel ("Quay lại chỉnh sửa") preserves draft
    findNodes(confirmDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Quay lại chỉnh sửa')[0].props.onClick();
    tree = renderAdmin();
    editDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(findNodes(editDialog, (n) => n.type === 'input')[0].props.value, 'Công ty Minh Hòa Mới');
    assert.equal(saveMetadataCalls.length, 0);
  } finally {
    adminHarness.unmount();
  }

  // Part C: Implementation Staff specification edit + 2-layer Esc + dirty discard + clean close
  const saveSpecCalls = [];
  const dialogCloseHandlers = [];
  const staffHarness = makeStatefulHarness();
  try {
    const { PlatformWorkspaceListView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: staffHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': {
          useDialogFocus: (open, onClose) => {
            if (open) dialogCloseHandlers.push(onClose);
            return { current: null };
          },
        },
      },
    );

    const loadPageStaff = async () => ({ items: [ws], page: 0, size: 20, totalElements: 1, totalPages: 1 });
    const loadDetailStaff = async () => ws;
    const loadSpecStaff = async () => spec;
    const saveSpecStaff = async (id, payload) => {
      saveSpecCalls.push({ id, payload });
      return { ...spec, ...payload.specification, version: 3 };
    };
    const renderStaff = () => {
      dialogCloseHandlers.length = 0;
      return staffHarness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: loadPageStaff,
          loadDetail: loadDetailStaff,
          loadSpecification: loadSpecStaff,
          saveSpecification: saveSpecStaff,
        }),
      );
    };

    renderStaff();
    let tree = await settle(renderStaff);
    const staffRowBtn = findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Công ty Minh Hòa'),
    )[0];
    assert.ok(staffRowBtn);
    staffRowBtn.props.onClick();
    tree = await settle(renderStaff);
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ'))[0].props.onClick();
    tree = await settle(renderStaff);
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa'))[0].props.onClick();
    tree = renderStaff();

    // Edit businessSpecification with long content -> submit -> opens save confirm with section name ONLY
    const longText = 'Nội dung đặc tả rất dài dòng 1.\nDòng 2 chi tiết nghiệp vụ cần ẩn khỏi modal xác nhận.';
    let specDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(specDialog, (n) => n.type === 'textarea' && n.props.name === 'businessSpecification')[0].props.onChange({
      target: { value: longText },
    });
    tree = renderStaff();
    specDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(specDialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();

    const saveConfirm = findNodes(
      tree,
      (n) => n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title',
    )[0];
    assert.ok(saveConfirm);
    const saveConfirmHtml = renderHtml(saveConfirm);
    assert.equal(saveConfirmHtml.includes('Lưu thay đổi đặc tả?'), true);
    assert.equal(
      saveConfirmHtml.includes(
        translations.vi.platformWorkspaces.detail.specification.fields.businessSpecification,
      ),
      true,
    );
    assert.equal(saveConfirmHtml.includes(longText), false, 'Long content must not be dumped in confirm modal');
    assert.equal(saveSpecCalls.length, 0);

    // Topmost Esc while saveConfirm is open ONLY closes saveConfirm (does NOT open discard modal!)
    const topLayerEsc = dialogCloseHandlers.at(-1);
    topLayerEsc();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title').length, 0);
    assert.equal(findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'workspace-spec-discard-confirm-title').length, 0);
    assert.equal(
      findNodes(tree, (n) => n.type === 'textarea' && n.props.name === 'businessSpecification')[0].props.value,
      longText,
    );

    // Leaving dirty form via Hủy opens discard confirm with safe initial focus on "Tiếp tục chỉnh sửa"
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Hủy')[0].props.onClick();
    tree = renderStaff();
    const discardDialog = findNodes(
      tree,
      (n) => n.props?.['aria-labelledby'] === 'workspace-spec-discard-confirm-title',
    )[0];
    assert.ok(discardDialog);
    const keepEditingBtn = findNodes(
      discardDialog,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Tiếp tục chỉnh sửa',
    )[0];
    assert.equal(keepEditingBtn.props['data-initial-focus'], 'true');
    keepEditingBtn.props.onClick();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.type === 'textarea' && n.props.name === 'businessSpecification')[0].props.value, longText);

    // Edit back to original value -> Hủy closes immediately with NO discard modal!
    findNodes(tree, (n) => n.type === 'textarea' && n.props.name === 'businessSpecification')[0].props.onChange({
      target: { value: spec.businessSpecification },
    });
    tree = renderStaff();
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Hủy')[0].props.onClick();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'workspace-spec-discard-confirm-title').length, 0);
    assert.equal(findNodes(tree, (n) => n.type === 'textarea').length, 0);
  } finally {
    staffHarness.unmount();
  }
});

test('D & E. Plan Offer edit diff + retire modal (no window.confirm, safe initial focus, 409 no auto-retry) + static audit', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  const offer = {
    id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    name: 'Gói Chuẩn',
    description: 'Mô tả gói chuẩn',
    planType: 'SUBSCRIPTION',
    monthlyPrice: 500000,
    annualPrice: 5000000,
    currency: 'VND',
    taxTreatment: 'Chưa gồm VAT',
    available: true,
    version: 4,
  };

  const updateCalls = [];
  const retireCalls = [];
  let nextRetireConflict = false;
  const origWindow = global.window;
  global.window = {
    confirm: () => {
      throw new Error('window.confirm must NEVER be called');
    },
  };

  const harness = makeStatefulHarness();
  try {
    const { PlatformPlanOfferListView } = loadLcs(
      'src/components/fraudguard-dashboard/PlatformPlanOfferListView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
        '@/services/workspaces': { WorkspaceServiceError },
        '@/services/plan-offers': {
          fetchPlanOfferPage: async () => ({ items: [offer], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
          fetchPlanOfferDetail: async () => offer,
          fetchPlanOfferHistory: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
          createPlanOffer: async () => offer,
          updatePlanOffer: async (id, version, metadata) => {
            updateCalls.push({ id, version, metadata });
            return { ...offer, ...metadata, version: version + 1 };
          },
          retirePlanOffer: async (id, version) => {
            retireCalls.push({ id, version });
            if (nextRetireConflict) {
              throw new WorkspaceServiceError('CONFLICT', 409);
            }
            return { ...offer, available: false, version: version + 1 };
          },
        },
      },
    );

    const noop = () => {};
    const renderView = () =>
      harness.render(() =>
        PlatformPlanOfferListView({
          onSessionExpired: noop,
          onUnauthenticated: noop,
        }),
      );

    renderView();
    let tree = await settle(renderView);
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Chi tiết')[0].props.onClick();
    tree = await settle(renderView);

    // 1) Edit -> unchanged -> 0 modals, 0 PUTs
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Chỉnh sửa')[0].props.onClick();
    tree = renderView();
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderView();
    assert.equal(findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'plan-offer-edit-confirm-title').length, 0);
    assert.equal(updateCalls.length, 0);

    // Edit monthlyPrice -> opens confirm modal with formatted diff -> Cancel keeps draft -> Confirm sends 1 PUT
    const priceInputs = findNodes(tree, (n) => n.type === 'input' && n.props.type === 'number');
    priceInputs[0].props.onChange({ target: { value: '650000' } });
    tree = renderView();
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderView();

    const editConfirm = findNodes(
      tree,
      (n) => n.props?.['aria-labelledby'] === 'plan-offer-edit-confirm-title',
    )[0];
    assert.ok(editConfirm);
    const editConfirmHtml = renderHtml(editConfirm);
    assert.equal(editConfirmHtml.includes('Lưu thay đổi gói dịch vụ?'), true);
    assert.equal(editConfirmHtml.includes('500000 VND'), true);
    assert.equal(editConfirmHtml.includes('650000 VND'), true);
    assert.equal(updateCalls.length, 0);

    findNodes(editConfirm, (n) => n.type === 'button' && flattenText(n).trim() === 'Quay lại chỉnh sửa')[0].props.onClick();
    tree = renderView();
    assert.equal(Number(findNodes(tree, (n) => n.type === 'input' && n.props.type === 'number')[0].props.value), 650000);
    assert.equal(updateCalls.length, 0);

    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderView();
    const editConfirmBtn = findNodes(
      findNodes(tree, (n) => n.props?.['aria-labelledby'] === 'plan-offer-edit-confirm-title')[0],
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi',
    )[0];
    editConfirmBtn.props.onClick();
    editConfirmBtn.props.onClick();
    tree = await settle(renderView);
    assert.equal(updateCalls.length, 1);
    assert.equal(updateCalls[0].version, 4);

    // 2) Retire -> NO window.confirm -> opens dashboard modal with safe initial focus on "Quay lại"
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Ngừng cung cấp')[0].props.onClick();
    tree = renderView();
    const retireDialog = findNodes(
      tree,
      (n) => n.props?.['aria-labelledby'] === 'plan-offer-retire-confirm-title',
    )[0];
    assert.ok(retireDialog);
    assert.equal(renderHtml(retireDialog).includes('Ngừng cung cấp gói dịch vụ?'), true);
    assert.equal(
      findNodes(retireDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Quay lại')[0].props['data-initial-focus'],
      'true',
    );
    assert.equal(retireCalls.length, 0);

    // 409 conflict on retire -> 1 call only, no auto-retry
    nextRetireConflict = true;
    const retireConfirmBtn = findNodes(
      retireDialog,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Ngừng cung cấp',
    )[0];
    retireConfirmBtn.props.onClick();
    retireConfirmBtn.props.onClick();
    tree = await settle(renderView);
    assert.equal(retireCalls.length, 1);
    assert.equal(retireCalls[0].version, 5);
    assert.equal(renderHtml(tree).includes('Gói đã được thay đổi'), true);
  } finally {
    harness.unmount();
    global.window = origWindow;
  }

  // Static audit: no window.confirm in PlatformPlanOfferListView and no em dashes in ActionConfirmDialog
  const planViewSrc = fs.readFileSync(
    path.join(LCS_ROOT, 'src/components/fraudguard-dashboard/PlatformPlanOfferListView.tsx'),
    'utf8',
  );
  const confirmDialogSrc = fs.readFileSync(
    path.join(LCS_ROOT, 'src/components/fraudguard-dashboard/ActionConfirmDialog.tsx'),
    'utf8',
  );
  assert.equal(/window\.confirm/.test(planViewSrc), false);
  assert.equal(confirmDialogSrc.includes('\u2014'), false);
});
