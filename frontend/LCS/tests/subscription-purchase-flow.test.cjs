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
  const callbacks = [];
  let callbackCursor = 0;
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
    useCallback(fn, deps) {
      const index = callbackCursor++;
      const previous = callbacks[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        callbacks[index] = { fn, deps };
      }
      return callbacks[index].fn;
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
    callbackCursor = 0;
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
const OFFER_SUB_ID = '22222222-2222-4222-8222-222222222222';
const OFFER_FREE_ID = '33333333-3333-4333-8333-333333333333';
const PURCHASE_ID = '44444444-4444-4444-8444-444444444444';
const REQ_1 = '55555555-5555-4555-8555-555555555555';
const REQ_2 = '66666666-6666-4666-8666-666666666666';

const SUB_OFFER = {
  id: OFFER_SUB_ID,
  name: 'FraudGuard Pro',
  description: 'Full AI + Rules monitoring',
  planType: 'SUBSCRIPTION',
  monthlyPrice: 500000,
  annualPrice: 5000000,
  currency: 'VND',
  taxTreatment: 'VAT 10% included',
  available: true,
  version: 3,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const FREE_OFFER = {
  id: OFFER_FREE_ID,
  name: 'Starter Free',
  description: 'Rule engine only',
  planType: 'FREE',
  monthlyPrice: 0,
  annualPrice: 0,
  currency: 'VND',
  taxTreatment: 'Tax exempt',
  available: true,
  version: 1,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

function makePurchase(overrides = {}) {
  return {
    id: PURCHASE_ID,
    requestId: REQ_1,
    offerId: OFFER_SUB_ID,
    offerName: 'FraudGuard Pro',
    offerVersion: 3,
    period: 'MONTH',
    amount: 500000,
    currency: 'VND',
    taxTreatment: 'VAT 10% included',
    status: 'PENDING',
    createdAt: '2026-12-07T10:00:00Z',
    checkoutExpiresAt: '2026-12-07T10:15:00Z',
    checkoutUrl: 'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?vnp_TxnRef=abc',
    providerTransactionNo: null,
    paidAt: null,
    appliedFrom: null,
    appliedUntil: null,
    ...overrides,
  };
}

function makeCurrent(overrides = {}) {
  return {
    workspaceId: WS_A,
    activationState: 'ACTIVE',
    planType: 'FREE',
    activatedAt: '2026-12-07T09:00:00Z',
    validFrom: null,
    validUntil: null,
    canUseAi: false,
    canCreateCases: false,
    canPurchase: true,
    gatewayAvailable: true,
    initialAllocation: null,
    ...overrides,
  };
}

test('5 subscription API bridges enforce contracts, pagination, requestId validation, and reconcile', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-sme',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });
  const getHeaders = new Headers({
    cookie: 'fg_access_token=jwt-sme',
    host: 'localhost:3000',
  });

  // 1) GET /subscription/offers
  const offersRes = await svc.handleSubscriptionOffersBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/subscription/offers?page=0&size=20',
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/subscription/offers?page=0&size=20');
      return new Response(JSON.stringify({ items: [SUB_OFFER], page: 0, size: 20, totalElements: 1, totalPages: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(offersRes.status, 200);
  assert.equal(offersRes.body.items.length, 1);

  // 2) POST /subscription/purchases
  const createRes = await svc.handleSubscriptionPurchaseCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/subscription/purchases',
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ requestId: REQ_1, offerId: OFFER_SUB_ID, offerVersion: 3, period: 'MONTH' }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/subscription/purchases');
      assert.deepEqual(JSON.parse(init.body), { requestId: REQ_1, offerId: OFFER_SUB_ID, offerVersion: 3, period: 'MONTH' });
      return new Response(JSON.stringify(makePurchase()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(createRes.status, 200);
  assert.equal(createRes.body.status, 'PENDING');

  // 3) GET /subscription/purchases
  const listRes = await svc.handleSubscriptionPurchaseListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/subscription/purchases?page=1&size=10',
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/subscription/purchases?page=1&size=10');
      return new Response(JSON.stringify({ items: [makePurchase()], page: 1, size: 10, totalElements: 11, totalPages: 2 }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.totalPages, 2);

  // 4) GET /subscription/purchases/{id}
  const detailRes = await svc.handleSubscriptionPurchaseDetailBridgeRequest({
    method: 'GET',
    purchaseId: PURCHASE_ID,
    requestUrl: `http://localhost:3000/api/subscription/purchases/${PURCHASE_ID}`,
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/subscription/purchases/${PURCHASE_ID}`);
      return new Response(JSON.stringify(makePurchase()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(detailRes.status, 200);

  // 5) POST /subscription/purchases/{id}/reconcile
  const reconcileRes = await svc.handleSubscriptionPurchaseReconcileBridgeRequest({
    method: 'POST',
    purchaseId: PURCHASE_ID,
    requestUrl: `http://localhost:3000/api/subscription/purchases/${PURCHASE_ID}/reconcile`,
    headers: postHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/subscription/purchases/${PURCHASE_ID}/reconcile`);
      return new Response(JSON.stringify(makePurchase({ status: 'PAID', paidAt: '2026-12-07T10:02:00Z', appliedFrom: '2026-12-07T10:02:00Z', appliedUntil: '2027-01-07T10:02:00Z', providerTransactionNo: '14567890' })), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(reconcileRes.status, 200);
  assert.equal(reconcileRes.body.status, 'PAID');
});

test('SmeSubscriptionView reuses same requestId on retry, generates new requestId on period change, reconciles PENDING, and handles gateway unavailable', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  let harness;
  let language = 'vi';
  const { SmeSubscriptionView } = loadLcs(
    'src/components/fraudguard-dashboard/SmeSubscriptionView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
    },
  );
  harness = createHarness(SmeSubscriptionView);

  let uuidIdx = 0;
  const uuids = [REQ_1, REQ_2];
  const sentPayloads = [];
  let paid = false;
  let navigatedUrl = '';
  let failNextCreate = true;

  const props = {
    workspaceId: WS_A,
    generateRequestId: () => uuids[uuidIdx++] || REQ_2,
    navigateToCheckout: (url) => {
      navigatedUrl = url;
    },
    loadCurrent: async () =>
      paid
        ? makeCurrent({
            planType: 'SUBSCRIPTION',
            validFrom: '2026-12-07T10:02:00Z',
            validUntil: '2027-01-07T10:02:00Z',
            canUseAi: true,
            canCreateCases: true,
          })
        : makeCurrent(),
    loadOffers: async () => ({
      items: [FREE_OFFER, SUB_OFFER],
      page: 0,
      size: 50,
      totalElements: 2,
      totalPages: 1,
    }),
    loadPurchases: async () => ({
      items: paid
        ? [makePurchase({ status: 'PAID', paidAt: '2026-12-07T10:02:00Z', appliedFrom: '2026-12-07T10:02:00Z', appliedUntil: '2027-01-07T10:02:00Z' })]
        : sentPayloads.length > 1
          ? [makePurchase()]
          : [],
      page: 0,
      size: 10,
      totalElements: sentPayloads.length > 1 ? 1 : 0,
      totalPages: sentPayloads.length > 1 ? 1 : 0,
    }),
    loadPurchaseDetail: async () =>
      paid
        ? makePurchase({ status: 'PAID', paidAt: '2026-12-07T10:02:00Z', appliedFrom: '2026-12-07T10:02:00Z', appliedUntil: '2027-01-07T10:02:00Z' })
        : makePurchase(),
    submitPurchase: async (payload) => {
      sentPayloads.push(payload);
      if (failNextCreate) {
        failNextCreate = false;
        throw new WorkspaceServiceError('UPSTREAM_ERROR', 503, 'Temporary network failure');
      }
      return makePurchase({ requestId: payload.requestId, period: payload.period });
    },
    submitReconcile: async () => {
      paid = true;
      return makePurchase({
        status: 'PAID',
        paidAt: '2026-12-07T10:02:00Z',
        appliedFrom: '2026-12-07T10:02:00Z',
        appliedUntil: '2027-01-07T10:02:00Z',
        providerTransactionNo: '14567890',
      });
    },
  };

  harness.render(props);
  let tree = await harness.settle(props);

  // Attempt 1 fails -> retry reuses exact REQ_1
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tạo đơn & thanh toán')[0].props.onClick();
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận tạo đơn')[0].props.onClick();
  tree = await harness.settle(props);
  assert.equal(sentPayloads[0].requestId, REQ_1);

  // Retry same offer/period -> exact same REQ_1!
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tạo đơn & thanh toán')[0].props.onClick();
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận tạo đơn')[0].props.onClick();
  tree = await harness.settle(props);
  assert.equal(sentPayloads[1].requestId, REQ_1);

  // Checkout button navigates to BE checkoutUrl
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Chuyển tới cổng thanh toán VNPay')[0].props.onClick();
  assert.match(navigatedUrl, /sandbox\.vnpaytest\.vn/);

  // Reconcile PENDING -> updates to PAID & refreshes current entitlements
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Kiểm tra thanh toán')[0].props.onClick();
  tree = await harness.settle(props);
  const txt = collectText(tree);
  assert.match(txt, /Thanh toán đã được xác nhận thành công/);
  assert.match(txt, /AI: Bật/);
  assert.match(txt, /Case: Bật/);

  // Regression: when initialAllocation is Free but current.planType is SUBSCRIPTION,
  // Free offer card must NOT be labeled "Gói đang sử dụng" (keep only form-selected "Đang chọn").
  const upgradedProps = {
    ...props,
    loadCurrent: async () =>
      makeCurrent({
        planType: 'SUBSCRIPTION',
        canUseAi: true,
        canCreateCases: true,
        initialAllocation: {
          offerId: OFFER_FREE_ID,
          offerName: 'Starter Free',
          planType: 'FREE',
          assignedAt: '2026-12-01T00:00:00Z',
        },
      }),
  };
  harness.render(upgradedProps);
  tree = await harness.settle(upgradedProps);
  const upgradedTxt = collectText(tree);
  const effectivePlanText = (rendered) => collectText(findNodes(rendered, (n) => n.type === 'span' && n.props.className === 'statValue')[0]);
  assert.equal(effectivePlanText(tree), 'Gói trả phí (SUBSCRIPTION)');
  language = 'en';
  tree = harness.render(upgradedProps);
  assert.equal(effectivePlanText(tree), 'Paid plan (SUBSCRIPTION)');
  language = 'vi';
  assert.equal(upgradedTxt.includes('Gói đang sử dụng'), false);
  assert.equal(upgradedTxt.includes('Current plan'), false);
  assert.match(upgradedTxt, /Đang chọn/);

  const expiredProps = {
    ...props,
    loadCurrent: async () => makeCurrent({
      planType: 'FREE',
      initialAllocation: { offerId: OFFER_SUB_ID, offerName: 'Old paid offer', planType: 'SUBSCRIPTION' },
    }),
  };
  harness.render(expiredProps);
  tree = await harness.settle(expiredProps);
  assert.equal(effectivePlanText(tree), 'Gói miễn phí (FREE)');
  language = 'en';
  tree = harness.render(expiredProps);
  assert.equal(effectivePlanText(tree), 'Free plan (FREE)');
  language = 'vi';

  // Gateway unavailable state disables checkout button
  const noGwProps = {
    ...props,
    loadCurrent: async () => makeCurrent({ gatewayAvailable: false, canPurchase: false }),
  };
  harness.render(noGwProps);
  tree = await harness.settle(noGwProps);
  assert.match(collectText(tree), /Cổng thanh toán VNPay hiện chưa được cấu hình/);
  assert.equal(
    findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tạo đơn & thanh toán')[0].props.disabled,
    true,
  );
  harness.cleanupAll();
});

test('PlatformPlanOfferListView create/edit modal validates inputs, saves, and loads saved values on reopen edit', async () => {
  let harness;
  const createdPayloads = [];
  const updatedPayloads = [];
  let savedOffer = {
    ...SUB_OFFER,
    id: OFFER_SUB_ID,
    name: 'Enterprise Gold',
    description: 'Updated description',
    monthlyPrice: 1200000,
    annualPrice: 12000000,
    taxTreatment: 'VAT 10% included',
    version: 0,
  };

  const { PlatformPlanOfferListView } = loadLcs(
    'src/components/fraudguard-dashboard/PlatformPlanOfferListView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
      '@/services/plan-offers': {
        fetchPlanOfferPage: async () => ({
          items: [savedOffer],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
        fetchPlanOfferDetail: async () => savedOffer,
        fetchPlanOfferHistory: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
        createPlanOffer: async (payload) => {
          createdPayloads.push(payload);
          savedOffer = { ...savedOffer, ...payload, version: 0 };
          return savedOffer;
        },
        updatePlanOffer: async (id, version, payload) => {
          updatedPayloads.push({ id, version, payload });
          savedOffer = { ...savedOffer, ...payload, version: version + 1 };
          return savedOffer;
        },
        retirePlanOffer: async () => ({ ...savedOffer, available: false }),
      },
    },
  );
  harness = createHarness(PlatformPlanOfferListView);

  const props = { onSessionExpired: () => {}, onUnauthenticated: () => {} };
  harness.render(props);
  let tree = await harness.settle(props);

  // Open Create modal -> submit blank -> inline field errors shown, 0 POSTs
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tạo gói')[0].props.onClick();
  tree = harness.render(props);
  const form = findNodes(tree, (n) => n.type === 'form' && n.props.id === 'plan-offer-editor-form')[0];
  await form.props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(props);
  assert.match(collectText(tree), /Tên gói bắt buộc/);
  assert.equal(createdPayloads.length, 0);

  // Fill form and save -> creates offer
  findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-name')[0].props.onChange({ target: { value: 'Enterprise Gold' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'plan-offer-desc')[0].props.onChange({ target: { value: 'AI Fraud Detection' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'select' && n.props.id === 'plan-offer-type')[0].props.onChange({ target: { value: 'SUBSCRIPTION' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-monthly')[0].props.onChange({ target: { value: '1200000' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-annual')[0].props.onChange({ target: { value: '12000000' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'plan-offer-tax')[0].props.onChange({ target: { value: 'VAT 10% included' } });
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'form' && n.props.id === 'plan-offer-editor-form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = await harness.settle(props);
  assert.equal(createdPayloads.length, 1);

  // Click Edit -> loads exact saved values into inputs
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Chỉnh sửa')[0].props.onClick();
  tree = harness.render(props);
  assert.equal(findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-name')[0].props.value, 'Enterprise Gold');
  assert.equal(findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-monthly')[0].props.value, '1200000');
  assert.equal(findNodes(tree, (n) => n.type === 'input' && n.props.id === 'plan-offer-annual')[0].props.value, '12000000');
  harness.cleanupAll();
});


test('VNPay return bridge forwards signed values and rejects unsigned or unverified success', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const params = new URLSearchParams({ vnp_TxnRef: 'reference', vnp_ResponseCode: '00',
    vnp_OrderInfo: 'Thanh toán gói + MONTH', vnp_SecureHash: 'hash', purchaseId: 'untrusted' });
  let calls = 0;
  const options = {
    method: 'GET', requestUrl: `http://localhost:3000/api/payments/vnpay/return?${params}`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-sme', host: 'localhost:3000' }),
    fetchImpl: async (url) => {
      calls++;
      const upstream = new URL(url);
      assert.equal(upstream.pathname, '/api/v1/payments/vnpay/return');
      assert.equal(upstream.searchParams.get('vnp_OrderInfo'), params.get('vnp_OrderInfo'));
      assert.equal(upstream.searchParams.get('vnp_SecureHash'), 'hash');
      assert.equal(upstream.searchParams.has('purchaseId'), false);
      return Response.json({ purchaseId: PURCHASE_ID, status: 'PAID', entitlementApplied: true });
    },
  };
  assert.equal((await svc.handleVnpayReturnBridgeRequest(options)).body.entitlementApplied, true);
  assert.equal((await svc.handleVnpayReturnBridgeRequest({ ...options,
    fetchImpl: async () => Response.json({ detail: 'Invalid signature' }, { status: 400 }) })).status, 400);
  assert.equal((await svc.handleVnpayReturnBridgeRequest({ ...options,
    requestUrl: 'http://localhost:3000/api/payments/vnpay/return?vnp_ResponseCode=00' })).status, 400);
  assert.equal(calls, 1);
  assert.equal((await svc.handleVnpayReturnBridgeRequest({ ...options, headers: new Headers() })).status, 401);
  assert.equal((await svc.handleVnpayReturnBridgeRequest({ ...options,
    fetchImpl: async () => Response.json({ purchaseId: PURCHASE_ID, status: 'PENDING', entitlementApplied: true }) })).status, 502);
});

test('VNPay return confirms on the server then refreshes current subscription and purchase history', async () => {
  let harness, paid = false, confirmations = 0, currentLoads = 0, purchaseLoads = 0;
  const { SmeSubscriptionView } = loadLcs('src/components/fraudguard-dashboard/SmeSubscriptionView.tsx', {
    react: new Proxy(React, { get(target, key) {
      return harness && harness.mockReact[key] ? harness.mockReact[key] : target[key];
    } }),
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
  });
  harness = createHarness(SmeSubscriptionView);
  const previousWindow = global.window;
  global.window = { location: { search: '?vnp_TxnRef=reference&vnp_ResponseCode=00&vnp_SecureHash=hash' } };
  const props = {
    workspaceId: WS_A,
    confirmPaymentReturn: async (params) => {
      confirmations++;
      assert.equal(params.get('vnp_SecureHash'), 'hash');
      await Promise.resolve(); paid = true;
      return { purchaseId: PURCHASE_ID, status: 'PAID', entitlementApplied: true };
    },
    loadCurrent: async () => { currentLoads++; return makeCurrent({ planType: paid ? 'SUBSCRIPTION' : 'FREE', canUseAi: paid }); },
    loadOffers: async () => ({ items: [FREE_OFFER, SUB_OFFER], page: 0, size: 50, totalElements: 2, totalPages: 1 }),
    loadPurchases: async () => { purchaseLoads++; return { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }; },
    loadPurchaseDetail: async () => makePurchase({ status: 'PAID' }),
  };
  try {
    harness.render(props); const confirmedTree = await harness.settle(props);
    assert.match(collectText(confirmedTree), /SUBSCRIPTION/);
    assert.equal(confirmations, 1);
    assert.ok(currentLoads >= 2, 'Subscription must reload after confirmation');
    assert.ok(purchaseLoads >= 2, 'Purchase history must reload after confirmation');
    harness.cleanupAll();
    harness = createHarness(SmeSubscriptionView);
    paid = false;
    currentLoads = 0;
    const rejectedProps = { ...props, confirmPaymentReturn: async () => { throw new Error('Invalid signature'); } };
    harness.render(rejectedProps);
    const rejectedTree = await harness.settle(rejectedProps);
    assert.match(collectText(rejectedTree), /Invalid signature/);
    assert.equal(paid, false);
    assert.equal(currentLoads, 1, 'Rejected return must not trigger an entitlement refresh');
  } finally { harness.cleanupAll(); global.window = previousWindow; }
});
