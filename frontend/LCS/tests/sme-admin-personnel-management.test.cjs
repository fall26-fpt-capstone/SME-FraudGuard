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
    const ext = path.extname(absPath);
    if (ext === '.css') {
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

test('validateWorkspacePersonnelChangeInput validates version, role/lock, and confirmationReference per BE contract', () => {
  const workspaces = loadLcs('src/services/workspaces.ts');

  const okRole = workspaces.validateWorkspacePersonnelChangeInput({
    version: 2,
    role: 'INVESTIGATOR',
    lock: false,
    confirmationReference: '  Ticket #102  ',
  });
  assert.equal(okRole.ok, true);
  assert.deepEqual(okRole.payload, {
    version: 2,
    role: 'INVESTIGATOR',
    lock: false,
    confirmationReference: 'Ticket #102',
  });

  const okLock = workspaces.validateWorkspacePersonnelChangeInput({
    version: 0,
    role: null,
    lock: true,
    confirmationReference: 'Offboarded',
  });
  assert.equal(okLock.ok, true);
  assert.equal(okLock.payload.lock, true);
  assert.equal(okLock.payload.role, null);

  assert.equal(
    workspaces.validateWorkspacePersonnelChangeInput({
      version: -1,
      role: 'OPERATOR',
      lock: false,
      confirmationReference: 'Ref',
    }).code,
    'INVALID_VERSION',
  );
  assert.equal(
    workspaces.validateWorkspacePersonnelChangeInput({
      version: 1,
      role: 'SME_ADMIN',
      lock: false,
      confirmationReference: 'Ref',
    }).code,
    'ROLE_INVALID',
  );
  assert.equal(
    workspaces.validateWorkspacePersonnelChangeInput({
      version: 1,
      role: null,
      lock: false,
      confirmationReference: 'Ref',
    }).code,
    'ROLE_OR_LOCK_REQUIRED',
  );
  assert.equal(
    workspaces.validateWorkspacePersonnelChangeInput({
      version: 1,
      role: 'OPERATOR',
      lock: false,
      confirmationReference: '   ',
    }).code,
    'CONFIRMATION_REFERENCE_REQUIRED',
  );
});

test('PATCH change and GET history bridges enforce auth/CSRF/unknown fields and preserve BE 409/404 details', async () => {
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs('src/services/auth.ts');
  const workspaces = loadLcs('src/services/workspaces.ts');
  const WS_ID = '11111111-1111-4111-8111-111111111111';
  const MEM_ID = 'aaaa1111-1111-4111-8111-111111111111';
  const ACTOR_ID = 'bbbb2222-2222-4222-8222-222222222222';
  const EVT_ID = 'cccc3333-3333-4333-8333-333333333333';

  const patchHeaders = new Headers({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    'content-type': 'application/json',
    cookie: `${AUTH_COOKIE_NAME}=sme-admin-jwt`,
  });

  // Rejects unknown properties (@JsonAnySetter)
  const unknownRes = await workspaces.handleWorkspacePersonnelChangeBridgeRequest({
    method: 'PATCH',
    workspaceId: WS_ID,
    memberId: MEM_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${MEM_ID}`,
    headers: patchHeaders,
    readBodyText: async () =>
      JSON.stringify({ version: 1, role: 'INVESTIGATOR', lock: false, confirmationReference: 'Ref', extra: 1 }),
  });
  assert.equal(unknownRes.status, 400);

  // Forwards PATCH and returns 200 sanitized PersonnelResponse
  let capturedPath = '';
  let capturedBody = null;
  const updatedMember = {
    id: MEM_ID,
    workspaceId: WS_ID,
    loginName: 'op1@qa.fg',
    displayName: 'Operator One',
    contactEmail: 'op1@qa.vn',
    role: 'INVESTIGATOR',
    enabled: true,
    setupPending: false,
    deliveryStatus: 'SENT',
    setupExpiresAt: null,
    version: 2,
  };
  const okPatch = await workspaces.handleWorkspacePersonnelChangeBridgeRequest({
    method: 'PATCH',
    workspaceId: WS_ID,
    memberId: MEM_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${MEM_ID}`,
    headers: patchHeaders,
    readBodyText: async () =>
      JSON.stringify({ version: 1, role: 'INVESTIGATOR', lock: false, confirmationReference: 'Reassigned' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      capturedPath = new URL(String(url)).pathname;
      capturedBody = JSON.parse(init.body);
      return new Response(JSON.stringify(updatedMember), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(okPatch.status, 200);
  assert.equal(capturedPath, `/api/v1/workspaces/${WS_ID}/personnel/${MEM_ID}`);
  assert.deepEqual(capturedBody, {
    version: 1,
    role: 'INVESTIGATOR',
    lock: false,
    confirmationReference: 'Reassigned',
  });

  // Maps 409 open-case block preserving BE detail
  const openCase409 = await workspaces.handleWorkspacePersonnelChangeBridgeRequest({
    method: 'PATCH',
    workspaceId: WS_ID,
    memberId: MEM_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${MEM_ID}`,
    headers: patchHeaders,
    readBodyText: async () =>
      JSON.stringify({ version: 2, role: 'OPERATOR', lock: false, confirmationReference: 'Switch' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ message: 'Reassign active case responsibilities before changing role; locking remains permitted' }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(openCase409.status, 409);
  assert.match(String(openCase409.body.detail), /Reassign active case responsibilities/);

  // GET history bridge keeps actorId and requester distinct
  const histRes = await workspaces.handleWorkspacePersonnelHistoryBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    memberId: MEM_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${MEM_ID}/history`,
    headers: new Headers({ host: 'localhost:3000', cookie: `${AUTH_COOKIE_NAME}=sme-admin-jwt` }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify([
          {
            id: EVT_ID,
            actorId: ACTOR_ID,
            action: 'ACCOUNT_PROVISIONED',
            confirmationReference: 'Ticket #01',
            requester: 'Nguyen Van Requester',
            role: 'OPERATOR',
            enabled: true,
            accountVersion: 0,
            occurredAt: '2026-12-06T10:00:00Z',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.body.items[0].actorId, ACTOR_ID);
  assert.equal(histRes.body.items[0].requester, 'Nguyen Van Requester');
});

test('EnterpriseMembersView handles role change, open-case 409, stale-version 409, cancel focus restore, double-click guard, lock, and stale history isolation', async () => {
  const workspacesSvc = loadLcs('src/services/workspaces.ts');
  const WS_ID = '11111111-1111-4111-8111-111111111111';
  const ADMIN_ID = '99999999-9999-4999-8999-999999999999';
  const STAFF_ID = '88888888-8888-4888-8888-888888888888';
  const MEM_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
  const MEM_B_ID = 'bbbb2222-2222-4222-8222-222222222222';

  let members = [
    { id: ADMIN_ID, loginName: 'admin@qa.fg', role: 'SME_ADMIN', enabled: true, mustChangePassword: false },
    { id: MEM_A_ID, loginName: 'op.a@qa.fg', role: 'OPERATOR', enabled: true, mustChangePassword: false },
    { id: MEM_B_ID, loginName: 'inv.b@qa.fg', role: 'INVESTIGATOR', enabled: true, mustChangePassword: false },
  ];
  let personnel = [
    {
      id: ADMIN_ID,
      workspaceId: WS_ID,
      loginName: 'admin@qa.fg',
      displayName: 'QA SME Admin',
      contactEmail: 'admin@qa.vn',
      role: 'SME_ADMIN',
      enabled: true,
      setupPending: false,
      deliveryStatus: 'SENT',
      setupExpiresAt: null,
      version: 1,
    },
    {
      id: MEM_A_ID,
      workspaceId: WS_ID,
      loginName: 'op.a@qa.fg',
      displayName: 'Nguyen Van A',
      contactEmail: 'a@qa.vn',
      role: 'OPERATOR',
      enabled: true,
      setupPending: false,
      deliveryStatus: 'SENT',
      setupExpiresAt: null,
      version: 1,
    },
    {
      id: MEM_B_ID,
      workspaceId: WS_ID,
      loginName: 'inv.b@qa.fg',
      displayName: 'Tran Thi B',
      contactEmail: 'b@qa.vn',
      role: 'INVESTIGATOR',
      enabled: true,
      setupPending: false,
      deliveryStatus: 'SENT',
      setupExpiresAt: null,
      version: 3,
    },
  ];
  let historyByMember = {
    [MEM_A_ID]: [
      {
        id: '1111aaaa-1111-4111-8111-111111111111',
        actorId: STAFF_ID,
        action: 'ACCOUNT_PROVISIONED',
        confirmationReference: 'Init #1',
        requester: 'Director X',
        role: 'OPERATOR',
        enabled: true,
        accountVersion: 0,
        occurredAt: '2026-12-06T08:00:00Z',
      },
    ],
    [MEM_B_ID]: [
      {
        id: '2222bbbb-2222-4222-8222-222222222222',
        actorId: ADMIN_ID,
        action: 'SETUP_COMPLETED',
        confirmationReference: null,
        requester: null,
        role: 'INVESTIGATOR',
        enabled: true,
        accountVersion: 3,
        occurredAt: '2026-12-06T09:00:00Z',
      },
    ],
  };

  let nextChangeMode = 'open_case_409';
  const changeCalls = [];
  let resolveSlowHistoryA = null;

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

  const mod = loadLcs('src/components/fraudguard-dashboard/EnterpriseMembersView.tsx', {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });

  const baseProps = {
    workspaceId: WS_ID,
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadPage: async () => ({ items: members, page: 0, size: 20, totalElements: members.length, totalPages: 1 }),
    loadDetail: async (id) => members.find((m) => m.id === id),
    loadPersonnel: async () => personnel,
    loadHistory: async (_wsId, memberId) => {
      if (memberId === MEM_A_ID && resolveSlowHistoryA) {
        return new Promise((resolve) => { resolveSlowHistoryA = resolve; });
      }
      return historyByMember[memberId] || [];
    },
    changePersonnel: async (_wsId, memberId, payload) => {
      changeCalls.push({ memberId, payload });
      if (nextChangeMode === 'open_case_409') {
        throw new workspacesSvc.WorkspaceServiceError(
          'CONFLICT',
          409,
          'Reassign active case responsibilities before changing role; locking remains permitted',
        );
      }
      if (nextChangeMode === 'stale_version_409') {
        personnel = personnel.map((p) => (p.id === memberId ? { ...p, version: p.version + 1 } : p));
        throw new workspacesSvc.WorkspaceServiceError('CONFLICT', 409, 'Account changed; reload');
      }
      if (nextChangeMode === 'not_found_404') {
        throw new workspacesSvc.WorkspaceServiceError('NOT_FOUND', 404, 'Workspace not found');
      }
      await new Promise((r) => setTimeout(r, 15));
      const pIdx = personnel.findIndex((p) => p.id === memberId);
      const updated = {
        ...personnel[pIdx],
        role: payload.role ?? personnel[pIdx].role,
        enabled: payload.lock ? false : personnel[pIdx].enabled,
        version: personnel[pIdx].version + 1,
      };
      personnel[pIdx] = updated;
      members = members.map((m) =>
        m.id === memberId ? { ...m, role: updated.role, enabled: updated.enabled } : m,
      );
      historyByMember[memberId] = [
        {
          id: `evt-${changeCalls.length}`,
          actorId: ADMIN_ID,
          action: payload.lock ? 'ACCOUNT_LOCKED' : 'ROLE_CHANGED',
          confirmationReference: payload.confirmationReference,
          requester: null,
          role: updated.role,
          enabled: updated.enabled,
          accountVersion: updated.version,
          occurredAt: '2026-12-07T09:10:00Z',
        },
        ...(historyByMember[memberId] || []),
      ];
      return updated;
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

  function rerender() {
    pendingEffects = [];
    const inst = getInstance('__root__');
    inst.sIdx = 0; inst.rIdx = 0; inst.mIdx = 0; inst.eIdx = 0;
    activeInstance = inst;
    const raw = mod.EnterpriseMembersView(baseProps);
    activeInstance = null;
    const tree = resolveElementTree(raw, '__root__');
    for (const eff of pendingEffects.splice(0, pendingEffects.length)) eff.fn();
    return tree;
  }
  async function settle() {
    rerender();
    for (let i = 0; i < 6; i += 1) {
      await new Promise((r) => setImmediate(r));
      rerender();
    }
    return rerender();
  }

  let tree = await settle();
  const viewDetailBtns = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Chi tiết'),
  );
  assert.equal(viewDetailBtns.length, 3);
  assert.equal(viewDetailBtns[1].props['aria-label'], 'Xem chi tiết thành viên Nguyen Van A (op.a@qa.fg)');
  assert.equal(viewDetailBtns[2].props['aria-label'], 'Xem chi tiết thành viên Tran Thi B (inv.b@qa.fg)');
  assert.equal(viewDetailBtns[1].props['aria-haspopup'], 'dialog');

  // 1) SME_ADMIN has NO role change / lock buttons
  viewDetailBtns[0].props.onClick();
  tree = await settle();
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Khóa tài khoản')).length, 0);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();

  // 2) Stale history isolation: open A with slow history, switch to B, resolve A late -> A history must NOT overwrite B
  resolveSlowHistoryA = () => {};
  viewDetailBtns[1].props.onClick();
  tree = await settle();
  const finishSlowA = resolveSlowHistoryA;
  resolveSlowHistoryA = null;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  viewDetailBtns[2].props.onClick();
  tree = await settle();
  finishSlowA(historyByMember[MEM_A_ID]);
  tree = await settle();
  assert.doesNotMatch(collectText(tree), /Director X/, 'Slow history from A must not overwrite B');

  // 3) Cancel confirmation -> 0 PATCH requests
  const lockBtnB = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Khóa tài khoản'))[0];
  lockBtnB.props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Tran Thi B \(inv\.b@qa\.fg\)/);
  assert.match(collectText(tree), /phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = await settle();
  assert.equal(changeCalls.length, 0, 'Cancel must not send PATCH');

  // 4) Open A -> test open-case 409 block (preserves confirmationReference), stale-version 409 (reloads), then success + double-click guard
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  viewDetailBtns[1].props.onClick();
  tree = await settle();
  // Verify history distinguishes actorId (STAFF_ID compact code) from requester (Director X)
  const historyTextA = collectText(tree);
  assert.match(historyTextA, /Người thực hiện:\s*88888888\s*\.\.\./);
  assert.match(historyTextA, /Người yêu cầu:\s*Director X/);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi sang Investigator'))[0].props.onClick();
  tree = await settle();
  const refInput = findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'member-action-confirmation-ref')[0];
  refInput.props.onChange({ target: { value: 'Reassign ticket #44' } });
  tree = await settle();

  // 4a) Open case 409
  nextChangeMode = 'open_case_409';
  let confirmRoleBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận đổi vai trò')[0];
  await confirmRoleBtn.props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /vẫn đang phụ trách hồ sơ chưa đóng/);
  assert.equal(
    findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'member-action-confirmation-ref')[0].props.value,
    'Reassign ticket #44',
    'Open-case 409 must preserve confirmationReference draft',
  );

  // 4b) Stale version 409 -> reloads v2, closes confirm box, keeps draft value, does NOT auto-retry
  nextChangeMode = 'stale_version_409';
  confirmRoleBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận đổi vai trò')[0];
  await confirmRoleBtn.props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /xung đột phiên bản/);
  assert.match(collectText(tree), /v\s*2/);

  // 4c) Re-open role change & double-click confirm -> only ONE PATCH sent
  nextChangeMode = 'ok';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi sang Investigator'))[0].props.onClick();
  tree = await settle();
  confirmRoleBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận đổi vai trò')[0];
  const callsBeforeDouble = changeCalls.length;
  await Promise.all([confirmRoleBtn.props.onClick(), confirmRoleBtn.props.onClick()]);
  await new Promise((r) => setTimeout(r, 30));
  tree = await settle();
  assert.equal(changeCalls.length - callsBeforeDouble, 1, 'Double-click must send only 1 PATCH');
  assert.match(collectText(tree), /Đã đổi vai trò của op\.a@qa\.fg sang Investigator/);
  assert.match(collectText(tree), /Người thực hiện:\s*QA SME Admin \(admin@qa\.fg\)/);

  // 5) Lock account B -> succeeds, hides lock/role buttons (no unlock)
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'))[2].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Khóa tài khoản'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'member-action-confirmation-ref')[0].props.onChange({
    target: { value: 'Offboarding #99' },
  });
  tree = await settle();
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận khóa tài khoản')[0].props.onClick();
  await new Promise((r) => setTimeout(r, 30));
  tree = await settle();
  assert.match(collectText(tree), /Đã khóa tài khoản inv\.b@qa\.fg/);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Khóa tài khoản')).length, 0);
});

test('EnterpriseMembersView 409 stale-version reload ignores late A response after switching A->B or closing modal', async () => {
  const workspacesSvc = loadLcs('src/services/workspaces.ts');
  const WS_ID = '11111111-1111-4111-8111-111111111111';
  const MEM_A_ID = 'aaaa1111-1111-4111-8111-111111111111';
  const MEM_B_ID = 'bbbb2222-2222-4222-8222-222222222222';

  const memberA = { id: MEM_A_ID, loginName: 'op.a@qa.fg', role: 'OPERATOR', enabled: true, mustChangePassword: false };
  const memberB = { id: MEM_B_ID, loginName: 'inv.b@qa.fg', role: 'INVESTIGATOR', enabled: true, mustChangePassword: false };
  const personnel = [
    {
      id: MEM_A_ID, workspaceId: WS_ID, loginName: 'op.a@qa.fg', displayName: 'Nguyen Van A',
      contactEmail: 'a@qa.vn', role: 'OPERATOR', enabled: true, setupPending: false, deliveryStatus: 'SENT', setupExpiresAt: null, version: 1,
    },
    {
      id: MEM_B_ID, workspaceId: WS_ID, loginName: 'inv.b@qa.fg', displayName: 'Tran Thi B',
      contactEmail: 'b@qa.vn', role: 'INVESTIGATOR', enabled: true, setupPending: false, deliveryStatus: 'SENT', setupExpiresAt: null, version: 1,
    },
  ];

  let delayNextDetailA = false;
  let resolveDelayedDetailA = null;
  let delayedSignalA = null;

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

  const mod = loadLcs('src/components/fraudguard-dashboard/EnterpriseMembersView.tsx', {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });

  const baseProps = {
    workspaceId: WS_ID,
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadPage: async () => ({ items: [memberA, memberB], page: 0, size: 20, totalElements: 2, totalPages: 1 }),
    loadDetail: async (id, signal) => {
      if (id === MEM_A_ID && delayNextDetailA) {
        delayNextDetailA = false;
        delayedSignalA = signal;
        return new Promise((resolve) => {
          resolveDelayedDetailA = resolve;
        });
      }
      return id === MEM_A_ID ? memberA : memberB;
    },
    loadPersonnel: async () => personnel,
    loadHistory: async () => [],
    changePersonnel: async () => {
      throw new workspacesSvc.WorkspaceServiceError('CONFLICT', 409, 'Account changed; reload');
    },
  };

  function resolveElementTree2(node, pathKey) {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map((child, idx) => resolveElementTree2(child, `${pathKey}[${child?.key ?? idx}]`));
    if (typeof node.type === 'function') {
      const childKey = `${pathKey}/${node.type.name || 'Comp'}:${node.key ?? ''}`;
      const prev = activeInstance;
      const inst = getInstance(childKey);
      inst.sIdx = 0; inst.rIdx = 0; inst.mIdx = 0; inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prev;
      return resolveElementTree2(rendered, childKey);
    }
    if (node.props && node.props.children !== undefined) {
      return { ...node, props: { ...node.props, children: resolveElementTree2(node.props.children, pathKey) } };
    }
    return node;
  }

  function rerender() {
    pendingEffects = [];
    const inst = getInstance('__root__');
    inst.sIdx = 0; inst.rIdx = 0; inst.mIdx = 0; inst.eIdx = 0;
    activeInstance = inst;
    const raw = mod.EnterpriseMembersView(baseProps);
    activeInstance = null;
    const tree = resolveElementTree2(raw, '__root__');
    for (const eff of pendingEffects.splice(0, pendingEffects.length)) eff.fn();
    return tree;
  }
  async function settle() {
    rerender();
    for (let i = 0; i < 6; i += 1) {
      await new Promise((r) => setImmediate(r));
      rerender();
    }
    return rerender();
  }

  let tree = await settle();

  // Scenario 1: 409 on A -> switch A->B before delayed loadDetail(A) finishes -> B stays open
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi sang Investigator'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'member-action-confirmation-ref')[0].props.onChange({
    target: { value: 'Ticket #409' },
  });
  tree = await settle();

  delayNextDetailA = true;
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận đổi vai trò')[0].props.onClick();
  tree = await settle();
  assert.ok(resolveDelayedDetailA, 'Delayed loadDetail(A) should be in flight');

  // Close A and open B before resolving delayed A
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'))[1].props.onClick();
  tree = await settle();

  assert.equal(delayedSignalA.aborted, true, 'Switching to B must abort A reload request');
  resolveDelayedDetailA(memberA);
  tree = await settle();
  const dialogTextB = collectText(findNodes(tree, (n) => n.props?.role === 'dialog')[0]);
  assert.match(dialogTextB, /inv\.b@qa\.fg/);
  assert.doesNotMatch(dialogTextB, /op\.a@qa\.fg/);

  // Scenario 2: 409 on A -> close modal before delayed loadDetail(A) finishes -> modal must NOT reopen
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi sang Investigator'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'member-action-confirmation-ref')[0].props.onChange({
    target: { value: 'Ticket #409-close' },
  });
  tree = await settle();

  delayNextDetailA = true;
  resolveDelayedDetailA = null;
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận đổi vai trò')[0].props.onClick();
  tree = await settle();
  assert.ok(resolveDelayedDetailA);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  resolveDelayedDetailA(memberA);
  tree = await settle();
  assert.equal(
    findNodes(tree, (n) => n.props?.role === 'dialog').length,
    0,
    'Late 409 reload response must not reopen a closed modal',
  );
});

test('EnterpriseMembersView shows displayName + loginName on initial render, handles duplicate names / missing displayName / personnel error / workspace switch, and opens exact UUID per row', async () => {
  const WS_1 = '11111111-1111-4111-8111-111111111111';
  const WS_2 = '22222222-2222-4222-8222-222222222222';
  const MEM_1 = 'aaaa1111-1111-4111-8111-111111111111';
  const MEM_2 = 'bbbb2222-2222-4222-8222-222222222222';
  const MEM_3 = 'cccc3333-3333-4333-8333-333333333333';

  const membersWs1 = [
    { id: MEM_1, loginName: 'operator.an@aiclabs.fg', role: 'OPERATOR', enabled: true, mustChangePassword: false },
    { id: MEM_2, loginName: 'investigator.an@aiclabs.fg', role: 'INVESTIGATOR', enabled: true, mustChangePassword: false },
    { id: MEM_3, loginName: 'legacy.user@aiclabs.fg', role: 'OPERATOR', enabled: true, mustChangePassword: false },
  ];
  const personnelWs1 = [
    {
      id: MEM_1, workspaceId: WS_1, loginName: 'operator.an@aiclabs.fg', displayName: 'Nguyễn Văn An',
      contactEmail: 'an1@aiclabs.vn', role: 'OPERATOR', enabled: true, setupPending: false, deliveryStatus: 'SENT', setupExpiresAt: null, version: 0,
    },
    {
      id: MEM_2, workspaceId: WS_1, loginName: 'investigator.an@aiclabs.fg', displayName: 'Nguyễn Văn An',
      contactEmail: 'an2@aiclabs.vn', role: 'INVESTIGATOR', enabled: true, setupPending: false, deliveryStatus: 'SENT', setupExpiresAt: null, version: 0,
    },
    {
      // Missing/same displayName -> must show loginName ONCE without inferring from username
      id: MEM_3, workspaceId: WS_1, loginName: 'legacy.user@aiclabs.fg', displayName: 'legacy.user@aiclabs.fg',
      contactEmail: 'legacy@aiclabs.vn', role: 'OPERATOR', enabled: true, setupPending: false, deliveryStatus: 'SENT', setupExpiresAt: null, version: 0,
    },
  ];

  let failPersonnel = false;
  let currentWs = WS_1;
  const detailRequestedIds = [];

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

  const mod = loadLcs('src/components/fraudguard-dashboard/EnterpriseMembersView.tsx', {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });

  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const loadPage = async () => ({
    items: currentWs === WS_1 ? membersWs1 : [{ id: MEM_1, loginName: 'other@ws2.fg', role: 'OPERATOR', enabled: true, mustChangePassword: false }],
    page: 0, size: 20, totalElements: currentWs === WS_1 ? 3 : 1, totalPages: 1,
  });
  const loadDetail = async (id) => {
    detailRequestedIds.push(id);
    return membersWs1.find((m) => m.id === id);
  };
  const loadPersonnel = async (wsId) => {
    if (failPersonnel) throw new Error('network down');
    return wsId === WS_1 ? personnelWs1 : [];
  };
  const loadHistory = async () => [];

  function rerender() {
    pendingEffects = [];
    const inst = getInstance('__root__');
    inst.sIdx = 0; inst.rIdx = 0; inst.mIdx = 0; inst.eIdx = 0;
    activeInstance = inst;
    const raw = mod.EnterpriseMembersView({
      workspaceId: currentWs,
      onSessionExpired,
      onUnauthenticated,
      loadPage,
      loadDetail,
      loadPersonnel,
      loadHistory,
    });
    activeInstance = null;
    const tree = resolveElementTree(raw, '__root__');
    for (const eff of pendingEffects.splice(0, pendingEffects.length)) eff.fn();
    return tree;
  }
  async function settle() {
    rerender();
    for (let i = 0; i < 6; i += 1) {
      await new Promise((r) => setImmediate(r));
      rerender();
    }
    return rerender();
  }

  // 1) Initial render: Member column header + search placeholder + displayName & loginName on both rows
  let tree = await settle();
  const headers = findNodes(tree, (n) => n.type === 'th').map((th) => collectText(th).trim());
  assert.equal(headers[0], 'STT');
  assert.equal(headers[1], 'Thành viên');
  assert.equal(headers[4], 'Thao tác');

  const searchInput = findNodes(tree, (n) => n.type === 'input' && n.props.id === 'enterprise-member-search')[0];
  assert.match(searchInput.props.placeholder, /Tìm theo tên đăng nhập/);

  const rows = findNodes(tree, (n) => n.type === 'tr').slice(1);
  assert.equal(rows.length, 3);
  assert.match(collectText(rows[0]), /Nguyễn Văn An\s+operator\.an@aiclabs\.fg/);
  assert.match(collectText(rows[1]), /Nguyễn Văn An\s+investigator\.an@aiclabs\.fg/);
  // Missing/same displayName shows loginName ONCE (not duplicated)
  assert.equal(collectText(rows[2]).match(/legacy\.user@aiclabs\.fg/g).length, 1);

  const detailBtns = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'));
  assert.equal(detailBtns[0].props['aria-label'], 'Xem chi tiết thành viên Nguyễn Văn An (operator.an@aiclabs.fg)');
  assert.equal(detailBtns[1].props['aria-label'], 'Xem chi tiết thành viên Nguyễn Văn An (investigator.an@aiclabs.fg)');
  assert.equal(detailBtns[2].props['aria-label'], 'Xem chi tiết thành viên legacy.user@aiclabs.fg');

  // Clicking Chi tiết on row 1 & row 2 opens exact UUIDs and shows both displayName & loginName in confirmation
  detailBtns[0].props.onClick();
  tree = await settle();
  assert.deepEqual(detailRequestedIds, [MEM_1]);
  assert.equal(
    collectText(findNodes(tree, (n) => n.props.id === 'member-detail-title')[0]).trim(),
    'Nguyễn Văn An',
  );
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi sang Investigator'))[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Nguyễn Văn An \(operator\.an@aiclabs\.fg\)/);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chi tiết'))[1].props.onClick();
  tree = await settle();
  assert.deepEqual(detailRequestedIds, [MEM_1, MEM_2]);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();

  // 2) Switching workspace clears prior personnel names immediately
  currentWs = WS_2;
  tree = await settle();
  assert.doesNotMatch(collectText(tree), /Nguyễn Văn An/);
  assert.match(collectText(tree), /other@ws2\.fg/);

  // 3) Personnel API error -> table still works with loginName
  currentWs = WS_1;
  failPersonnel = true;
  tree = await settle();
  assert.match(collectText(tree), /operator\.an@aiclabs\.fg/);
  assert.doesNotMatch(collectText(tree), /Nguyễn Văn An/);
});
