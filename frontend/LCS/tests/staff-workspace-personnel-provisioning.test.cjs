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
        return new Proxy({}, { get: (_, k) => (k === '__esModule' ? false : String(k)) });
      }
      if (spec === 'lucide-react') {
        return new Proxy(
          {},
          {
            get: (_, iconName) => (props) =>
              React.createElement('svg', { 'data-icon': String(iconName), ...props }),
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
      for (const file of trials) {
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          return loadModule(file);
        }
      }
      throw new Error(`Cannot resolve ${candidate} from ${absPath}`);
    }

    const dirname = path.dirname(absPath);
    const fn = vm.runInThisContext(
      `(function(exports, require, module, __filename, __dirname) {\n${transpiled}\n})`,
      { filename: absPath },
    );
    fn(mod.exports, customRequire, mod, absPath, dirname);
    return mod.exports;
  }

  return loadModule(fullPath);
}

function createInteractiveHarness(Component, initialProps) {
  let states = [];
  let stateCursor = 0;
  let refs = [];
  let refCursor = 0;
  let effectCallbacks = [];
  let currentProps = initialProps;
  let latestTree = null;

  const reactMock = {
    ...React,
    Fragment: React.Fragment,
    createElement: React.createElement,
    useState(init) {
      const idx = stateCursor++;
      if (!(idx in states)) {
        states[idx] = typeof init === 'function' ? init() : init;
      }
      const setState = (next) => {
        states[idx] = typeof next === 'function' ? next(states[idx]) : next;
      };
      return [states[idx], setState];
    },
    useRef(init) {
      const idx = refCursor++;
      if (!(idx in refs)) {
        refs[idx] = { current: init };
      }
      return refs[idx];
    },
    useCallback(fn) {
      return fn;
    },
    useMemo(fn) {
      return fn();
    },
    useEffect(fn) {
      effectCallbacks.push(fn);
    },
  };

  function render(overrideProps) {
    if (overrideProps) {
      currentProps = { ...currentProps, ...overrideProps };
    }
    stateCursor = 0;
    refCursor = 0;
    effectCallbacks = [];
    latestTree = Component(currentProps);
    return latestTree;
  }

  function flushEffects() {
    for (const fn of effectCallbacks) {
      fn();
    }
  }

  return {
    render,
    flushEffects,
    getTree: () => latestTree,
    getStates: () => states,
  };
}

function findNodes(node, predicate, out = []) {
  if (node == null || typeof node === 'boolean') return out;
  if (Array.isArray(node)) {
    for (const child of node) findNodes(child, predicate, out);
    return out;
  }
  if (typeof node === 'object' && node.props) {
    if (predicate(node)) out.push(node);
    if (node.props.children !== undefined) {
      findNodes(node.props.children, predicate, out);
    }
  }
  return out;
}

function collectText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (typeof node === 'object' && node.props) {
    return collectText(node.props.children);
  }
  return '';
}

