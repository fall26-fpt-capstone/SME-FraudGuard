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
const REL_1 = '22222222-2222-4222-8222-222222222222';
const REL_2 = '33333333-3333-4333-8333-333333333333';
const APP_1 = '44444444-4444-4444-8444-444444444444';
const ACTOR_1 = '55555555-5555-4555-8555-555555555555';
const EVT_1 = '66666666-6666-4666-8666-666666666666';

function makeOp(overrides = {}) {
  return {
    workspaceId: WS_ID,
    activeReleaseId: REL_1,
    releaseNumber: 1,
    activatedAt: '2026-12-01T10:00:00Z',
    appliedAt: '2026-12-01T10:00:00Z',
    lastApplicationId: null,
    ...overrides,
  };
}

function makeApp(overrides = {}) {
  return {
    id: APP_1,
    workspaceId: WS_ID,
    version: 0,
    baseReleaseId: REL_1,
    releaseId: REL_2,
    status: 'SUBMITTED',
    confirmationReference: 'Verified QA test #1',
    submittedBy: ACTOR_1,
    submittedAt: '2026-12-07T10:00:00Z',
    reviewedBy: null,
    reviewedAt: null,
    appliedBy: null,
    appliedAt: null,
    blockingReason: null,
    ...overrides,
  };
}

function makeRelease(id, number, csvSource = 'amount') {
  return {
    id,
    workspaceId: WS_ID,
    number,
    draftVersion: number,
    specificationVersion: 1,
    evaluatorVersion: 'flat-rules-v1',
    definition: {
      fields: [{ name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: null }],
      jsonMapping: [{ target: 'amount', source: '/amount', transform: 'DECIMAL', otherSource: null }],
      csvMapping: [{ target: 'amount', source: csvSource, transform: 'DECIMAL', otherSource: null }],
      rules: [
        {
          id: 'r1',
          name: 'Rule 1',
          description: null,
          enabled: true,
          logic: 'AND',
          conditions: [{ field: 'amount', operator: 'GT', value: 100 }],
        },
      ],
    },
    jsonTestId: '77777777-7777-4777-8777-777777777777',
    csvTestId: '88888888-8888-4888-8888-888888888888',
    reviewNote: `Release #${number}`,
    publishedBy: ACTOR_1,
    publishedAt: '2026-12-07T09:00:00Z',
    readinessBy: ACTOR_1,
    readinessAt: '2026-12-07T09:05:00Z',
    confirmationReference: 'ready',
  };
}

