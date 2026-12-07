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
    if (path.extname(absPath) === '.css') {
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
      if (spec.startsWith('@/')) {
        const mapped = path.join(LCS_ROOT, 'src', spec.slice(2));
        for (const candidate of [mapped, `${mapped}.ts`, `${mapped}.tsx`]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return loadModule(candidate);
        }
      }
      if (spec.startsWith('.')) {
        const mapped = path.resolve(path.dirname(absPath), spec);
        for (const candidate of [mapped, `${mapped}.ts`, `${mapped}.tsx`]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return loadModule(candidate);
        }
      }
      return require(spec);
    }

    const wrapped = vm.runInThisContext(
      '(function (exports, require, module, __filename, __dirname) {\n' + transpiled + '\n})',
      { filename: absPath },
    );
    wrapped(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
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

const WS_A = '11111111-1111-4111-8111-111111111111';
const WS_B = '22222222-2222-4222-8222-222222222222';
const JSON_TEST = '33333333-3333-4333-8333-333333333333';
const CSV_TEST = '44444444-4444-4444-8444-444444444444';
const REL_1 = '55555555-5555-4555-8555-555555555555';
const STAFF_1 = '66666666-6666-4666-8666-666666666666';

const SNAPSHOT_DEF = {
  fields: [{ name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: null }],
  jsonMapping: [{ target: 'amount', source: '/total', transform: 'DECIMAL', otherSource: null }],
  csvMapping: [{ target: 'amount', source: 'Total', transform: 'DECIMAL', otherSource: null }],
  rules: [
    {
      id: 'large',
      name: 'Large payment',
      description: null,
      enabled: true,
      logic: 'AND',
      conditions: [{ field: 'amount', operator: 'GTE', value: 800000 }],
    },
  ],
};

const RELEASE_1 = {
  id: REL_1,
  workspaceId: WS_A,
  number: 1,
  draftVersion: 0,
  specificationVersion: 1,
  evaluatorVersion: 'flat-rules-v1',
  definition: SNAPSHOT_DEF,
  jsonTestId: JSON_TEST,
  csvTestId: CSV_TEST,
  reviewNote: 'Verified JSON and CSV test runs',
  publishedBy: STAFF_1,
  publishedAt: '2026-12-07T08:10:00Z',
  readinessBy: null,
  readinessAt: null,
  confirmationReference: null,
};

const RELEASE_1_READY = {
  ...RELEASE_1,
  readinessBy: STAFF_1,
  readinessAt: '2026-12-07T08:15:00Z',
  confirmationReference: 'Technical review meeting 2026-12-07',
};

test('configuration release & readiness bridges enforce BE contracts and preserve 409 conflict details', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1) POST /releases
  const pubRes = await svc.handleWorkspaceConfigurationPublishBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
    }),
    readBodyText: async () =>
      JSON.stringify({
        version: 0,
        jsonTestId: JSON_TEST,
        csvTestId: CSV_TEST,
        reviewNote: 'Verified JSON and CSV test runs',
        approved: true,
      }),
    env,
    fetchImpl: async (url, init) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/releases`);
      assert.equal(init.method, 'POST');
      return new Response(JSON.stringify(RELEASE_1), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.body.id, REL_1);

  // Reject approved: false
  const badPub = await svc.handleWorkspaceConfigurationPublishBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
    }),
    readBodyText: async () =>
      JSON.stringify({
        version: 0,
        jsonTestId: JSON_TEST,
        csvTestId: CSV_TEST,
        reviewNote: 'Note',
        approved: false,
      }),
    env,
  });
  assert.equal(badPub.status, 400);

  // 2) GET /releases
  const listRes = await svc.handleWorkspaceConfigurationReleasesListBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases?page=0&size=20`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-token-1', host: 'localhost:3000' }),
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify({ items: [RELEASE_1], page: 0, size: 20, totalElements: 1, totalPages: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.items[0].number, 1);

  // 3) GET /releases/{releaseId}
  const detailRes = await svc.handleWorkspaceConfigurationReleaseDetailBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    releaseId: REL_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases/${REL_1}`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-token-1', host: 'localhost:3000' }),
    env,
    fetchImpl: async (url) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/releases/${REL_1}`);
      return new Response(JSON.stringify(RELEASE_1), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.definition.rules[0].id, 'large');

  // 4) POST /releases/{releaseId}/readiness + 409 preservation
  const readyRes = await svc.handleWorkspaceConfigurationReleaseReadinessBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    releaseId: REL_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases/${REL_1}/readiness`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
    }),
    readBodyText: async () =>
      JSON.stringify({ confirmationReference: 'Technical review meeting 2026-12-07', reviewed: true }),
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify(RELEASE_1_READY), { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.body.confirmationReference, 'Technical review meeting 2026-12-07');

  const conflictRes = await svc.handleWorkspaceConfigurationReleaseReadinessBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    releaseId: REL_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/releases/${REL_1}/readiness`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
    }),
    readBodyText: async () =>
      JSON.stringify({ confirmationReference: 'Different ref', reviewed: true }),
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Readiness evidence is already recorded' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.detail, 'Readiness evidence is already recorded');
});