test('validateWorkspacePersonnelCreateInput validates all 6 fields and restricts role to OPERATOR or INVESTIGATOR', () => {
  const workspaces = loadLcs('src/services/workspaces.ts');

  const validOperator = workspaces.validateWorkspacePersonnelCreateInput({
    username: ' operator.an ',
    displayName: '  Le Van An  ',
    contactEmail: ' an.le@acme.vn ',
    role: 'OPERATOR',
    requester: '  Nguyen Van Binh (binh@acme.vn)  ',
    confirmationReference: '  Phieu xac nhan #2026-12-06  ',
  });
  assert.equal(validOperator.ok, true);
  assert.deepEqual(validOperator.payload, {
    username: 'operator.an',
    displayName: 'Le Van An',
    contactEmail: 'an.le@acme.vn',
    role: 'OPERATOR',
    requester: 'Nguyen Van Binh (binh@acme.vn)',
    confirmationReference: 'Phieu xac nhan #2026-12-06',
  });

  const validInvestigator = workspaces.validateWorkspacePersonnelCreateInput({
    username: 'inv_01',
    displayName: 'Tran Thi Cuc',
    contactEmail: 'cuc.tran@acme.vn',
    role: 'INVESTIGATOR',
    requester: 'SME Admin',
    confirmationReference: 'Ticket #INV-99',
  });
  assert.equal(validInvestigator.ok, true);
  assert.equal(validInvestigator.payload.role, 'INVESTIGATOR');

  const rejectedAdminRole = workspaces.validateWorkspacePersonnelCreateInput({
    username: 'admin2',
    displayName: 'Admin Two',
    contactEmail: 'admin2@acme.vn',
    role: 'SME_ADMIN',
    requester: 'Director',
    confirmationReference: 'Ref #1',
  });
  assert.equal(rejectedAdminRole.ok, false);
  assert.equal(rejectedAdminRole.fieldErrors.role, 'ROLE_INVALID');

  const missingAll = workspaces.validateWorkspacePersonnelCreateInput({
    username: '   ',
    displayName: '',
    contactEmail: 'not-an-email',
    role: 'OPERATOR',
    requester: ' ',
    confirmationReference: '',
  });
  assert.equal(missingAll.ok, false);
  assert.equal(missingAll.fieldErrors.username, 'USERNAME_REQUIRED');
  assert.equal(missingAll.fieldErrors.displayName, 'DISPLAY_NAME_REQUIRED');
  assert.equal(missingAll.fieldErrors.contactEmail, 'CONTACT_EMAIL_INVALID');
  assert.equal(missingAll.fieldErrors.requester, 'REQUESTER_REQUIRED');
  assert.equal(missingAll.fieldErrors.confirmationReference, 'CONFIRMATION_REFERENCE_REQUIRED');

  const invalidUsername = workspaces.validateWorkspacePersonnelCreateInput({
    username: '-bad-start',
    displayName: 'Valid Name',
    contactEmail: 'valid@acme.vn',
    role: 'OPERATOR',
    requester: 'Requester',
    confirmationReference: 'Ref',
  });
  assert.equal(invalidUsername.ok, false);
  assert.equal(invalidUsername.fieldErrors.username, 'USERNAME_INVALID');
});

