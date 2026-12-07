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

const VALID_TOKEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij0123456'; // 43 URL-safe chars

test('forgot-password & reset-password bridges enforce portal, host workspaceKey, anti-spoofing, UTF-8/whitespace, and 202/204', async () => {
  const auth = loadLcs('src/services/auth.ts');

  const enterpriseHeaders = new Headers({
    host: 'acme.localhost:3000',
    origin: 'http://acme.localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });
  const apexHeaders = new Headers({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const sentBodies = [];
  const fetchMock = async (url, init = {}) => {
    const u = String(url);
    sentBodies.push({ url: u, body: JSON.parse(init.body) });
    if (u.endsWith('/api/v1/auth/forgot-password')) {
      return new Response(
        JSON.stringify({
          message:
            'If the account is eligible, a password-reset link will be sent to its registered contact email.',
        }),
        { status: 202, headers: { 'content-type': 'application/json' } },
      );
    }
    if (u.endsWith('/api/v1/auth/reset-password')) {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  // 1. Rejects spoofed workspaceKey from browser
  const spoofed = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'forgot-password',
    requestUrl: 'http://acme.localhost:3000/api/auth/forgot-password',
    headers: enterpriseHeaders,
    readBodyText: async () =>
      JSON.stringify({ loginName: 'sme.operator', portal: 'ENTERPRISE', workspaceKey: 'other' }),
    fetchImpl: fetchMock,
  });
  assert.equal(spoofed.status, 400);

  // 2. ENTERPRISE on apex domain (no subdomain) returns 400 ENTERPRISE_ADDRESS_REQUIRED
  const missingSubdomain = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'forgot-password',
    requestUrl: 'http://localhost:3000/api/auth/forgot-password',
    headers: apexHeaders,
    readBodyText: async () => JSON.stringify({ loginName: 'sme.operator', portal: 'ENTERPRISE' }),
    fetchImpl: fetchMock,
  });
  assert.equal(missingSubdomain.status, 400);
  assert.equal(missingSubdomain.body.detail, 'ENTERPRISE_ADDRESS_REQUIRED');

  // 3. ENTERPRISE on subdomain resolves workspaceKey="acme" -> 202
  const entOk = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'forgot-password',
    requestUrl: 'http://acme.localhost:3000/api/auth/forgot-password',
    headers: enterpriseHeaders,
    readBodyText: async () => JSON.stringify({ loginName: 'sme.operator', portal: 'ENTERPRISE' }),
    fetchImpl: fetchMock,
  });
  assert.equal(entOk.status, 202);
  assert.equal(sentBodies[0].body.workspaceKey, 'acme');

  // 4. PLATFORM sends workspaceKey: null -> 202
  const platOk = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'forgot-password',
    requestUrl: 'http://localhost:3000/api/auth/forgot-password',
    headers: apexHeaders,
    readBodyText: async () => JSON.stringify({ loginName: 'platform.admin', portal: 'PLATFORM' }),
    fetchImpl: fetchMock,
  });
  assert.equal(platOk.status, 202);
  assert.equal(sentBodies[1].body.workspaceKey, null);

  // 5. Connection error -> 503 (never 202)
  const netFail = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'forgot-password',
    requestUrl: 'http://localhost:3000/api/auth/forgot-password',
    headers: apexHeaders,
    readBodyText: async () => JSON.stringify({ loginName: 'platform.admin', portal: 'PLATFORM' }),
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(netFail.status, 503);

  // 6. reset-password rejects > 72 UTF-8 bytes & bad token, preserves valid whitespace -> 204
  const tooManyBytes = 'á'.repeat(37); // 74 UTF-8 bytes
  const badBytes = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'reset-password',
    requestUrl: 'http://localhost:3000/api/auth/reset-password',
    headers: apexHeaders,
    readBodyText: async () =>
      JSON.stringify({ token: VALID_TOKEN, password: tooManyBytes, confirmation: tooManyBytes }),
    fetchImpl: fetchMock,
  });
  assert.equal(badBytes.status, 400);

  const validWhitespacePw = '  MậtKhẩuAnToàn2026  ';
  const resetOk = await auth.handleAuthBridgeRequest({
    method: 'POST',
    action: 'reset-password',
    requestUrl: 'http://localhost:3000/api/auth/reset-password',
    headers: apexHeaders,
    readBodyText: async () =>
      JSON.stringify({ token: VALID_TOKEN, password: validWhitespacePw, confirmation: validWhitespacePw }),
    fetchImpl: fetchMock,
  });
  assert.equal(resetOk.status, 204);
  assert.equal(sentBodies[2].body.password, validWhitespacePw);
});