test('WorkspaceConfigurationReleasesSection handles missing CSV test, publish with idempotent dedupe, 409 without auto-retry, detail snapshot, readiness, read-only role, and workspace switch', async () => {
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effects = [];
  let effectPrevDeps = [];
  let effectIdx = 0;
  let cbCache = [];
  let cbIdx = 0;
  let memoCache = [];
  let memoIdx = 0;

  const reactMock = {
    ...React,
    useState(init) {
      const i = stateIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      return [
        states[i],
        (val) => {
          states[i] = typeof val === 'function' ? val(states[i]) : val;
        },
      ];
    },
    useRef(init) {
      const i = refIdx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
    useCallback(fn, deps) {
      const i = cbIdx++;
      const prev = cbCache[i];
      if (!prev || !deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        cbCache[i] = { fn, deps };
      }
      return cbCache[i].fn;
    },
    useMemo(fn, deps) {
      const i = memoIdx++;
      const prev = memoCache[i];
      if (!prev || !deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        memoCache[i] = { val: fn(), deps };
      }
      return memoCache[i].val;
    },
    useEffect(fn, deps) {
      const i = effectIdx++;
      const prev = effectPrevDeps[i];
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, idx) => !Object.is(d, prev[idx]));
      if (changed) {
        effectPrevDeps[i] = deps;
        effects.push(fn);
      }
    },
  };

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationReleasesSection.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let currentWs = WS_A;
  let canManageReleases = false;
  let testHistoryNonce = 0;
  let hasCsvPassing = false;
  let publishMode = 'ok';
  let publishCalls = 0;
  let releasesWsA = [];
  let slowReleasesResolveA;
  let delayReleasesA = false;

  const onReloadDraft = () => {};
  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const onSelectedReleaseIdChange = () => {};

  const loadReceipts = async () => {
    const items = [
      {
        id: JSON_TEST,
        workspaceId: currentWs,
        draftVersion: 0,
        specificationVersion: 1,
        channel: 'JSON',
        evaluatorVersion: 'flat-rules-v1',
        total: 2,
        errors: 0,
        abnormal: 1,
        labeled: 2,
        mismatches: 0,
        passed: true,
        executedBy: STAFF_1,
        createdAt: '2026-12-07T08:00:00Z',
      },
    ];
    if (hasCsvPassing) {
      items.push({
        id: CSV_TEST,
        workspaceId: currentWs,
        draftVersion: 0,
        specificationVersion: 1,
        channel: 'CSV',
        evaluatorVersion: 'flat-rules-v1',
        total: 2,
        errors: 0,
        abnormal: 1,
        labeled: 2,
        mismatches: 0,
        passed: true,
        executedBy: STAFF_1,
        createdAt: '2026-12-07T08:02:00Z',
      });
    }
    return { items, page: 0, size: 50, totalElements: items.length, totalPages: 1 };
  };

  const loadReleases = async (wsId) => {
    if (wsId === WS_A && delayReleasesA) {
      return new Promise((resolve) => {
        slowReleasesResolveA = resolve;
      });
    }
    const items = wsId === WS_A ? releasesWsA : [];
    return { items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0 };
  };

  const publishRelease = async (_wsId, payload) => {
    publishCalls += 1;
    assert.equal(payload.approved, true);
    if (publishMode === 'conflict') {
      throw new WorkspaceServiceError('CONFLICT', 409, 'This draft revision was already published');
    }
    releasesWsA = [RELEASE_1];
    return RELEASE_1;
  };

  const loadReleaseDetail = async () => releasesWsA[0] ?? RELEASE_1;

  let readinessCalls = 0;
  const recordReadiness = async (_wsId, _relId, payload) => {
    readinessCalls += 1;
    assert.equal(payload.reviewed, true);
    const updated = { ...RELEASE_1_READY, confirmationReference: payload.confirmationReference };
    releasesWsA = [updated];
    return updated;
  };

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    cbIdx = 0;
    memoIdx = 0;
    return mod.WorkspaceConfigurationReleasesSection({
      workspaceId: currentWs,
      draftVersion: 0,
      specificationVersion: 1,
      isEditingDraft: false,
      canManageReleases,
      testHistoryNonce,
      onReloadDraft,
      onSessionExpired,
      onUnauthenticated,
      loadReceipts,
      loadReleases,
      publishRelease,
      loadReleaseDetail,
      recordReadiness,
      initialReleaseId: null,
      onSelectedReleaseIdChange,
    });
  }

  async function settle() {
    let tree = rerender();
    for (let i = 0; i < 6; i += 1) {
      while (effects.length > 0) {
        const queued = effects.splice(0);
        for (const fn of queued) fn();
      }
      await new Promise((r) => setImmediate(r));
      tree = rerender();
    }
    return tree;
  }

  // 1) Read-only role: no Publish button
  let tree = await settle();
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Phát hành cấu hình')).length, 0);

  // 2) Staff missing CSV passing test -> explicit CSV guidance, blocks publish
  canManageReleases = true;
  tree = await settle();
  assert.match(collectText(tree), /Chưa có kết quả CSV đạt cho v0/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Phát hành cấu hình'))[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Thiếu kết quả chạy thử CSV đạt/);
  assert.equal(publishCalls, 0);

  // 3) CSV passing arrives -> publish with reviewNote + confirm -> updates list without duplicate
  hasCsvPassing = true;
  testHistoryNonce += 1;
  tree = await settle();
  findNodes(tree, (n) => n.type === 'textarea')[0].props.onChange({ target: { value: 'Verified both channels' } });
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Phát hành cấu hình'))[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Xác nhận phát hành/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận phát hành'))[0].props.onClick();
  tree = await settle();
  assert.equal(publishCalls, 1);
  assert.match(collectText(tree), /Đã phát hành bản cấu hình #1/);
  assert.equal(findNodes(tree, (n) => n.type === 'tr').length, 2); // header + 1 release row

  // 4) 409 conflict on publish keeps reviewNote, does not auto-retry
  publishMode = 'conflict';
  findNodes(tree, (n) => n.type === 'textarea')[0].props.onChange({ target: { value: 'Retry note' } });
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Phát hành cấu hình'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận phát hành'))[0].props.onClick();
  tree = await settle();
  assert.equal(publishCalls, 2);
  assert.match(collectText(tree), /This draft revision was already published/);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, 'Retry note');

  // 5) Open Release Detail -> shows snapshot & 3 milestones -> record technical readiness
  findNodes(tree, (n) => n.props && typeof n.props.ariaLabel === 'string' && n.props.ariaLabel.includes('bản phát hành #1'))[0].props.onClick();
  tree = await settle();
  let txt = collectText(tree);
  assert.match(txt, /Snapshot trường & ánh xạ đã phát hành/);
  assert.match(txt, /3\. Duyệt bàn giao/);
  assert.match(txt, /Chưa có trạng thái bàn giao/);

  // Blank confirmationReference -> shows error & keeps button visible (0 readiness calls)
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Ghi nhận sẵn sàng kỹ thuật'))[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Vui lòng nhập căn cứ xác nhận/);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Ghi nhận sẵn sàng kỹ thuật')).length, 1);
  assert.equal(readinessCalls, 0);

  // Valid confirmationReference -> opens ActionConfirmDialog (initialFocus="cancel") -> Cancel keeps input & modal -> Confirm double-click sends 1 POST
  findNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'QA sign-off ref 001' } });
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Ghi nhận sẵn sàng kỹ thuật'))[0].props.onClick();
  tree = await settle();
  const confirmDlg = findNodes(tree, (n) => n.props && n.props.titleId === 'release-readiness-confirm-title')[0];
  assert.equal(confirmDlg.props.open, true);
  assert.equal(confirmDlg.props.initialFocus, 'cancel');
  confirmDlg.props.onCancel();
  tree = await settle();
  assert.equal(readinessCalls, 0);
  assert.equal(findNodes(tree, (n) => n.type === 'input')[0].props.value, 'QA sign-off ref 001');

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Ghi nhận sẵn sàng kỹ thuật'))[0].props.onClick();
  tree = await settle();
  const confirmDlg2 = findNodes(tree, (n) => n.props && n.props.titleId === 'release-readiness-confirm-title')[0];
  confirmDlg2.props.onConfirm();
  confirmDlg2.props.onConfirm();
  tree = await settle();
  assert.equal(readinessCalls, 1);
  txt = collectText(tree);
  assert.match(txt, /Đã ghi nhận sẵn sàng kỹ thuật/);
  assert.match(txt, /QA sign-off ref 001/);

  // Close modal & switch workspace A -> B discards slow A response
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await settle();
  delayReleasesA = true;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = rerender();
  while (effects.length > 0) {
    const queued = effects.splice(0);
    for (const fn of queued) fn();
  }
  currentWs = WS_B;
  tree = await settle();
  slowReleasesResolveA({ items: [RELEASE_1], page: 0, size: 20, totalElements: 1, totalPages: 1 });
  await new Promise((r) => setImmediate(r));
  tree = rerender();
  assert.match(collectText(tree), /Chưa có bản phát hành cấu hình nào/);
});