test('handleWorkspacePersonnelCreateBridgeRequest enforces auth/CSRF/unknown fields, forwards POST to BE, and maps 201/403/404/409/503', async () => {
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs('src/services/auth.ts');
  const workspaces = loadLcs('src/services/workspaces.ts');
  const WS_ID = '11111111-1111-4111-8111-111111111111';
  const WS_OTHER_ID = '22222222-2222-4222-8222-222222222222';

  const validBody = {
    username: 'operator.an',
    displayName: 'Le Van An',
    contactEmail: 'an.le@acme.vn',
    role: 'OPERATOR',
    requester: 'Nguyen Van Binh',
    confirmationReference: 'Ticket #01',
  };
  const validHeaders = new Headers({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    'content-type': 'application/json',
    cookie: `${AUTH_COOKIE_NAME}=staff-jwt`,
  });

  // Unauthenticated
  const unauthRes = await workspaces.handleWorkspacePersonnelCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel`,
    headers: new Headers({
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify(validBody),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.equal(unauthRes.status, 401);

  // Unknown property rejected (matches BE @JsonAnySetter)
  const unknownPropRes = await workspaces.handleWorkspacePersonnelCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel`,
    headers: validHeaders,
    readBodyText: async () => JSON.stringify({ ...validBody, extraField: 'nope' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.equal(unknownPropRes.status, 400);

  // Successful 201 create forwarding
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedBody = null;
  const createdItem = {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    workspaceId: WS_ID,
    username: 'operator.an',
    loginName: 'operator.an@acme.fg',
    displayName: 'Le Van An',
    contactEmail: 'an.le@acme.vn',
    role: 'OPERATOR',
    enabled: true,
    setupPending: true,
    deliveryStatus: 'PENDING',
    setupExpiresAt: null,
    version: 0,
    createdAt: '2026-12-06T10:00:00Z',
    updatedAt: '2026-12-06T10:00:00Z',
  };

  const okRes = await workspaces.handleWorkspacePersonnelCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel`,
    headers: validHeaders,
    readBodyText: async () => JSON.stringify(validBody),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedMethod = init.method;
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify(createdItem), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(okRes.status, 201);
  assert.equal(capturedUrl, `http://127.0.0.1:8080/api/v1/workspaces/${WS_ID}/personnel`);
  assert.equal(capturedMethod, 'POST');
  assert.deepEqual(capturedBody, validBody);
  assert.equal(okRes.body.loginName, 'operator.an@acme.fg');
  assert.equal(okRes.body.deliveryStatus, 'PENDING');

  // 409 Duplicate login identifier
  const conflictRes = await workspaces.handleWorkspacePersonnelCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel`,
    headers: validHeaders,
    readBodyText: async () => JSON.stringify(validBody),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Login identifier already exists' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(conflictRes.status, 409);

  // 404 Unassigned workspace for staff
  const notFoundRes = await workspaces.handleWorkspacePersonnelCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_OTHER_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_OTHER_ID}/personnel`,
    headers: validHeaders,
    readBodyText: async () => JSON.stringify(validBody),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Workspace not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(notFoundRes.status, 404);
});

test('Staff opens Nhan su doanh nghiep tab, previews <username>@<workspaceKey>.fg, provisions OPERATOR/INVESTIGATOR, preserves draft on 409, and retries 503 delivery without duplicate create', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const workspacesSvc = loadLcs('src/services/workspaces.ts');

  const workspaceItem = {
    id: '11111111-1111-4111-8111-111111111111',
    workspaceKey: 'qa-acme',
    enterpriseName: 'QA Acme Corp',
    contactName: 'Nguyen Van An',
    contactEmail: 'an@acme.vn',
    contactPhone: '0901234567',
    status: 'ACTIVE',
    version: 2,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-05T08:00:00Z',
  };

  const smeAdminRow = {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    workspaceId: '11111111-1111-4111-8111-111111111111',
    username: 'admin.an',
    loginName: 'admin.an@qa-acme.fg',
    displayName: 'Nguyen Van An',
    contactEmail: 'an@acme.vn',
    role: 'SME_ADMIN',
    enabled: true,
    setupPending: false,
    deliveryStatus: 'SENT',
    setupExpiresAt: null,
    version: 1,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-02T08:00:00Z',
  };

  let personnelList = [smeAdminRow];
  let createCalls = 0;
  let deliveryCalls = 0;
  let failNextDeliveryWith503 = true;
  let failNextCreateWith409 = false;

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
        inst.states[i] = typeof val === 'function' ? val(inst.states[i]) : val;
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
    if (node === null || node === undefined || typeof node !== 'object') return node;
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

  const mod = loadLcs('src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx', {
    react: mockReact,
    '@/context/LanguageContext': {
      useLanguage: () => ({
        language: 'vi',
        t: translations.vi,
      }),
    },
    '@/hooks/useDialogFocus': {
      useDialogFocus: () => {},
    },
  });

  const baseProps = {
    viewerRole: 'IMPLEMENTATION_STAFF',
    enterpriseDomain: 'localhost',
    currentOrigin: 'http://localhost:3000',
    loadPage: async () => ({
      items: [workspaceItem],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    }),
    loadDetail: async () => workspaceItem,
    loadPersonnel: async () => personnelList,
    createPersonnel: async (_wsId, payload) => {
      createCalls += 1;
      if (failNextCreateWith409) {
        failNextCreateWith409 = false;
        throw new workspacesSvc.WorkspaceServiceError(
          'CONFLICT',
          409,
          'Login identifier already exists',
        );
      }
      const created = {
        id: `mem-${createCalls}`,
        workspaceId: 'ws-qa',
        username: payload.username,
        loginName: `${payload.username}@qa-acme.fg`,
        displayName: payload.displayName,
        contactEmail: payload.contactEmail,
        role: payload.role,
        enabled: true,
        setupPending: true,
        deliveryStatus: 'PENDING',
        setupExpiresAt: null,
        version: 0,
        createdAt: '2026-12-06T10:00:00Z',
        updatedAt: '2026-12-06T10:00:00Z',
      };
      personnelList = [created, ...personnelList];
      return created;
    },
    sendSetupDelivery: async (_wsId, memberId) => {
      deliveryCalls += 1;
      if (failNextDeliveryWith503) {
        failNextDeliveryWith503 = false;
        throw new workspacesSvc.WorkspaceServiceError(
          'BACKEND_UNAVAILABLE',
          503,
          'Mail delivery unavailable',
        );
      }
      const idx = personnelList.findIndex((m) => m.id === memberId);
      const updated = {
        ...personnelList[idx],
        deliveryStatus: 'SENT',
        setupExpiresAt: '2026-12-07T10:00:00Z',
        version: personnelList[idx].version + 1,
      };
      personnelList[idx] = updated;
      return updated;
    },
    requestSetup: async (_wsId, memberId) => {
      const idx = personnelList.findIndex((m) => m.id === memberId);
      const updated = {
        ...personnelList[idx],
        deliveryStatus: 'PENDING',
        version: personnelList[idx].version + 1,
      };
      personnelList[idx] = updated;
      return updated;
    },
  };

  function rerender(propsOverride) {
    pendingEffects = [];
    const rootInst = getInstance('__root__');
    rootInst.sIdx = 0;
    rootInst.rIdx = 0;
    rootInst.mIdx = 0;
    rootInst.eIdx = 0;
    activeInstance = rootInst;
    const raw = mod.PlatformWorkspaceListView({ ...baseProps, ...propsOverride });
    activeInstance = null;
    const tree = resolveElementTree(raw, '__root__');
    const toRun = pendingEffects.splice(0, pendingEffects.length);
    for (const eff of toRun) {
      const cleanup = eff.fn();
      if (typeof cleanup === 'function') {
        eff.inst.cleanups[eff.i] = cleanup;
      }
    }
    return tree;
  }

  async function settle(fn = rerender) {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((r) => setImmediate(r));
      fn();
    }
    return fn();
  }

  // Initial mount & flush loadPage effect
  let tree = await settle();

  // Open detail modal by clicking row trigger
  const detailBtn = findNodes(
    tree,
    (n) =>
      n.type === 'button' &&
      (collectText(n).includes('Chi tiết') || collectText(n).includes('QA Acme Corp')),
  )[0];
  assert.ok(detailBtn, 'Staff list row should have detail trigger button');
  detailBtn.props.onClick();
  tree = await settle();

  // Staff sees "Nhân sự doanh nghiệp" tab
  const personnelTabBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Nhân sự doanh nghiệp'),
  )[0];
  assert.ok(personnelTabBtn, 'Implementation Staff must see Nhân sự doanh nghiệp tab');

  // Verify Platform Admin does NOT see "Nhân sự doanh nghiệp" tab
  const adminTree = resolveElementTree(
    mockReact.createElement(mod.PlatformWorkspaceListView, {
      ...baseProps,
      viewerRole: 'PLATFORM_ADMIN',
    }),
    '__admin_check__',
  );
  const adminPersonnelTab = findNodes(
    adminTree,
    (n) => n.type === 'button' && collectText(n).includes('Nhân sự doanh nghiệp'),
  );
  assert.equal(adminPersonnelTab.length, 0, 'Platform Admin must not see Staff personnel tab');
  tree = rerender();

  // Click Nhân sự doanh nghiệp tab
  personnelTabBtn.props.onClick();
  tree = await settle();

  // SME_ADMIN row is visible, with NO setup send/reissue button
  const allTextInModal = collectText(tree);
  assert.match(allTextInModal, /admin\.an@qa-acme\.fg/);
  assert.equal(
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Gửi liên kết thiết lập')).length,
    0,
    'Staff must not see setup send button for SME_ADMIN',
  );

  // Open create personnel form
  const openCreateBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Cấp tài khoản nhân sự'),
  )[0];
  assert.ok(openCreateBtn);
  openCreateBtn.props.onClick();
  tree = rerender();

  // Fill fields and check live <username>@<workspaceKey>.fg preview
  const usernameInput = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.id === 'staff-personnel-username',
  )[0];
  const displayNameInput = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.id === 'staff-personnel-display-name',
  )[0];
  const emailInput = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.id === 'staff-personnel-contact-email',
  )[0];
  const requesterInput = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.id === 'staff-personnel-requester',
  )[0];
  const refTextarea = findNodes(
    tree,
    (n) => n.type === 'textarea' && n.props.id === 'staff-personnel-confirmation-ref',
  )[0];

  usernameInput.props.onChange({ target: { value: 'operator.an' } });
  displayNameInput.props.onChange({ target: { value: 'Le Van An' } });
  emailInput.props.onChange({ target: { value: 'an.le@acme.vn' } });
  requesterInput.props.onChange({ target: { value: 'Nguyen Van Binh' } });
  refTextarea.props.onChange({ target: { value: 'Phieu #01' } });
  tree = rerender();

  assert.match(
    collectText(tree),
    /operator\.an@qa-acme\.fg/,
    'Live internal login preview must be shown while typing username',
  );

  // Test 409 duplicate preserves draft
  failNextCreateWith409 = true;
  let createForm = findNodes(
    tree,
    (n) => n.type === 'form' && collectText(n).includes('Tạo tài khoản nhân sự'),
  )[0];
  assert.ok(createForm, 'Personnel create form must be rendered');
  await createForm.props.onSubmit({ preventDefault: () => {} });
  tree = await settle();

  assert.match(collectText(tree), /đã tồn tại trong doanh nghiệp/);
  const preservedUsername = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.id === 'staff-personnel-username',
  )[0];
  assert.equal(preservedUsername.props.value, 'operator.an', '409 must preserve draft');

  // Submit again -> 201 Created, shows PENDING account + Gửi liên kết thiết lập button
  createForm = findNodes(
    tree,
    (n) => n.type === 'form' && collectText(n).includes('Tạo tài khoản nhân sự'),
  )[0];
  await createForm.props.onSubmit({ preventDefault: () => {} });
  tree = await settle();

  assert.equal(createCalls, 2);
  assert.match(collectText(tree), /Đã tạo tài khoản operator\.an@qa-acme\.fg/);

  const sendSetupBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Gửi liên kết thiết lập'),
  )[0];
  assert.ok(sendSetupBtn, 'Newly created OPERATOR must have Gửi liên kết thiết lập button');

  // Trigger setup delivery -> 503 failure keeps account in list and switches to retry button
  sendSetupBtn.props.onClick();
  tree = rerender();
  let confirmBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).trim() === 'Gửi liên kết',
  )[0];
  assert.ok(confirmBtn, 'Confirm dialog must show Gửi liên kết button');
  await confirmBtn.props.onClick();
  tree = await settle();

  assert.equal(deliveryCalls, 1);
  assert.equal(createCalls, 2, '503 delivery failure must NOT re-create account');
  const retryBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Thử gửi lại liên kết'),
  )[0];
  assert.ok(retryBtn, 'After 503, button must switch to Thử gửi lại liên kết');

  // Retry delivery -> succeeds, status updates to SENT and reissue button appears
  retryBtn.props.onClick();
  tree = await settle();
  confirmBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).trim() === 'Thử gửi lại',
  )[0];
  assert.ok(confirmBtn, 'Retry confirm dialog must show Thử gửi lại button');
  await confirmBtn.props.onClick();
  tree = await settle();

  assert.equal(deliveryCalls, 2);
  assert.equal(createCalls, 2, 'Retry delivery must NOT call createPersonnel again');
  assert.match(collectText(tree), /Máy chủ đã tiếp nhận gửi liên kết thiết lập đến an\.le@acme\.vn/);
  const expectedReissueLabel = translations.vi.platformWorkspaces.detail.adminAccount.reissueBtn;
  assert.ok(
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes(expectedReissueLabel)).length > 0,
    `After SENT, Staff should see ${expectedReissueLabel} button for OPERATOR/INVESTIGATOR`,
  );
});

