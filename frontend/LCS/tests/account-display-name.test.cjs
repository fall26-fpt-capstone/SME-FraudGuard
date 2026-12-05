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

function makeFakeJwt(expSeconds = Math.floor(Date.now() / 1000) + 1800) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString('base64url');
  return `${header}.${payload}.sig`;
}

test('1. Auth profile bridge: PUT /api/auth/profile forwards displayName only, enforces strict per-action HTTP methods, CSRF, auth cookie, validation, and parses SessionResponse', async () => {
  const {
    AUTH_COOKIE_NAME,
    CSRF_HEADER_NAME,
    CSRF_HEADER_VALUE,
    handleAuthBridgeRequest,
    updateAccountDisplayName,
  } = loadLcs('src/services/auth.ts');
  const { sessionToShellUserProfile } = loadLcs('src/utils/auth.ts');

  const accountId = '11111111-1111-4111-8111-111111111111';
  const token = makeFakeJwt();
  const baseHeaders = () =>
    new Headers({
      cookie: `${AUTH_COOKIE_NAME}=${token}`,
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    });

  // Strict per-action HTTP method enforcement
  for (const [method, action] of [
    ['POST', 'profile'],
    ['GET', 'profile'],
    ['PUT', 'login'],
    ['PUT', 'logout'],
    ['PUT', 'password'],
    ['PUT', 'initial-password'],
    ['PUT', 'session'],
  ]) {
    const res = await handleAuthBridgeRequest({
      method,
      action,
      requestUrl: `http://localhost:3000/api/auth/${action}`,
      headers: baseHeaders(),
      readBodyText: async () => JSON.stringify({ displayName: 'Nguyễn An' }),
      env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
      fetchImpl: async () => {
        throw new Error(`Must not call upstream for ${method} /api/auth/${action}`);
      },
    });
    assert.equal(res.status, 405, `${method} /api/auth/${action} must return 405`);
  }

  // Missing session -> 401 UNAUTHENTICATED
  const noSessionRes = await handleAuthBridgeRequest({
    method: 'PUT',
    action: 'profile',
    requestUrl: 'http://localhost:3000/api/auth/profile',
    headers: new Headers({
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    }),
    readBodyText: async () => JSON.stringify({ displayName: 'Nguyễn An' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Must not call upstream without session');
    },
  });
  assert.equal(noSessionRes.status, 401);
  assert.equal(noSessionRes.body.errorCode, 'UNAUTHENTICATED');

  // Missing CSRF header -> 403 CSRF_REJECTED
  const noCsrfRes = await handleAuthBridgeRequest({
    method: 'PUT',
    action: 'profile',
    requestUrl: 'http://localhost:3000/api/auth/profile',
    headers: new Headers({
      cookie: `${AUTH_COOKIE_NAME}=${token}`,
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify({ displayName: 'Nguyễn An' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Must not call upstream without CSRF');
    },
  });
  assert.equal(noCsrfRes.status, 403);
  assert.equal(noCsrfRes.body.errorCode, 'CSRF_REJECTED');

  // Validation & unknown keys (accountId, workspaceId, blank, >120 chars) -> 400 with 0 upstream calls
  for (const invalidBody of [
    { displayName: '   ' },
    { displayName: 'a'.repeat(121) },
    { displayName: 'Nguyễn An', accountId },
    { displayName: 'Nguyễn An', workspaceId: accountId },
  ]) {
    const res = await handleAuthBridgeRequest({
      method: 'PUT',
      action: 'profile',
      requestUrl: 'http://localhost:3000/api/auth/profile',
      headers: baseHeaders(),
      readBodyText: async () => JSON.stringify(invalidBody),
      env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
      fetchImpl: async () => {
        throw new Error('Must not call upstream for invalid body');
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.errorCode, 'VALIDATION_ERROR');
  }

  // Valid PUT /api/auth/profile -> forwards trimmed displayName only -> parses SessionResponse
  let capturedUrl = '';
  let capturedInit = null;
  const okRes = await handleAuthBridgeRequest({
    method: 'PUT',
    action: 'profile',
    requestUrl: 'http://localhost:3000/api/auth/profile',
    headers: baseHeaders(),
    readBodyText: async () => JSON.stringify({ displayName: '  Nguyễn An  ' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          accountId,
          loginName: 'platform-admin',
          role: 'PLATFORM_ADMIN',
          workspaceId: null,
          workspaceKey: null,
          mustChangePassword: false,
          displayName: 'Nguyễn An',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(capturedUrl, 'http://127.0.0.1:8080/api/v1/auth/profile');
  assert.equal(capturedInit.method, 'PUT');
  assert.equal(capturedInit.headers.Authorization, `Bearer ${token}`);
  assert.equal(capturedInit.body, '{"displayName":"Nguyễn An"}');
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.account.displayName, 'Nguyễn An');

  // Upstream 401 -> SESSION_EXPIRED + clears cookie
  const expiredRes = await handleAuthBridgeRequest({
    method: 'PUT',
    action: 'profile',
    requestUrl: 'http://localhost:3000/api/auth/profile',
    headers: baseHeaders(),
    readBodyText: async () => JSON.stringify({ displayName: 'Nguyễn An' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response('', { status: 401 }),
  });
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.body.errorCode, 'SESSION_EXPIRED');
  assert.equal(Boolean(expiredRes.setCookie && expiredRes.setCookie.includes('Max-Age=0')), true);

  // Client helper updateAccountDisplayName sends PUT /api/auth/profile with CSRF header
  const updatedSession = await updateAccountDisplayName(
    { displayName: 'QA Tên Mới' },
    {
      fetchImpl: async (url, init) => {
        assert.equal(url, '/api/auth/profile');
        assert.equal(init.method, 'PUT');
        assert.equal(init.headers[CSRF_HEADER_NAME], CSRF_HEADER_VALUE);
        assert.equal(init.body, '{"displayName":"QA Tên Mới"}');
        return new Response(
          JSON.stringify({
            account: {
              accountId,
              loginName: 'platform-admin',
              role: 'PLATFORM_ADMIN',
              workspaceId: null,
              workspaceKey: null,
              mustChangePassword: false,
              displayName: 'QA Tên Mới',
            },
            expiresAt: new Date(Date.now() + 600000).toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    },
  );
  assert.equal(updatedSession.account.displayName, 'QA Tên Mới');

  // Fallback to loginName when displayName is absent
  const profileWithDisplay = sessionToShellUserProfile(updatedSession);
  assert.equal(profileWithDisplay.name, 'QA Tên Mới');
  const profileWithoutDisplay = sessionToShellUserProfile({
    ...updatedSession,
    account: { ...updatedSession.account, displayName: undefined },
  });
  assert.equal(profileWithoutDisplay.name, 'platform-admin');
});

test('2. DisplayNameForm UI: pre-fills existing displayName, leaves input empty when account has no displayName, validates blank/>120/unchanged, blocks double-click, keeps draft on error, and cancels cleanly', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const { AuthServiceError } = loadLcs('src/services/auth.ts');

  // 2A. Account without displayName -> input starts empty (NOT fallback loginName)
  const hNoName = makeStatefulHarness();
  try {
    const { DisplayNameForm } = loadLcs('src/components/auth/AuthenticatedWorkspace.tsx', {
      react: hNoName.mockReact,
      'next/navigation': { useRouter: () => ({ replace() {}, push() {} }) },
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        LanguageProvider: ({ children }) => children,
      },
      '@/context/ToastProvider': {
        useToast: () => ({ toast() {} }),
        ToastProvider: ({ children }) => children,
      },
      '@/services/auth': { AuthServiceError },
      '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    });

    const tree = hNoName.render(() =>
      DisplayNameForm({
        currentDisplayName: null,
        loginName: 'sme.admin.qa',
        isSubmitting: false,
        onSubmit: async () => true,
        onCancel: () => {},
      }),
    );
    const input = findNodes(tree, (n) => n.type === 'input' && n.props.name === 'displayName')[0];
    assert.equal(input.props.value, '', 'Input must be empty when displayName is null');
    assert.equal(renderHtml(tree).includes('sme.admin.qa'), true);
  } finally {
    hNoName.unmount();
  }

  // 2B. Account with existing displayName -> validation, unchanged, cancel, double-click, and error keeping draft
  const submitCalls = [];
  let cancelCount = 0;
  let nextMode = 'fail';
  let resolveHang;

  const h = makeStatefulHarness();
  try {
    const { DisplayNameForm } = loadLcs('src/components/auth/AuthenticatedWorkspace.tsx', {
      react: h.mockReact,
      'next/navigation': { useRouter: () => ({ replace() {}, push() {} }) },
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        LanguageProvider: ({ children }) => children,
      },
      '@/context/ToastProvider': {
        useToast: () => ({ toast() {} }),
        ToastProvider: ({ children }) => children,
      },
      '@/services/auth': { AuthServiceError },
      '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    });

    const renderForm = () =>
      h.render(() =>
        DisplayNameForm({
          currentDisplayName: 'Nguyễn An',
          loginName: 'platform-admin',
          isSubmitting: false,
          onSubmit: (name) => {
            submitCalls.push(name);
            if (nextMode === 'fail') {
              return Promise.reject(new AuthServiceError('BACKEND_UNAVAILABLE', 503));
            }
            return new Promise((resolve) => {
              resolveHang = resolve;
            });
          },
          onCancel: () => {
            cancelCount += 1;
          },
        }),
      );

    let tree = renderForm();
    const getInput = (t) => findNodes(t, (n) => n.type === 'input' && n.props.name === 'displayName')[0];
    assert.equal(getInput(tree).props.value, 'Nguyễn An');

    // Unchanged value (with outer spaces) -> 0 requests
    getInput(tree).props.onChange({ target: { value: '  Nguyễn An  ' } });
    tree = renderForm();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderForm();
    assert.equal(submitCalls.length, 0);
    assert.equal(renderHtml(tree).includes('Tên hiển thị chưa thay đổi.'), true);

    // Blank value -> 0 requests
    getInput(tree).props.onChange({ target: { value: '   ' } });
    tree = renderForm();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderForm();
    assert.equal(submitCalls.length, 0);
    assert.equal(renderHtml(tree).includes('Vui lòng nhập tên hiển thị.'), true);

    // > 120 chars -> 0 requests
    getInput(tree).props.onChange({ target: { value: 'a'.repeat(121) } });
    tree = renderForm();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderForm();
    assert.equal(submitCalls.length, 0);
    assert.equal(renderHtml(tree).includes('không được vượt quá 120 ký tự'), true);

    // Cancel -> invokes onCancel, 0 requests
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Hủy')[0].props.onClick();
    assert.equal(cancelCount, 1);
    assert.equal(submitCalls.length, 0);

    // Valid new name -> save fails -> keeps user draft and shows error banner
    getInput(tree).props.onChange({ target: { value: 'Nguyễn Văn QA' } });
    tree = renderForm();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderForm();
    assert.equal(submitCalls.length, 1);
    assert.equal(submitCalls[0], 'Nguyễn Văn QA');
    assert.equal(getInput(tree).props.value, 'Nguyễn Văn QA');
    assert.equal(renderHtml(tree).includes('Không thể kết nối tới dịch vụ xác thực'), true);

    // Double-click submit while in-flight -> sends only 1 request
    nextMode = 'hang';
    const form = findNodes(tree, (n) => n.type === 'form')[0];
    const p1 = form.props.onSubmit({ preventDefault() {} });
    const p2 = form.props.onSubmit({ preventDefault() {} });
    assert.equal(submitCalls.length, 2, 'Rapid double-submit must be blocked');
    resolveHang(true);
    await Promise.all([p1, p2]);
  } finally {
    h.unmount();
  }
});