test('WorkspaceConfigurationReleasesSection scans receipt pages with early stop, separates receipt load error/retry, and aborts on workspace switch', async () => {
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effects = [];
  let effectPrevDeps = [];
  let effectIdx = 0;
  let cbCache = [];
  let cbIdx = 0;
  let memoCache = [];
  let memoIdx = 0;

  const reactMock = {
    ...React,
    useState(init) {
      const i = stateIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      return [
        states[i],
        (val) => {
          states[i] = typeof val === 'function' ? val(states[i]) : val;
        },
      ];
    },
    useRef(init) {
      const i = refIdx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
    useCallback(fn, deps) {
      const i = cbIdx++;
      const prev = cbCache[i];
      if (!prev || !deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        cbCache[i] = { fn, deps };
      }
      return cbCache[i].fn;
    },
    useMemo(fn, deps) {
      const i = memoIdx++;
      const prev = memoCache[i];
      if (!prev || !deps || deps.length !== prev.length || deps.some((d, idx) => !Object.is(d, prev[idx]))) {
        memoCache[i] = { val: fn(), deps };
      }
      return memoCache[i].val;
    },
    useEffect(fn, deps) {
      const i = effectIdx++;
      const prev = effectPrevDeps[i];
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, idx) => !Object.is(d, prev[idx]));
      if (changed) {
        effectPrevDeps[i] = deps;
        effects.push(fn);
      }
    },
  };

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationReleasesSection.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  const jsonReceipt = {
    id: JSON_TEST,
    workspaceId: WS_A,
    draftVersion: 0,
    specificationVersion: 1,
    channel: 'JSON',
    evaluatorVersion: 'flat-rules-v1',
    total: 2,
    errors: 0,
    abnormal: 1,
    labeled: 2,
    mismatches: 0,
    passed: true,
    executedBy: STAFF_1,
    createdAt: '2026-12-07T08:00:00Z',
  };
  const csvReceipt = {
    ...jsonReceipt,
    id: CSV_TEST,
    channel: 'CSV',
    createdAt: '2026-12-07T08:02:00Z',
  };

  let currentWs = WS_A;
  let scenario = 'early_stop'; // 'early_stop' | 'all_missing_csv' | 'page1_error' | 'delay_page1'
  let requestedPages = [];
  let releasesFetchCount = 0;
  let slowPage1Resolve;

  const onReloadDraft = () => {};
  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const onSelectedReleaseIdChange = () => {};
  const publishRelease = async () => RELEASE_1;
  const loadReleaseDetail = async () => RELEASE_1;
  const recordReadiness = async () => RELEASE_1_READY;
  const loadReleases = async () => {
    releasesFetchCount += 1;
    return { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
  };
  const loadReceipts = async (wsId, query) => {
    requestedPages.push({ wsId, page: query.page });
    if (wsId === WS_B) {
      return { items: [], page: 0, size: 50, totalElements: 0, totalPages: 0 };
    }
    if (scenario === 'early_stop') {
      if (query.page === 0) return { items: [jsonReceipt], page: 0, size: 50, totalElements: 3, totalPages: 3 };
      if (query.page === 1) return { items: [csvReceipt], page: 1, size: 50, totalElements: 3, totalPages: 3 };
      throw new Error('Should not fetch page 2 once both JSON and CSV are found');
    }
    if (scenario === 'all_missing_csv') {
      if (query.page === 0) return { items: [jsonReceipt], page: 0, size: 50, totalElements: 2, totalPages: 2 };
      return { items: [{ ...csvReceipt, passed: false }], page: 1, size: 50, totalElements: 2, totalPages: 2 };
    }
    if (scenario === 'page1_error') {
      if (query.page === 0) return { items: [jsonReceipt], page: 0, size: 50, totalElements: 2, totalPages: 2 };
      throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
    }
    if (scenario === 'delay_page1') {
      if (query.page === 0) return { items: [jsonReceipt], page: 0, size: 50, totalElements: 2, totalPages: 2 };
      return new Promise((resolve) => {
        slowPage1Resolve = resolve;
      });
    }
    return { items: [], page: 0, size: 50, totalElements: 0, totalPages: 0 };
  };

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    cbIdx = 0;
    memoIdx = 0;
    return mod.WorkspaceConfigurationReleasesSection({
      workspaceId: currentWs,
      draftVersion: 0,
      specificationVersion: 1,
      isEditingDraft: false,
      canManageReleases: true,
      testHistoryNonce: 0,
      onReloadDraft,
      onSessionExpired,
      onUnauthenticated,
      loadReceipts,
      loadReleases,
      publishRelease,
      loadReleaseDetail,
      recordReadiness,
      initialReleaseId: null,
      onSelectedReleaseIdChange,
    });
  }

  async function settle() {
    let tree = rerender();
    for (let i = 0; i < 8; i += 1) {
      while (effects.length > 0) {
        const queued = effects.splice(0);
        for (const fn of queued) fn();
      }
      await new Promise((r) => setImmediate(r));
      tree = rerender();
    }
    return tree;
  }

  // 1) JSON on page 0 + CSV on page 1 -> stops early before page 2!
  let tree = await settle();
  assert.deepEqual(requestedPages, [
    { wsId: WS_A, page: 0 },
    { wsId: WS_A, page: 1 },
  ]);
  assert.doesNotMatch(collectText(tree), /Chưa có kết quả/);
  assert.equal(findNodes(tree, (n) => n.type === 'select').length, 2);

  // 2) Error on page 1 -> shows error + Retry (NOT missing-channel text); Retry ONLY reloads receipts!
  requestedPages = [];
  scenario = 'page1_error';
  const releasesBeforeRetry = releasesFetchCount;
  // Trigger reload via workspace/testHistory? Use Refresh button on releases? No, trigger via changing scenario on WS_B -> WS_A or testHistoryNonce:
  currentWs = WS_B;
  tree = await settle();
  currentWs = WS_A;
  requestedPages = [];
  tree = await settle();
  const releasesAtSwitch = releasesFetchCount;
  let txt = collectText(tree);
  assert.match(txt, /Không tải được danh sách biên nhận chạy thử/);
  assert.doesNotMatch(txt, /Chưa có kết quả CSV đạt/);

  scenario = 'early_stop';
  requestedPages = [];
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Thử lại')[0].props.onClick();
  tree = await settle();
  assert.equal(releasesFetchCount, releasesAtSwitch); // Retry did NOT re-fetch releases!
  assert.equal(findNodes(tree, (n) => n.type === 'select').length, 2);
  void releasesBeforeRetry;

  // 3) Scan all pages when CSV is missing -> checks page 0 and page 1, then reports missing CSV
  currentWs = WS_B;
  tree = await settle();
  scenario = 'all_missing_csv';
  currentWs = WS_A;
  requestedPages = [];
  tree = await settle();
  assert.deepEqual(requestedPages, [
    { wsId: WS_A, page: 0 },
    { wsId: WS_A, page: 1 },
  ]);
  assert.match(collectText(tree), /Chưa có kết quả CSV đạt cho v0/);

  // 4) Switch workspace A -> B while page 1 of A is in flight -> ignores late page 1 response from A
  currentWs = WS_B;
  tree = await settle();
  scenario = 'delay_page1';
  currentWs = WS_A;
  tree = rerender();
  for (let i = 0; i < 3; i += 1) {
    while (effects.length > 0) {
      const queued = effects.splice(0);
      for (const fn of queued) fn();
    }
    await new Promise((r) => setImmediate(r));
    tree = rerender();
  }
  currentWs = WS_B;
  tree = await settle();
  slowPage1Resolve({ items: [csvReceipt], page: 1, size: 50, totalElements: 2, totalPages: 2 });
  await new Promise((r) => setImmediate(r));
  tree = rerender();
  assert.match(collectText(tree), /Chưa có kết quả JSON đạt/);
  assert.doesNotMatch(collectText(tree), new RegExp(JSON_TEST));
});