test('LoginPage shows Forgot Password per fixed portal, displays neutral 202 message, and distinguishes 503 connection error', async () => {
  const states = [];
  const refs = [];
  let stateCursor = 0;
  let refCursor = 0;

  const mockReact = {
    ...React,
    useState(init) {
      const idx = stateCursor++;
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
      return [states[idx], (n) => { states[idx] = typeof n === 'function' ? n(states[idx]) : n; }];
    },
    useRef(init) {
      const idx = refCursor++;
      if (!(idx in refs)) refs[idx] = { current: init };
      return refs[idx];
    },
    useEffect() {},
    useMemo(fn) {
      return fn();
    },
    useCallback(fn) {
      return fn;
    },
  };

  const authSvc = loadLcs('src/services/auth.ts');
  const { translations } = loadLcs('src/config/translations.ts');
  const { LoginPageContent } = loadLcs('src/components/auth/LoginPage.tsx', {
    react: mockReact,
    'next/navigation': { useRouter: () => ({ replace() {}, push() {} }) },
    '@/context/LanguageContext': {
      LanguageProvider: ({ children }) => children,
      useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
    },
    '@/context/ToastProvider': { ToastProvider: ({ children }) => children, useToast: () => ({ toast() {} }) },
    '@/services/auth': authSvc,
  });

  const submitted = [];
  let failNetwork = false;
  const props = {
    portal: 'ENTERPRISE',
    skipInitialSessionCheck: true,
    submitForgotPassword: async (payload) => {
      if (failNetwork) {
        throw new authSvc.AuthServiceError('BACKEND_UNAVAILABLE', 503, 'Connection refused');
      }
      submitted.push(payload);
      return { message: 'Neutral' };
    },
  };

  function render() {
    stateCursor = 0;
    refCursor = 0;
    return LoginPageContent(props);
  }

  let tree = render();
  const forgotBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Quên mật khẩu?'))[0];
  assert.ok(forgotBtn, 'Expected Forgot password button on LoginPage');
  forgotBtn.props.onClick();
  tree = render();

  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'recovery-identifier')[0].props.onChange({
    target: { value: 'missing.user' },
  });
  tree = render();

  // 202 neutral message
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  tree = render();
  assert.deepEqual(submitted, [{ loginName: 'missing.user', portal: 'ENTERPRISE' }]);
  assert.ok(collectText(tree).includes('Nếu tài khoản đủ điều kiện, liên kết đặt lại mật khẩu sẽ được gửi đến email đã đăng ký.'));

  // 503 connection error is clearly distinguished
  failNetwork = true;
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  tree = render();
  assert.ok(collectText(tree).includes('Yêu cầu chưa được tiếp nhận'));

  // Back to login
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Quay lại đăng nhập'))[0].props.onClick();
  tree = render();
  assert.ok(findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'login-identifier').length === 1);
});

test('ResetPasswordPage strips #token fragment, survives Strict Mode double-effect, preserves whitespace password, and shows revocation guidance on 204', async () => {
  const states = [];
  const refs = [];
  const effects = [];
  let stateCursor = 0;
  let refCursor = 0;
  let effectCursor = 0;

  const mockReact = {
    ...React,
    useState(init) {
      const idx = stateCursor++;
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
      return [states[idx], (n) => { states[idx] = typeof n === 'function' ? n(states[idx]) : n; }];
    },
    useRef(init) {
      const idx = refCursor++;
      if (!(idx in refs)) refs[idx] = { current: init };
      return refs[idx];
    },
    useEffect(fn, deps) {
      const idx = effectCursor++;
      const prev = effects[idx];
      const changed = !prev || !deps || !prev.deps || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        const cleanup = fn();
        effects[idx] = { deps, cleanup };
      }
    },
  };

  const replacedHistory = [];
  const prevWindow = global.window;
  global.window = {
    location: { hash: `#token=${VALID_TOKEN}`, pathname: '/reset-password', search: '' },
    history: {
      replaceState(_s, _t, url) {
        replacedHistory.push(url);
        global.window.location.hash = '';
      },
    },
    addEventListener() {},
    removeEventListener() {},
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false }),
  };

  try {
    const authSvc = loadLcs('src/services/auth.ts');
    const { translations } = loadLcs('src/config/translations.ts');
    const { ResetPasswordPageContent } = loadLcs('src/components/auth/ResetPasswordPage.tsx', {
      react: mockReact,
      '@/context/LanguageContext': {
        LanguageProvider: ({ children }) => children,
        useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
      },
      '@/services/auth': authSvc,
    });

    const submitted = [];
    const props = {
      submitReset: async (payload) => {
        submitted.push(payload);
      },
    };

    function render() {
      stateCursor = 0;
      refCursor = 0;
      effectCursor = 0;
      return ResetPasswordPageContent(props);
    }

    let tree = render();
    assert.deepEqual(replacedHistory, ['/reset-password']);

    // Simulate React Strict Mode re-running effect after hash was already stripped
    effects.forEach((e) => { if (e && typeof e.cleanup === 'function') e.cleanup(); });
    effects.length = 0;
    tree = render();
    assert.equal(findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'reset-new-password').length, 1);

    const pw = '  MatKhauMoi2026!  ';
    findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'reset-new-password')[0].props.onChange({
      target: { value: pw },
    });
    findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'reset-confirm-password')[0].props.onChange({
      target: { value: pw },
    });
    tree = render();

    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = render();
    assert.deepEqual(submitted, [{ token: VALID_TOKEN, password: pw, confirmation: pw }]);
    assert.ok(collectText(tree).includes('Đặt lại mật khẩu thành công'));
    assert.ok(collectText(tree).includes('các phiên đăng nhập cũ của tài khoản đã bị thu hồi'));
  } finally {
    global.window = prevWindow;
  }
});