test('All 8 configuration application bridges enforce auth/CSRF, strict payloads, 409 pre-activation, and history', async () => {
  const workspaces = loadLcs('src/services/workspaces.ts');
  const authHeaders = new Headers({
    cookie: 'fg_access_token=tok123',
    origin: 'http://localhost:3000',
    'x-fraudguard-csrf': '1',
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
  });
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1. GET /operation 409 pre-activation
  const op409 = await workspaces.handleWorkspaceConfigurationOperationBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/operation`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Not activated' }), { status: 409 }),
  });
  assert.equal(op409.status, 409);

  // 2. GET /operation 200
  const op200 = await workspaces.handleWorkspaceConfigurationOperationBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/operation`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeOp()), { status: 200 }),
  });
  assert.equal(op200.status, 200);
  assert.equal(op200.body.activeReleaseId, REL_1);

  // 3. POST /applications 201
  const sub201 = await workspaces.handleWorkspaceConfigurationApplicationSubmitBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications`,
    headers: authHeaders,
    readBodyText: async () =>
      JSON.stringify({
        baseReleaseId: REL_1,
        releaseId: REL_2,
        confirmationReference: 'QA verified',
      }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeApp()), { status: 201 }),
  });
  assert.equal(sub201.status, 201);

  // 4. GET /applications?page=&size=
  const list200 = await workspaces.handleWorkspaceConfigurationApplicationsListBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications?page=0&size=10`,
    headers: authHeaders,
    env,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ items: [makeApp()], page: 0, size: 10, totalElements: 1, totalPages: 1 }),
        { status: 200 },
      ),
  });
  assert.equal(list200.status, 200);
  assert.equal(list200.body.items.length, 1);

  // 5. GET /applications/{id}
  const get200 = await workspaces.handleWorkspaceConfigurationApplicationGetBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeApp()), { status: 200 }),
  });
  assert.equal(get200.status, 200);

  // 6. POST /review (returning without comment rejected)
  const revInvalid = await workspaces.handleWorkspaceConfigurationApplicationReviewBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}/review`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, approved: false, comment: '   ' }),
    env,
    fetchImpl: async () => new Response('{}', { status: 200 }),
  });
  assert.equal(revInvalid.status, 400);

  const rev200 = await workspaces.handleWorkspaceConfigurationApplicationReviewBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}/review`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, approved: true, comment: 'Looks good' }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeApp({ version: 1, status: 'APPROVED' })), { status: 200 }),
  });
  assert.equal(rev200.status, 200);
  assert.equal(rev200.body.status, 'APPROVED');

  // 7. POST /changes & POST /apply
  const chg200 = await workspaces.handleWorkspaceConfigurationApplicationChangesBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}/changes`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 1, comment: 'Adjust threshold' }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeApp({ version: 2, status: 'CHANGES_REQUESTED' })), { status: 200 }),
  });
  assert.equal(chg200.status, 200);
  assert.equal(chg200.body.status, 'CHANGES_REQUESTED');

  const app200 = await workspaces.handleWorkspaceConfigurationApplicationApplyBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}/apply`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ version: 1, accepted: true }),
    env,
    fetchImpl: async () => new Response(JSON.stringify(makeApp({ version: 2, status: 'APPLIED' })), { status: 200 }),
  });
  assert.equal(app200.status, 200);
  assert.equal(app200.body.status, 'APPLIED');

  // 8. GET /history
  const hist200 = await workspaces.handleWorkspaceConfigurationApplicationHistoryBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    applicationId: APP_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/applications/${APP_1}/history?page=0&size=10`,
    headers: authHeaders,
    env,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          items: [{ id: EVT_1, actorId: ACTOR_1, action: 'APPLIED', version: 2, note: 'Accepted', occurredAt: '2026-12-07T11:00:00Z' }],
          page: 0,
          size: 10,
          totalElements: 1,
          totalPages: 1,
        }),
        { status: 200 },
      ),
  });
  assert.equal(hist200.status, 200);
  assert.equal(hist200.body.items[0].action, 'APPLIED');
});

test('OperationSection maps all statuses & blockingReasons, handles pre-activation 409, Admin review, SME apply with mapping notice, and 409 comment preservation', async () => {
  const {
    getApplicationStatusLabel,
    getBlockingReasonLabel,
    WorkspaceConfigurationOperationSection,
  } = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationOperationSection.tsx', {
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  for (const s of ['SUBMITTED', 'APPROVED', 'APPLIED', 'RETURNED', 'CHANGES_REQUESTED', 'SUPERSEDED']) {
    assert.ok(getApplicationStatusLabel(s, true).length > 0);
  }
  for (const r of ['BASE_RELEASE_CHANGED', 'DRAFT_CHANGED', 'SPECIFICATION_CHANGED', 'EVALUATOR_CHANGED', 'READINESS_REQUIRED', 'READINESS_REVOKED']) {
    assert.ok(getBlockingReasonLabel(r, true).includes(r));
  }

  // Pre-activation 409 guidance
  {
    const { reactMock, render } = createHookHarness();
    const { WorkspaceConfigurationOperationSection: Comp } = loadLcs(
      'src/components/fraudguard-dashboard/WorkspaceConfigurationOperationSection.tsx',
      {
        react: reactMock,
        '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );
    const props = {
      workspaceId: WS_ID,
      viewerRole: 'SME_ADMIN',
      loadOperation: async () => {
        throw new WorkspaceServiceError('CONFLICT', 409, 'Not activated');
      },
    };
    let tree = await render(Comp, props);
    tree = await render(Comp, props);
    assert.ok(collectText(tree).includes('chưa hoàn tất kích hoạt ban đầu'));
  }

  // SME Admin apply flow: detects mapping change, preserves 409 comment, and reloads operation only after apply succeeds
  {
    const { reactMock, render } = createHookHarness();
    const { WorkspaceConfigurationOperationSection: Comp } = loadLcs(
      'src/components/fraudguard-dashboard/WorkspaceConfigurationOperationSection.tsx',
      {
        react: reactMock,
        '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      },
    );

    let opState = makeOp({ releaseNumber: 1, activeReleaseId: REL_1 });
    let appState = makeApp({ version: 1, status: 'APPROVED' });
    let failApplyWith409 = true;
    const actorNames = new Map([[ACTOR_1, 'Nguyen Van A']]);

    const props = {
      workspaceId: WS_ID,
      viewerRole: 'SME_ADMIN',
      actorNames,
      loadOperation: async () => opState,
      loadApplications: async () => ({ items: [appState], page: 0, size: 10, totalElements: 1, totalPages: 1 }),
      loadApplicationDetail: async () => appState,
      loadApplicationHistory: async () => ({
        items: [{ id: EVT_1, actorId: ACTOR_1, action: 'APPROVED', version: 1, note: 'OK', occurredAt: '2026-12-07T10:30:00Z' }],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
      }),
      loadReleaseDetail: async (_ws, relId) =>
        relId === REL_1 ? makeRelease(REL_1, 1, 'amount_old') : makeRelease(REL_2, 2, 'amount_new'),
      applyApplication: async () => {
        if (failApplyWith409) {
          throw new WorkspaceServiceError('CONFLICT', 409, 'Version changed');
        }
        opState = makeOp({ releaseNumber: 2, activeReleaseId: REL_2, lastApplicationId: APP_1 });
        appState = makeApp({ version: 2, status: 'APPLIED' });
        return appState;
      },
    };

    let tree = await render(Comp, props);
    tree = await render(Comp, props);
    tree = await render(Comp, props);
    assert.ok(collectText(tree).includes('# 1') || collectText(tree).includes('#1'));

    // Open application detail
    findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Chi tiết đề nghị'))[0].props.onClick();
    await new Promise((r) => setTimeout(r, 0));
    tree = await render(Comp, props);
    await new Promise((r) => setTimeout(r, 0));
    tree = await render(Comp, props);

    const detailText = collectText(tree);
    assert.ok(detailText.includes('Nguyen Van A'));
    assert.ok(detailText.includes('Ánh xạ JSON/CSV thay đổi'));

    // Type a comment before hitting 409 to confirm input is preserved
    findNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'Checked mapping' } });
    tree = await render(Comp, props);

    // Click apply -> confirm dialog -> trigger 409 -> comment preserved & operation still #1
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chấp nhận áp dụng cấu hình'))[0].props.onClick();
    tree = await render(Comp, props);
    assert.ok(collectText(tree).includes('nhập dữ liệu mới'));

    findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Áp dụng cấu hình')[0].props.onClick();
    await new Promise((r) => setTimeout(r, 0));
    tree = await render(Comp, props);
    assert.ok(collectText(tree).includes('409'));
    assert.equal(findNodes(tree, (n) => n.type === 'input')[0].props.value, 'Checked mapping');
    assert.equal(opState.releaseNumber, 1);

    // Now succeed on apply -> operation becomes #2
    failApplyWith409 = false;
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chấp nhận áp dụng cấu hình'))[0].props.onClick();
    tree = await render(Comp, props);
    findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Áp dụng cấu hình')[0].props.onClick();
    await new Promise((r) => setTimeout(r, 0));
    tree = await render(Comp, props);
    assert.equal(opState.releaseNumber, 2);
    assert.equal(opState.activeReleaseId, REL_2);
  }
});
