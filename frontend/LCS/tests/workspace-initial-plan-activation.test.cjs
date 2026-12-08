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

function createHarness(Component) {
  const states = [];
  const refs = [];
  const effects = [];
  let stateCursor = 0;
  let refCursor = 0;
  let effectCursor = 0;
  let currentProps = null;
  let tree = null;

  const mockReact = {
    ...React,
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
    useEffect(fn, deps) {
      const idx = effectCursor++;
      const prev = effects[idx];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        const cleanup = fn();
        effects[idx] = { deps, cleanup };
      }
    },
  };

  function expand(node) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
      return node;
    }
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      return expand(node.type(node.props));
    }
    if (node.props && node.props.children !== undefined) {
      return {
        ...node,
        props: {
          ...node.props,
          children: expand(node.props.children),
        },
      };
    }
    return node;
  }

  function render(props = currentProps) {
    currentProps = props;
    stateCursor = 0;
    refCursor = 0;
    effectCursor = 0;
    const raw = Component(props);
    tree = expand(raw);
    return tree;
  }

  async function settle(props = currentProps) {
    await new Promise((r) => setTimeout(r, 0));
    render(props);
    await new Promise((r) => setTimeout(r, 0));
    return render(props);
  }

  function cleanupAll() {
    for (const entry of effects) {
      if (entry && typeof entry.cleanup === 'function') entry.cleanup();
    }
  }

  return { mockReact, render, settle, cleanupAll };
}

const WS_A = '11111111-1111-4111-8111-111111111111';
const WS_B = '22222222-2222-4222-8222-222222222222';
const OFFER_FREE_ID = '33333333-3333-4333-8333-333333333333';
const OFFER_SUB_ID = '44444444-4444-4444-8444-444444444444';
const RELEASE_ID = '55555555-5555-4555-8555-555555555555';
const ADMIN_ID = '77777777-7777-4777-8777-777777777777';

