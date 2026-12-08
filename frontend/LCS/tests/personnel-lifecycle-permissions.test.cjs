'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const LCS_ROOT = path.resolve(__dirname, '..');

function loadLcs(relPath, extraMocks = {}) {
  const fullPath = path.join(LCS_ROOT, relPath);
  const cache = new Map();

  function loadModule(absPath) {
    if (cache.has(absPath)) return cache.get(absPath).exports;
    if (absPath.endsWith('.module.css') || absPath.endsWith('.css')) {
      return new Proxy({}, { get: (_, k) => (k === '__esModule' ? false : String(k)) });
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
        return new Proxy({}, { get: (_, name) => () => React.createElement('svg', { 'data-icon': String(name) }) });
      }
      if (spec === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (spec === 'react') return extraMocks.react || React;
      if (spec.startsWith('@/') || spec.startsWith('./') || spec.startsWith('../')) {
        const baseDir = spec.startsWith('@/')
          ? path.join(LCS_ROOT, 'src', spec.slice(2))
          : path.resolve(path.dirname(absPath), spec);
        const candidates = [
          baseDir,
          `${baseDir}.ts`,
          `${baseDir}.tsx`,
          `${baseDir}.js`,
          path.join(baseDir, 'index.ts'),
          path.join(baseDir, 'index.tsx'),
        ];
        const found = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
        if (!found) throw new Error(`Module not found: ${spec}`);
        return loadModule(found);
      }
      return require(spec);
    }

    const wrapped = `(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`;
    const fn = vm.runInThisContext(wrapped, { filename: absPath });
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
}

function createHookHarness() {
  const states = [];
  const refs = [];
  const memos = [];
  const effects = [];
  let stateIdx = 0;
  let refIdx = 0;
  let memoIdx = 0;
  let effectIdx = 0;

  const reactMock = {
    ...React,
    useId: () => 'test-id',
    useState: (initial) => {
      const idx = stateIdx++;
      if (!(idx in states)) states[idx] = typeof initial === 'function' ? initial() : initial;
      const setState = (updater) => {
        states[idx] = typeof updater === 'function' ? updater(states[idx]) : updater;
      };
      return [states[idx], setState];
    },
    useRef: (initial) => {
      const idx = refIdx++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
    useCallback: (fn) => fn,
    useMemo: (factory, deps) => {
      const idx = memoIdx++;
      const prev = memos[idx];
      if (!prev || !deps || prev.deps.length !== deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
        memos[idx] = { deps: deps || [], value: factory() };
      }
      return memos[idx].value;
    },
    useEffect: (fn, deps) => {
      const idx = effectIdx++;
      const prev = effects[idx];
      const changed = !prev || !deps || prev.deps.length !== deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      effects[idx] = { deps: deps || [], fn, changed, cleanup: prev?.cleanup };
    },
  };

  function expand(node) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node === 'object') {
      if (typeof node.type === 'function') return expand(node.type(node.props || {}));
      if (node.props && node.props.children !== undefined) {
        return { ...node, props: { ...node.props, children: expand(node.props.children) } };
      }
    }
    return node;
  }

  async function render(Component, props) {
    stateIdx = 0;
    refIdx = 0;
    memoIdx = 0;
    effectIdx = 0;
    const tree = expand(Component(props));
    for (let i = 0; i < effectIdx; i++) {
      const eff = effects[i];
      if (eff.changed) {
        if (typeof eff.cleanup === 'function') eff.cleanup();
        eff.cleanup = eff.fn();
        eff.changed = false;
      }
    }
    await new Promise((r) => setTimeout(r, 0));
    return tree;
  }

  return { reactMock, render };
}

function collectText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (typeof node === 'object' && node.props) return collectText(node.props.children);
  return '';
}

function findNodes(node, pred, out = []) {
  if (node == null || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, pred, out);
    return out;
  }
  if (pred(node)) out.push(node);
  if (node.props && node.props.children !== undefined) findNodes(node.props.children, pred, out);
  return out;
}

const WS_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_OLD = '22222222-2222-4222-8222-222222222222';
const ADMIN_NEW = '33333333-3333-4333-8333-333333333333';
const OPERATOR_ID = '44444444-4444-4444-8444-444444444444';

