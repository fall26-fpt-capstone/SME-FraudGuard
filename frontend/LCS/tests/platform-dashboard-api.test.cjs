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

function createHarness(relPath, exportName, lang = 'vi', extraMocks = {}) {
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
    useCallback(fn, deps) {
      const idx = refCursor++;
      if (!(idx in refs) || !deps || !refs[idx].deps || deps.some((d, i) => !Object.is(d, refs[idx].deps[i]))) {
        refs[idx] = { fn, deps };
      }
      return refs[idx].fn;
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

  const mod = loadLcs(relPath, {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: lang, setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    ...extraMocks,
  });
  const Component = mod[exportName];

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
    tree = expand(Component(currentProps));
    return tree;
  }

  async function settle(ticks = 6) {
    for (let i = 0; i < ticks; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      render(currentProps);
    }
    return tree;
  }

  return { mod, render, settle };
}

function makeDashboard(overrides = {}) {
  return {
    generatedAt: '2026-12-09T04:00:00Z',
    timezone: 'Asia/Ho_Chi_Minh',
    period: {
      from: '2026-12-01',
      to: '2026-12-09',
      previousFrom: '2026-11-23',
      previousTo: '2026-12-01',
      granularity: 'DAY',
    },
    enterprises: {
      total: 10,
      activated: 7,
      onboarding: 3,
      free: 4,
      subscription: 3,
      expiredSubscription: 1,
    },
    availableOffers: 2,
    revenue: {
      currency: 'VND',
      recognizedAmount: '1500000',
      recognitionCount: 3,
      previousAmount: '1000000',
      changePercent: '50.00',
      sources: [
        { source: 'PLATFORM_ALLOCATION', amount: '500000', recognitionCount: 1 },
        { source: 'VNPAY', amount: '1000000', recognitionCount: 2 },
      ],
      series: [
        { date: '2026-12-01', amount: '500000', recognitionCount: 1 },
        { date: '2026-12-05', amount: '1000000', recognitionCount: 2 },
      ],
    },
    ...overrides,
  };
}

test('1. Calendar date conversion (inclusive UI end -> exclusive to), year/month boundaries, 366-day max, and decimal helpers', () => {
  const helper = loadLcs('src/services/platform-dashboard.ts');

  // Inclusive 2026-12-31 -> exclusive 2027-01-01 across year boundary
  const yearCross = helper.buildDashboardQueryFromInclusiveDates('2026-12-01', '2026-12-31', 'DAY', 'VND');
  assert.equal(yearCross.ok, true);
  assert.equal(yearCross.query.from, '2026-12-01');
  assert.equal(yearCross.query.to, '2027-01-01');
  assert.equal(yearCross.dayCount, 31);

  // Leap year 366 days inclusive (2024-01-01 .. 2024-12-31 -> to=2025-01-01, 366 days) allowed
  const leap366 = helper.buildDashboardQueryFromInclusiveDates('2024-01-01', '2024-12-31', 'MONTH', 'VND');
  assert.equal(leap366.ok, true);
  assert.equal(leap366.dayCount, 366);

  // 367 days rejected
  const over366 = helper.buildDashboardQueryFromInclusiveDates('2024-01-01', '2025-01-01', 'MONTH', 'VND');
  assert.equal(over366.ok, false);
  assert.equal(over366.reason, 'MAX_DAYS');

  // Reverse order rejected
  const badOrder = helper.buildDashboardQueryFromInclusiveDates('2026-12-10', '2026-12-01', 'DAY', 'VND');
  assert.equal(badOrder.ok, false);
  assert.equal(badOrder.reason, 'ORDER');

  // Exact decimal string formatting without float precision loss
  assert.equal(helper.formatDecimalMoneyString('12345678901234567890.50', 'VND', true), '12.345.678.901.234.567.890,5 VND');
  assert.equal(helper.formatDecimalMoneyString('1500000', 'VND', true), '1.500.000 VND');
  assert.equal(helper.toSafeChartNumber('1500000').ok, true);
  assert.equal(helper.toSafeChartNumber('12345678901234567890.50').ok, false);
});