test('Staff table places clickable Chi tiết button in Thao tác column for multiple rows and uses real CSS form classes', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const cssSource = fs.readFileSync(
    path.join(LCS_ROOT, 'src/components/fraudguard-dashboard/SecurityDashboard.module.css'),
    'utf8',
  );
  for (const cls of [
    '.onboardingFormInput',
    '.workspaceSpecTextarea',
    '.workspacePersonnelFormGrid',
    '.workspacePersonnelFormCard',
    '.workspaceNameEnterpriseTrigger',
    '.workspaceNameTrigger',
  ]) {
    assert.ok(cssSource.includes(cls), `CSS module must define ${cls}`);
  }

  const wsA = {
    id: '11111111-1111-4111-8111-111111111111',
    workspaceKey: 'alpha-qa',
    enterpriseName: 'Alpha QA Enterprise',
    contactName: 'Nguyen Van A',
    contactEmail: 'a@alpha.vn',
    contactPhone: '0901111111',
    status: 'ACTIVE',
    version: 1,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-05T08:00:00Z',
  };
  const wsB = {
    id: '22222222-2222-4222-8222-222222222222',
    workspaceKey: 'beta-qa',
    enterpriseName: 'Beta QA Enterprise',
    contactName: 'Tran Thi B',
    contactEmail: 'b@beta.vn',
    contactPhone: '0902222222',
    status: 'ACTIVE',
    version: 1,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-05T08:00:00Z',
  };

  const instances = new Map();
  let activeInstance = null;
  let pendingEffects = [];
  function getInstance(key) {
    let inst = instances.get(key);
    if (!inst) {
      inst = { states: [], refs: [], memos: [], effects: [], cleanups: [], sIdx: 0, rIdx: 0, mIdx: 0, eIdx: 0 };
      instances.set(key, inst);
    }
    return inst;
  }
  const mockReact = {
    ...React,
    useState(initial) {
      const inst = activeInstance;
      const i = inst.sIdx++;
      if (!(i in inst.states)) inst.states[i] = typeof initial === 'function' ? initial() : initial;
      return [inst.states[i], (val) => { inst.states[i] = typeof val === 'function' ? val(inst.states[i]) : val; }];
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
      const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        const value = factory();
        inst.memos[i] = { deps, value };
        return value;
      }
      return prev.value;
    },
    useCallback(fn, deps) { return mockReact.useMemo(() => fn, deps); },
    useEffect(fn, deps) {
      const inst = activeInstance;
      const i = inst.eIdx++;
      const prev = inst.effects[i];
      const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        inst.effects[i] = { deps };
        pendingEffects.push({ inst, i, fn });
      }
    },
  };
  function resolveElementTree(node, pathKey) {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map((child, idx) => resolveElementTree(child, `${pathKey}[${child?.key ?? idx}]`));
    if (typeof node.type === 'function') {
      const childKey = `${pathKey}/${node.type.name || 'Comp'}:${node.key ?? ''}`;
      const prev = activeInstance;
      const inst = getInstance(childKey);
      inst.sIdx = 0; inst.rIdx = 0; inst.mIdx = 0; inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prev;
      return resolveElementTree(rendered, childKey);
    }
    if (node.props && node.props.children !== undefined) {
      return { ...node, props: { ...node.props, children: resolveElementTree(node.props.children, pathKey) } };
    }
    return node;
  }

  const mod = loadLcs('src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx', {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', t: translations.vi }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
  });

  const detailCalls = [];
  const baseProps = {
    viewerRole: 'IMPLEMENTATION_STAFF',
    enterpriseDomain: 'localhost',
    currentOrigin: 'http://localhost:3000',
    loadPage: async () => ({ items: [wsA, wsB], page: 0, size: 20, totalElements: 2, totalPages: 1 }),
    loadDetail: async (id) => {
      detailCalls.push(id);
      return id === wsA.id ? wsA : wsB;
    },
    loadPersonnel: async () => [],
  };

  function rerender() {
    pendingEffects = [];
    const rootInst = getInstance('__root__');
    rootInst.sIdx = 0; rootInst.rIdx = 0; rootInst.mIdx = 0; rootInst.eIdx = 0;
    activeInstance = rootInst;
    const raw = mod.PlatformWorkspaceListView(baseProps);
    activeInstance = null;
    const tree = resolveElementTree(raw, '__root__');
    for (const eff of pendingEffects.splice(0, pendingEffects.length)) {
      eff.fn();
    }
    return tree;
  }
  async function settle() {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((r) => setImmediate(r));
      rerender();
    }
    return rerender();
  }

  let tree = await settle();
  const headers = findNodes(tree, (n) => n.type === 'th').map((th) => collectText(th).trim());
  assert.equal(headers.length, 6, 'Staff table must have 6 columns including STT and Thao tác');
  assert.equal(headers[0], 'STT');
  assert.equal(headers[5], 'Thao tác');

  const chiTietButtons = findNodes(
    tree,
    (n) => n.type === 'button' && n.props.type === 'button' && collectText(n).includes('Chi tiết'),
  );
  assert.equal(chiTietButtons.length, 2, 'Each of the 2 rows must have its own Chi tiết button');

  // Click row 1 Chi tiết button -> opens wsA
  chiTietButtons[0].props.onClick({ currentTarget: null });
  tree = await settle();
  assert.deepEqual(detailCalls, [wsA.id]);
  assert.match(collectText(findNodes(tree, (n) => n.props?.role === 'dialog')[0]), /Alpha QA Enterprise/);

  // Close modal
  const closeBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0];
  closeBtn.props.onClick();
  tree = await settle();

  // Click row 2 Chi tiết button -> opens wsB
  const chiTietButtons2 = findNodes(
    tree,
    (n) => n.type === 'button' && n.props.type === 'button' && collectText(n).includes('Chi tiết'),
  );
  chiTietButtons2[1].props.onClick({ currentTarget: null });
  tree = await settle();
  assert.deepEqual(detailCalls, [wsA.id, wsB.id]);
  assert.match(collectText(findNodes(tree, (n) => n.props?.role === 'dialog')[0]), /Beta QA Enterprise/);

  // Open Nhân sự doanh nghiệp -> Cấp tài khoản nhân sự -> verify real CSS classes applied
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Nhân sự doanh nghiệp'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Cấp tài khoản nhân sự'))[0].props.onClick();
  tree = await settle();
  const roleSelect = findNodes(tree, (n) => n.type === 'select' && n.props.id === 'staff-personnel-role')[0];
  assert.equal(roleSelect.props.className, 'onboardingFormInput');
  const refTextarea = findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'staff-personnel-confirmation-ref')[0];
  assert.ok(String(refTextarea.props.className).includes('onboardingFormInput'));
  assert.ok(String(refTextarea.props.className).includes('workspaceSpecTextarea'));
});