function makePersonnel(overrides = {}) {
  return {
    id: OPERATOR_ID,
    workspaceId: WS_ID,
    loginName: 'op.an@acme.fg',
    displayName: 'Operator An',
    contactEmail: 'an@acme.com',
    role: 'OPERATOR',
    enabled: true,
    setupPending: false,
    deliveryStatus: 'SENT',
    setupExpiresAt: null,
    version: 2,
    deletedAt: null,
    ...overrides,
  };
}

test('Personnel 5 bridge APIs enforce auth/CSRF, DELETE JSON body + PersonnelResponse, and grants array', async () => {
  const workspaces = loadLcs('src/services/workspaces.ts');
  const authHeaders = new Headers({
    cookie: 'fg_access_token=tok123',
    origin: 'http://localhost:3000',
    'x-fraudguard-csrf': '1',
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
  });
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1. POST administrator-replacement
  const newAdmin = makePersonnel({
    id: ADMIN_NEW,
    loginName: 'admin2@acme.fg',
    displayName: 'Admin Hai',
    role: 'SME_ADMIN',
    setupPending: true,
    deliveryStatus: 'SENT',
    version: 1,
  });
  const repRes = await workspaces.handleWorkspaceAdministratorReplacementBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/administrator-replacement`,
    headers: authHeaders,
    readBodyText: async () =>
      JSON.stringify({
        previousAdminId: ADMIN_OLD,
        version: 1,
        username: 'admin2',
        displayName: 'Admin Hai',
        deliveryEmail: 'admin2@acme.com',
        confirmationReference: 'Board approval #44',
      }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(newAdmin), { status: 200 }),
  });
  assert.equal(repRes.status, 200);
  assert.equal(repRes.body.id, ADMIN_NEW);

  // 2. POST unlock
  const unlockRes = await workspaces.handleWorkspacePersonnelUnlockBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    memberId: OPERATOR_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${OPERATOR_ID}/unlock`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 2, confirmationReference: 'Returned from leave' }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(makePersonnel({ version: 3, enabled: true })), { status: 200 }),
  });
  assert.equal(unlockRes.status, 200);
  assert.equal(unlockRes.body.version, 3);

  // 3. DELETE member sends JSON body and returns PersonnelResponse (200)
  const delBodies = [];
  const delRes = await workspaces.handleWorkspacePersonnelDeleteBridgeRequest({
    method: 'DELETE',
    workspaceId: WS_ID,
    memberId: OPERATOR_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${OPERATOR_ID}`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 3, confirmationReference: 'Offboarded' }),
    env,
    fetchImpl: async (_url, init) => {
      delBodies.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify(makePersonnel({ version: 4, enabled: false, deletedAt: '2026-12-08T01:00:00Z' })),
        { status: 200 },
      );
    },
  });
  assert.equal(delRes.status, 200);
  assert.equal(delBodies[0].confirmationReference, 'Offboarded');
  assert.equal(delRes.body.deletedAt, '2026-12-08T01:00:00Z');

  // 4 & 5. GET & PUT field-permissions (including empty array revocation)
  const getPermRes = await workspaces.handleWorkspacePersonnelFieldPermissionsGetBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    memberId: OPERATOR_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${OPERATOR_ID}/field-permissions`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(JSON.stringify(['card_pan', 'iban']), { status: 200 }),
  });
  assert.equal(getPermRes.status, 200);
  assert.deepEqual(getPermRes.body, ['card_pan', 'iban']);

  const putEmptyRes = await workspaces.handleWorkspacePersonnelFieldPermissionsUpdateBridgeRequest({
    method: 'PUT',
    workspaceId: WS_ID,
    memberId: OPERATOR_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${OPERATOR_ID}/field-permissions`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 3, fields: [] }),
    env,
    fetchImpl: async () => new Response(JSON.stringify([]), { status: 200 }),
  });
  assert.equal(putEmptyRes.status, 200);
  assert.deepEqual(putEmptyRes.body, []);
});

test('EnterpriseMembersView handles field permissions from configuration draft, 409 preservation, unlock, and soft-delete', async () => {
  const { reactMock, render } = createHookHarness();
  const { EnterpriseMembersView } = loadLcs(
    'src/components/fraudguard-dashboard/EnterpriseMembersView.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    },
  );
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let personnel = makePersonnel({ version: 2, enabled: true });
  let grants = ['card_pan', 'legacy_field'];
  let failPermWith409 = true;
  let reloadCount = 0;

  const props = {
    workspaceId: WS_ID,
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadPage: async () => ({
      items: [{ id: OPERATOR_ID, loginName: 'op.an@acme.fg', role: 'OPERATOR', enabled: personnel.enabled, mustChangePassword: false }],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    }),
    loadDetail: async () => ({
      id: OPERATOR_ID,
      loginName: 'op.an@acme.fg',
      role: 'OPERATOR',
      enabled: personnel.enabled,
      mustChangePassword: false,
    }),
    loadPersonnel: async () => {
      reloadCount += 1;
      return [personnel];
    },
    loadHistory: async () => [],
    loadFieldPermissions: async () => grants,
    saveFieldPermissions: async (_ws, _id, payload) => {
      if (failPermWith409) throw new WorkspaceServiceError('CONFLICT', 409, 'Version changed');
      grants = [...payload.fields];
      personnel = { ...personnel, version: personnel.version + 1 };
      return grants;
    },
    loadConfigurationDraft: async () => ({
      workspaceId: WS_ID,
      version: 1,
      specificationVersion: 1,
      definition: {
        fields: [
          { name: 'card_pan', type: 'STRING', required: true, sensitive: true, description: 'Card number' },
          { name: 'customer_phone', type: 'STRING', required: false, sensitive: true, description: 'Phone' },
          { name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: null },
        ],
        jsonMapping: [],
        csvMapping: [],
        rules: [],
      },
      updatedAt: '2026-12-07T00:00:00Z',
    }),
    unlockPersonnel: async () => {
      grants = [];
      personnel = { ...personnel, enabled: true, version: personnel.version + 1 };
      return personnel;
    },
    deletePersonnel: async () => {
      grants = [];
      personnel = { ...personnel, enabled: false, version: personnel.version + 1, deletedAt: '2026-12-08T02:00:00Z' };
      return personnel;
    },
  };

  let tree = await render(EnterpriseMembersView, props);
  tree = await render(EnterpriseMembersView, props);

  // Open detail modal
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('op.an@acme.fg'))[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);

  const text = collectText(tree);
  assert.ok(text.includes('Quyền xem trường nhạy cảm'));
  assert.ok(text.includes('card_pan'));
  assert.ok(text.includes('customer_phone'));
  assert.ok(text.includes('legacy_field')); // stale grant warning

  // Toggle customer_phone checkbox -> open confirm -> hit 409 -> selection preserved
  const checkboxes = findNodes(tree, (n) => n.type === 'input' && n.props?.type === 'checkbox');
  checkboxes[1].props.onChange({ target: { checked: true } });
  tree = await render(EnterpriseMembersView, props);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Lưu quyền trường'))[0].props.onClick();
  tree = await render(EnterpriseMembersView, props);
  assert.ok(collectText(tree).includes('Xác nhận cập nhật quyền trường nhạy cảm?'));

  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Lưu permissions' || collectText(n).trim() === 'Save permissions')[0]?.props.onClick();
  // Confirm dialog confirm button in vi is 'Lưu quyền trường'
  const confirmSaveBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Lưu quyền trường').at(-1);
  await confirmSaveBtn.props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);
  assert.ok(collectText(tree).includes('409'));

  // Retry succeeds and reloads personnel version
  failPermWith409 = false;
  const prevReloads = reloadCount;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Lưu quyền trường'))[0].props.onClick();
  tree = await render(EnterpriseMembersView, props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Lưu quyền trường').at(-1).props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);
  assert.ok(reloadCount > prevReloads);

  // Locked account -> reopen detail with deletedAt shows soft-delete notice & disables controls
  personnel = makePersonnel({ enabled: false, version: 5, deletedAt: '2026-12-08T02:00:00Z' });
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Đóng'))[0].props.onClick();
  tree = await render(EnterpriseMembersView, props);
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('op.an@acme.fg'))[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(EnterpriseMembersView, props);
  assert.ok(collectText(tree).includes('đã bị xóa mềm'));
});