test('2. BFF bridge GET /api/platform/dashboard enforces auth, query validation, 400/401/403/502 mapping, and payload parsing', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-admin', host: 'localhost:3000' });

  // Missing auth cookie -> 401
  const unauth = await svc.handlePlatformDashboardBridgeRequest({
    method: 'GET',
    headers: new Headers({ host: 'localhost:3000' }),
    requestUrl: 'http://localhost:3000/api/platform/dashboard?from=2026-12-01&to=2026-12-09&granularity=DAY&currency=VND',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async () => { throw new Error('Should not call upstream'); },
  });
  assert.equal(unauth.status, 401);

  // > 366 days -> 400
  const tooLong = await svc.handlePlatformDashboardBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/dashboard?from=2025-01-01&to=2026-01-03&granularity=DAY&currency=VND',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async () => { throw new Error('Should not call upstream'); },
  });
  assert.equal(tooLong.status, 400);

  // 403 Forbidden from BE -> 403
  const forbidden = await svc.handlePlatformDashboardBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/dashboard?from=2026-12-01&to=2026-12-09&granularity=DAY&currency=VND',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async () => new Response(JSON.stringify({ detail: 'Platform Admin required' }), { status: 403, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(forbidden.status, 403);

  // Malformed BE payload -> 502
  const malformed = await svc.handlePlatformDashboardBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/dashboard?from=2026-12-01&to=2026-12-09&granularity=DAY&currency=VND',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async () => new Response(JSON.stringify({ bad: true }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(malformed.status, 502);

  // Valid response -> 200 with exact decimal strings preserved
  const okRes = await svc.handlePlatformDashboardBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/dashboard?from=2026-12-01&to=2026-12-09&granularity=DAY&currency=VND',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.match(String(url), /\/api\/v1\/platform\/dashboard\?from=2026-12-01&to=2026-12-09&granularity=DAY&currency=VND$/);
      return new Response(JSON.stringify(makeDashboard()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.revenue.recognizedAmount, '1500000');
  assert.equal(okRes.body.revenue.changePercent, '50.00');
});

test('3. PlatformBusinessDashboardSection handles changePercent=null, unknown sources, zero state, large decimals, stale response discard, and account switch', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const h = createHarness(
    'src/components/fraudguard-dashboard/PlatformBusinessDashboardSection.tsx',
    'PlatformBusinessDashboardSection',
    'vi',
    { '@/services/workspaces': svc },
  );

  // Case A: changePercent=null, 0 revenue, 0 activated enterprises, unknown source kept truthfully
  let resolveSlow = null;
  let callCount = 0;
  const loadDashboard = async (query) => {
    callCount += 1;
    if (callCount === 1) {
      return makeDashboard({
        enterprises: { total: 2, activated: 0, onboarding: 2, free: 0, subscription: 0, expiredSubscription: 0 },
        revenue: {
          currency: 'VND',
          recognizedAmount: '0',
          recognitionCount: 0,
          previousAmount: '0',
          changePercent: null,
          sources: [
            { source: 'PLATFORM_ALLOCATION', amount: '0', recognitionCount: 0 },
            { source: 'VNPAY', amount: '0', recognitionCount: 0 },
            { source: 'MANUAL_INVOICE', amount: '0', recognitionCount: 0 },
          ],
          series: [{ date: '2026-12-01', amount: '0', recognitionCount: 0 }],
        },
      });
    }
    if (callCount === 2) {
      return new Promise((resolve) => {
        resolveSlow = resolve;
      });
    }
    return makeDashboard({
      period: { ...query, previousFrom: '2026-11-01', previousTo: query.from },
      revenue: {
        currency: 'VND',
        recognizedAmount: '99999999999999999999.25',
        recognitionCount: 1,
        previousAmount: '0',
        changePercent: null,
        sources: [{ source: 'VNPAY', amount: '99999999999999999999.25', recognitionCount: 1 }],
        series: [{ date: '2026-12-08', amount: '99999999999999999999.25', recognitionCount: 1 }],
      },
    });
  };

  h.render({ accountId: 'acc-1', loadDashboard });
  let tree = await h.settle(6);
  let txt = collectText(tree);
  assert.match(txt, /Chưa có cơ sở so sánh/);
  assert.match(txt, /Chưa có doanh nghiệp đã kích hoạt \(0\)/);
  assert.match(txt, /Chưa có sự kiện ghi nhận doanh thu trong kỳ chọn/);
  assert.match(txt, /Cấp gói ban đầu/);
  assert.match(txt, /Thanh toán VNPay/);
  assert.match(txt, /Nguồn khác \(MANUAL_INVOICE\)/);

  // Case B: Rapid filter switch discards slow response + large decimal displays exact string & safe-precision notice
  const preset7d = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('7 ngày qua'))[0];
  preset7d.props.onClick();
  tree = await h.settle(2);
  const presetMonth = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tháng này'))[0];
  presetMonth.props.onClick();
  tree = await h.settle(4);

  // Resolve stale request #2 AFTER request #3 already landed
  if (resolveSlow) {
    resolveSlow(makeDashboard({ revenue: { ...makeDashboard().revenue, recognizedAmount: '777' } }));
  }
  tree = await h.settle(4);
  txt = collectText(tree);
  assert.match(txt, /99\.999\.999\.999\.999\.999\.999,25 VND/);
  assert.match(txt, /vượt phạm vi hiển thị số học an toàn/);
  assert.equal(txt.includes('777 VND'), false);

  // Case C: Account switch clears previous Platform Admin data before new load
  let resolveAcc2 = null;
  h.render({
    accountId: 'acc-2',
    loadDashboard: () => new Promise((r) => { resolveAcc2 = r; }),
  });
  tree = await h.settle(2);
  txt = collectText(tree);
  assert.equal(txt.includes('99.999.999.999.999.999.999,25'), false);
  if (resolveAcc2) resolveAcc2(makeDashboard());
});