const FREE_OFFER = {
  id: OFFER_FREE_ID,
  name: 'Starter Free',
  description: null,
  planType: 'FREE',
  monthlyPrice: null,
  annualPrice: null,
  currency: null,
  taxTreatment: null,
  available: true,
  version: 2,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const SUB_OFFER = {
  id: OFFER_SUB_ID,
  name: 'Pro Guard',
  description: null,
  planType: 'SUBSCRIPTION',
  monthlyPrice: 500000,
  annualPrice: 5000000,
  currency: 'VND',
  taxTreatment: 'VAT_INCLUDED',
  available: true,
  version: 7,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

function makeAllocation(overrides = {}) {
  return {
    workspaceId: WS_A,
    version: 0,
    offerId: OFFER_FREE_ID,
    offerName: 'Starter Free',
    planType: 'FREE',
    period: null,
    allocatedBy: ADMIN_ID,
    allocatedAt: '2026-12-07T09:00:00Z',
    ...overrides,
  };
}

function makeHandover(overrides = {}) {
  return {
    workspaceId: WS_A,
    version: 4,
    stage: 'APPROVED',
    draftVersion: 2,
    specificationVersion: 1,
    releaseId: RELEASE_ID,
    readyBy: ADMIN_ID,
    readyAt: '2026-12-07T08:00:00Z',
    approvedBy: ADMIN_ID,
    approvedAt: '2026-12-07T09:00:00Z',
    activatedBy: null,
    activatedAt: null,
    comment: null,
    ...overrides,
  };
}

function makeCurrent(overrides = {}) {
  return {
    workspaceId: WS_A,
    activationState: 'AWAITING_ACTIVATION',
    planType: 'FREE',
    activatedAt: null,
    validFrom: null,
    validUntil: null,
    canUseAi: false,
    canCreateCases: false,
    canPurchase: false,
    gatewayAvailable: true,
    initialAllocation: makeAllocation(),
    ...overrides,
  };
}

test('4 API bridges enforce initial-plan (first omit version, update with version), activation, and subscription/current contracts', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const calls = [];
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-1',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  // 1) GET initial-plan
  const getInit = await svc.handleWorkspaceInitialPlanGetBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/initial-plan`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-1', host: 'localhost:3000' }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify(makeAllocation()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(getInit.status, 200);
  assert.equal(calls[0], `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/initial-plan`);

  // 2) PUT initial-plan first allocation omits version
  const putFirst = await svc.handleWorkspaceInitialPlanAllocateBridgeRequest({
    method: 'PUT',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/initial-plan`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ offerId: OFFER_FREE_ID, offerVersion: 2, period: null }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (_url, init) => {
      const forwarded = JSON.parse(init.body);
      assert.equal('version' in forwarded, false);
      assert.equal(forwarded.offerVersion, 2);
      assert.equal(forwarded.period, null);
      return new Response(JSON.stringify(makeAllocation()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(putFirst.status, 200);

  // 3) PUT initial-plan update includes version & offerVersion
  const putUpdate = await svc.handleWorkspaceInitialPlanAllocateBridgeRequest({
    method: 'PUT',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/initial-plan`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, offerId: OFFER_SUB_ID, offerVersion: 7, period: 'MONTH' }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (_url, init) => {
      const forwarded = JSON.parse(init.body);
      assert.equal(forwarded.version, 0);
      assert.equal(forwarded.offerVersion, 7);
      assert.equal(forwarded.period, 'MONTH');
      return new Response(JSON.stringify(makeAllocation({ version: 1, offerId: OFFER_SUB_ID, offerName: 'Pro Guard', planType: 'SUBSCRIPTION', period: 'MONTH' })), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(putUpdate.status, 200);
  assert.equal(putUpdate.body.planType, 'SUBSCRIPTION');

  // 4) POST activation
  const actRes = await svc.handleWorkspaceActivationBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/activation`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ version: 4, releaseId: RELEASE_ID, accepted: true }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/activation`);
      assert.deepEqual(JSON.parse(init.body), { version: 4, releaseId: RELEASE_ID, accepted: true });
      return new Response(JSON.stringify(makeHandover({ stage: 'ACTIVE', version: 5, activatedBy: ADMIN_ID, activatedAt: '2026-12-07T10:00:00Z' })), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(actRes.status, 200);
  assert.equal(actRes.body.stage, 'ACTIVE');

  // 5) GET subscription/current
  const curRes = await svc.handleSubscriptionCurrentBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/subscription/current',
    headers: new Headers({ cookie: 'fg_access_token=jwt-1', host: 'localhost:3000' }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/subscription/current');
      return new Response(JSON.stringify(makeCurrent({ activationState: 'ACTIVE', planType: 'SUBSCRIPTION', canUseAi: true, canCreateCases: true, activatedAt: '2026-12-07T10:00:00Z', validFrom: '2026-12-07T10:00:00Z', validUntil: '2027-01-07T10:00:00Z' })), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(curRes.status, 200);
  assert.equal(curRes.body.canUseAi, true);
  assert.equal(curRes.body.canCreateCases, true);
});

test('Platform Admin allocates Free (no version) then updates to Subscription (with version), handles 409 and post-activation read-only', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  const savedPayloads = [];
  let harness;
  const { WorkspaceInitialPlanAndActivationPanel } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceInitialPlanAndActivationPanel.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
    },
  );
  harness = createHarness(WorkspaceInitialPlanAndActivationPanel);

  let currentAllocation = null;
  const props = {
    workspaceId: WS_A,
    viewerRole: 'PLATFORM_ADMIN',
    handoverStatus: makeHandover(),
    onReloadHandover: () => {},
    onHandoverUpdated: () => {},
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadInitialPlan: async () => {
      if (!currentAllocation) throw new WorkspaceServiceError('NOT_FOUND', 404, 'Initial allocation not found');
      return currentAllocation;
    },
    loadPlanOffers: async () => [FREE_OFFER, SUB_OFFER],
    saveInitialPlan: async (_ws, payload) => {
      savedPayloads.push(payload);
      if (savedPayloads.length === 3) {
        throw new WorkspaceServiceError('Allocation changed; reload', 409, 'CONFLICT');
      }
      currentAllocation = makeAllocation({
        version: currentAllocation ? currentAllocation.version + 1 : 0,
        offerId: payload.offerId,
        offerName: payload.offerId === OFFER_FREE_ID ? 'Starter Free' : 'Pro Guard',
        planType: payload.offerId === OFFER_FREE_ID ? 'FREE' : 'SUBSCRIPTION',
        period: payload.period,
      });
      return currentAllocation;
    },
  };

  harness.render(props);
  let tree = await harness.settle(props);
  assert.match(collectText(tree), /Chưa có gói ban đầu được cấp/);

  // First allocation (Starter Free) -> confirm -> omits version
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cấp gói ban đầu')[0].props.onClick();
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(props);

  assert.equal(savedPayloads.length, 1);
  assert.equal('version' in savedPayloads[0], false);
  assert.deepEqual(savedPayloads[0], { offerId: OFFER_FREE_ID, offerVersion: 2, period: null });

  // Switch to Pro Guard (SUBSCRIPTION, YEAR) -> update sends allocation.version & offerVersion=7
  const selects = findNodes(tree, (n) => n.type === 'select');
  selects[0].props.onChange({ target: { value: OFFER_SUB_ID } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'select')[1].props.onChange({ target: { value: 'YEAR' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cập nhật gói ban đầu')[0].props.onClick();
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(props);

  assert.equal(savedPayloads.length, 2);
  assert.deepEqual(savedPayloads[1], { version: 0, offerId: OFFER_SUB_ID, offerVersion: 7, period: 'YEAR' });

  // 409 conflict preserves selection without auto-retry
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cập nhật gói ban đầu')[0].props.onClick();
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(props);
  assert.equal(savedPayloads.length, 3);
  assert.match(collectText(tree), /409/);
  assert.equal(findNodes(tree, (n) => n.type === 'select')[0].props.value, OFFER_SUB_ID);

  // Activated workspace -> read-only
  const activeProps = {
    ...props,
    handoverStatus: makeHandover({ stage: 'ACTIVE', activatedAt: '2026-12-07T10:00:00Z' }),
  };
  harness.render(activeProps);
  tree = await harness.settle(activeProps);
  assert.equal(findNodes(tree, (n) => n.type === 'select').length, 0);
  assert.match(collectText(tree), /chuyển sang chỉ xem/);
  harness.cleanupAll();
});

test('SME Admin sees inactive entitlements before activation, requires approval + plan, activates once, and refreshes state', async () => {
  let harness;
  const { WorkspaceInitialPlanAndActivationPanel } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceInitialPlanAndActivationPanel.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
    },
  );
  harness = createHarness(WorkspaceInitialPlanAndActivationPanel);

  let currentCalls = 0;
  let handoverReloads = 0;
  const activationPayloads = [];
  let activatedState = false;

  const unapprovedProps = {
    workspaceId: WS_A,
    viewerRole: 'SME_ADMIN',
    handoverStatus: makeHandover({ stage: 'READY_FOR_REVIEW', approvedAt: null }),
    onReloadHandover: () => {
      handoverReloads += 1;
    },
    onHandoverUpdated: () => {},
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadInitialPlan: async () => makeAllocation({ offerId: OFFER_SUB_ID, offerName: 'Pro Guard', planType: 'SUBSCRIPTION', period: 'MONTH' }),
    loadSubscriptionCurrent: async () => {
      currentCalls += 1;
      if (!activatedState) {
        return makeCurrent({ planType: 'SUBSCRIPTION', canUseAi: false, canCreateCases: false });
      }
      return makeCurrent({
        activationState: 'ACTIVE',
        planType: 'SUBSCRIPTION',
        activatedAt: '2026-12-07T10:00:00Z',
        validFrom: '2026-12-07T10:00:00Z',
        validUntil: '2027-01-07T10:00:00Z',
        canUseAi: true,
        canCreateCases: true,
      });
    },
    submitActivation: async (_ws, payload) => {
      activationPayloads.push(payload);
      activatedState = true;
      return makeHandover({ stage: 'ACTIVE', version: 5, activatedBy: ADMIN_ID, activatedAt: '2026-12-07T10:00:00Z' });
    },
  };

  harness.render(unapprovedProps);
  let tree = await harness.settle(unapprovedProps);
  assert.match(collectText(tree), /Chưa hiệu lực/);
  const disabledBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Kích hoạt doanh nghiệp')[0];
  assert.equal(disabledBtn.props.disabled, true);

  // Approved -> enable activation -> Cancel triggers 0 POST -> Confirm triggers 1 POST & refreshes
  const approvedProps = {
    ...unapprovedProps,
    handoverStatus: makeHandover(),
  };
  harness.render(approvedProps);
  tree = await harness.settle(approvedProps);
  const activateBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Kích hoạt doanh nghiệp')[0];
  assert.equal(activateBtn.props.disabled, false);

  activateBtn.props.onClick();
  tree = harness.render(approvedProps);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = harness.render(approvedProps);
  assert.equal(activationPayloads.length, 0);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Kích hoạt doanh nghiệp')[0].props.onClick();
  tree = harness.render(approvedProps);
  const confirmBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Kích hoạt doanh nghiệp')[1];
  await confirmBtn.props.onClick();
  tree = await harness.settle(approvedProps);

  assert.equal(activationPayloads.length, 1);
  assert.deepEqual(activationPayloads[0], { version: 4, releaseId: RELEASE_ID, accepted: true });
  assert.ok(handoverReloads >= 1);
  assert.ok(currentCalls >= 2);
  assert.match(collectText(tree), /Đã kích hoạt \(ACTIVE\)/);
  assert.match(collectText(tree), /Đang bật/);

  // Workspace switch clears success banner
  harness.render({ ...approvedProps, workspaceId: WS_B });
  const switched = await harness.settle({ ...approvedProps, workspaceId: WS_B });
  assert.doesNotMatch(collectText(switched), /Đã kích hoạt doanh nghiệp thành công/);
  harness.cleanupAll();
});

test('Form initializes YEAR period accurately (even across MONTH -> YEAR workspace switch) and preserves user choice across 409 + reload review', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  const savedPayloads = [];
  let harness;
  const { WorkspaceInitialPlanAndActivationPanel } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceInitialPlanAndActivationPanel.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
    },
  );
  harness = createHarness(WorkspaceInitialPlanAndActivationPanel);

  let wsBVersion = 2;
  const baseProps = {
    workspaceId: WS_A,
    viewerRole: 'PLATFORM_ADMIN',
    handoverStatus: makeHandover(),
    onReloadHandover: () => {},
    onHandoverUpdated: () => {},
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadPlanOffers: async () => [FREE_OFFER, SUB_OFFER],
    loadInitialPlan: async (wsId) => {
      if (wsId === WS_A) {
        return makeAllocation({
          workspaceId: WS_A,
          version: 1,
          offerId: OFFER_SUB_ID,
          offerName: 'Pro Guard',
          planType: 'SUBSCRIPTION',
          period: 'MONTH',
        });
      }
      return makeAllocation({
        workspaceId: WS_B,
        version: wsBVersion,
        offerId: OFFER_SUB_ID,
        offerName: 'Pro Guard',
        planType: 'SUBSCRIPTION',
        period: 'YEAR',
      });
    },
    saveInitialPlan: async (_ws, payload) => {
      savedPayloads.push(payload);
      if (payload.version === 2 && payload.period === 'MONTH') {
        wsBVersion = 5;
        throw new WorkspaceServiceError('CONFLICT', 409, 'Allocation changed; reload');
      }
      return makeAllocation({
        workspaceId: WS_B,
        version: (payload.version ?? 0) + 1,
        offerId: payload.offerId,
        offerName: payload.offerId === OFFER_FREE_ID ? 'Starter Free' : 'Pro Guard',
        planType: payload.offerId === OFFER_FREE_ID ? 'FREE' : 'SUBSCRIPTION',
        period: payload.period,
      });
    },
  };

  // 1) Open WS_A (MONTH) -> selects MONTH
  harness.render(baseProps);
  let tree = await harness.settle(baseProps);
  let selects = findNodes(tree, (n) => n.type === 'select');
  assert.equal(selects[0].props.value, OFFER_SUB_ID);
  assert.equal(selects[1].props.value, 'MONTH');

  // 2) Switch to WS_B (YEAR) -> selects YEAR
  const wsBProps = { ...baseProps, workspaceId: WS_B };
  harness.render(wsBProps);
  tree = await harness.settle(wsBProps);
  selects = findNodes(tree, (n) => n.type === 'select');
  assert.equal(selects[0].props.value, OFFER_SUB_ID);
  assert.equal(selects[1].props.value, 'YEAR');

  // 3) Save without changing period -> sends period: 'YEAR'
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cập nhật gói ban đầu')[0].props.onClick();
  tree = harness.render(wsBProps);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(wsBProps);
  assert.deepEqual(savedPayloads[0], {
    version: 2,
    offerId: OFFER_SUB_ID,
    offerVersion: 7,
    period: 'YEAR',
  });

  // 4) Change period to MONTH -> trigger 409 -> reload -> keeps MONTH selection while displaying latest server v5
  findNodes(tree, (n) => n.type === 'select')[1].props.onChange({ target: { value: 'MONTH' } });
  tree = harness.render(wsBProps);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cập nhật gói ban đầu')[0].props.onClick();
  tree = harness.render(wsBProps);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(wsBProps);
  assert.match(collectText(tree), /409/);
  assert.equal(findNodes(tree, (n) => n.type === 'select')[1].props.value, 'MONTH');

  // Click "Tải lại dữ liệu" -> loads v5 from server, preserves user's MONTH choice, shows review banner
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tải lại dữ liệu')[0].props.onClick();
  tree = await harness.settle(wsBProps);
  assert.equal(findNodes(tree, (n) => n.type === 'select')[1].props.value, 'MONTH');
  assert.match(collectText(tree), /v5/);
  assert.match(collectText(tree), /xác nhận lại trước khi lưu/);

  // Confirm save again -> sends latest allocation.version (5) with user's preserved MONTH choice
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Cập nhật gói ban đầu')[0].props.onClick();
  tree = harness.render(wsBProps);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận lưu gói')[0].props.onClick();
  tree = await harness.settle(wsBProps);
  assert.deepEqual(savedPayloads[2], {
    version: 5,
    offerId: OFFER_SUB_ID,
    offerVersion: 7,
    period: 'MONTH',
  });
  harness.cleanupAll();
});

test('Implementation Staff does not render Initial Plan panel or call GET /initial-plan (prevents 403 Forbidden banner)', async () => {
  let harness;
  const { WorkspaceInitialPlanAndActivationPanel } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceInitialPlanAndActivationPanel.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
    },
  );
  harness = createHarness(WorkspaceInitialPlanAndActivationPanel);

  let initialPlanCalls = 0;
  let offersCalls = 0;
  let currentCalls = 0;
  const staffProps = {
    workspaceId: WS_A,
    viewerRole: 'IMPLEMENTATION_STAFF',
    handoverStatus: makeHandover(),
    onReloadHandover: () => {},
    onHandoverUpdated: () => {},
    onSessionExpired: () => {},
    onUnauthenticated: () => {},
    loadInitialPlan: async () => {
      initialPlanCalls += 1;
      throw new Error('Must not call initial-plan for Implementation Staff');
    },
    loadPlanOffers: async () => {
      offersCalls += 1;
      return [];
    },
    loadSubscriptionCurrent: async () => {
      currentCalls += 1;
      return null;
    },
  };

  let tree = harness.render(staffProps);
  tree = await harness.settle(staffProps);
  assert.equal(tree, null);
  assert.equal(initialPlanCalls, 0);
  assert.equal(offersCalls, 0);
  assert.equal(currentCalls, 0);
  harness.cleanupAll();
});
