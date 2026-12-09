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

function renderHtml(tree) {
  return renderToStaticMarkup(tree)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

const VALID_SYNTHETIC_TOKEN = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v';
assert.equal(VALID_SYNTHETIC_TOKEN.length, 43);

test('1. /api/auth/setup bridge & client: public POST forwards {token,password,confirmation}, handles 204 without JSON parse, validates token/UTF-8 bytes, and maps 400/503', async () => {
  const {
    CSRF_HEADER_NAME,
    CSRF_HEADER_VALUE,
    handleAuthBridgeRequest,
    completeAccountSetup,
    extractSetupTokenFromHash,
    validateAccountSetupInput,
  } = loadLcs('src/services/auth.ts');

  // Hash extraction & validation
  assert.equal(
    extractSetupTokenFromHash(`#token=${VALID_SYNTHETIC_TOKEN}`),
    VALID_SYNTHETIC_TOKEN,
  );
  assert.equal(extractSetupTokenFromHash('#token=too-short'), null);
  assert.equal(extractSetupTokenFromHash(''), null);

  // UTF-8 byte limit (72 bytes)
  const over72Bytes = 'é'.repeat(37); // 74 UTF-8 bytes, 37 chars
  assert.equal(
    validateAccountSetupInput({
      token: VALID_SYNTHETIC_TOKEN,
      password: over72Bytes,
      confirmation: over72Bytes,
    }).ok,
    false,
  );

  // Whitespace-only password rejected to match @NotBlank
  const blankPw = '            ';
  const blankCheck = validateAccountSetupInput({
    token: VALID_SYNTHETIC_TOKEN,
    password: blankPw,
    confirmation: blankPw,
  });
  assert.equal(blankCheck.ok, false);
  assert.equal(blankCheck.code, 'PASSWORD_REQUIRED');

  const blankBridgeRes = await handleAuthBridgeRequest({
    method: 'POST',
    action: 'setup',
    requestUrl: 'http://localhost:3000/api/auth/setup',
    headers: new Headers({
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    }),
    readBodyText: async () =>
      JSON.stringify({
        token: VALID_SYNTHETIC_TOKEN,
        password: blankPw,
        confirmation: blankPw,
      }),
  });
  assert.equal(blankBridgeRes.status, 400);
  assert.equal(blankBridgeRes.body.detail, 'INVALID_SETUP_PASSWORD');

  // Public POST without auth cookie -> 204 No Content
  const headers = new Headers({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
  });

  let forwarded = null;
  const rawPassword = '  StrongPass!2345  ';
  const res204 = await handleAuthBridgeRequest({
    method: 'POST',
    action: 'setup',
    requestUrl: 'http://localhost:3000/api/auth/setup',
    headers,
    readBodyText: async () =>
      JSON.stringify({
        token: VALID_SYNTHETIC_TOKEN,
        password: rawPassword,
        confirmation: rawPassword,
      }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(new URL(String(url)).pathname, '/api/v1/auth/setup');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers.Authorization, undefined);
      forwarded = JSON.parse(init.body);
      return new Response(null, { status: 204 });
    },
  });
  assert.equal(res204.status, 204);
  assert.deepEqual(forwarded, {
    token: VALID_SYNTHETIC_TOKEN,
    password: rawPassword,
    confirmation: rawPassword,
  });

  // Unknown property rejected before upstream
  const extraRes = await handleAuthBridgeRequest({
    method: 'POST',
    action: 'setup',
    requestUrl: 'http://localhost:3000/api/auth/setup',
    headers,
    readBodyText: async () =>
      JSON.stringify({
        token: VALID_SYNTHETIC_TOKEN,
        password: rawPassword,
        confirmation: rawPassword,
        workspaceKey: 'hack',
      }),
  });
  assert.equal(extraRes.status, 400);

  // Client completeAccountSetup handles 204 without calling response.json()
  await completeAccountSetup(
    {
      token: VALID_SYNTHETIC_TOKEN,
      password: rawPassword,
      confirmation: rawPassword,
    },
    {
      fetchImpl: async () => ({
        status: 204,
        json: async () => {
          throw new Error('Must not parse JSON on 204');
        },
      }),
    },
  );
});

test('Setup accepts BE 200 through bridge and client, sanitizes navigation, and rejects redirect payloads', async () => {
  const svc = loadLcs('src/services/auth.ts');
  const payload = { token: VALID_SYNTHETIC_TOKEN, password: 'Synthetic!12345', confirmation: 'Synthetic!12345' };
  const headers = new Headers({ host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json', [svc.CSRF_HEADER_NAME]: svc.CSRF_HEADER_VALUE });
  const expected = { workspaceKey: 'miumartdemo', loginPath: '/login' };
  let calls = 0;
  const result = await svc.completeAccountSetup(payload, {
    fetchImpl: async (_url, init) => {
      const bridged = await svc.handleAuthBridgeRequest({
        action: 'setup', method: 'POST', requestUrl: 'http://localhost:3000/api/auth/setup', headers,
        readBodyText: async () => init.body,
        env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
        fetchImpl: async () => { calls++; return Response.json({ ...expected, token: 'must-not-leak' }); },
      });
      assert.equal(bridged.status, 200);
      assert.deepEqual(bridged.body, expected);
      return Response.json(bridged.body, { status: bridged.status });
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, expected);
  assert.deepEqual(await svc.completeAccountSetup(payload, { fetchImpl: async () => Response.json({ workspaceKey: null, loginPath: '/platform/login' }) }), { workspaceKey: null, loginPath: '/platform/login' });
  await assert.rejects(svc.completeAccountSetup(payload, { fetchImpl: async () => Response.json({ workspaceKey: 'miumartdemo', loginPath: 'https://outside.invalid/login' }) }), /Invalid account setup response/);
});

test('Setup 200 shows success and links to the server-selected enterprise without the setup token', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  const { SetupPasswordPageContent } = loadLcs('src/components/auth/SetupPasswordPage.tsx', {
    react: harness.mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage() {}, t: translations.vi }) },
  });
  const previousWindow = global.window;
  global.window = { location: { origin: 'http://localhost:3000' } };
  try {
    const render = () => harness.render(() => harness.mockReact.createElement(SetupPasswordPageContent, {
      initialToken: VALID_SYNTHETIC_TOKEN, enterpriseDomain: 'localhost',
      submitSetup: async () => ({ workspaceKey: 'miumartdemo', loginPath: '/login' }),
    }));
    let tree = render();
    for (const name of ['password', 'confirmation']) {
      findNodes(tree, n => n.type === 'input' && n.props.name === name)[0].props.onChange({ target: { value: 'Synthetic!12345' } });
    }
    tree = render();
    await findNodes(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    await Promise.resolve();
    tree = render();
    assert.match(renderHtml(tree), /Đã thiết lập mật khẩu/);
    assert.equal(findNodes(tree, n => n.type === 'a')[0].props.href, 'http://miumartdemo.localhost:3000/login');
    assert.equal(renderHtml(tree).includes(VALID_SYNTHETIC_TOKEN), false);
    assert.equal(findNodes(tree, n => n.type === 'form').length, 0);
  } finally { harness.unmount(); global.window = previousWindow; }
});

test('2. SetupPasswordPage UI: opening link never auto-submits, missing token shows guidance, mismatch blocks submit, double-submit sends 1 POST, 204 shows success, 400/503 show safe messages', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  const { AuthServiceError } = loadLcs('src/services/auth.ts');
  const { SetupPasswordPageContent } = loadLcs(
    'src/components/auth/SetupPasswordPage.tsx',
    {
      react: harness.mockReact,
      '@/context/LanguageContext': {
        useLanguage: () => ({
          language: 'vi',
          toggleLanguage: () => {},
          t: translations.vi,
        }),
      },
    },
  );

  // 2a) Missing token -> guidance shown, 0 API calls
  let calls = [];
  const renderMissing = () =>
    harness.render(() =>
      harness.mockReact.createElement(SetupPasswordPageContent, {
        initialToken: null,
        submitSetup: async (p) => {
          calls.push(p);
        },
      }),
    );
  let tree = renderMissing();
  assert.equal(
    renderHtml(tree).includes('Liên kết thiết lập không hợp lệ hoặc bị thiếu'),
    true,
  );
  assert.equal(calls.length, 0);
  harness.unmount();

  // 2b) Valid token -> renders form, does NOT auto-submit
  let nextImpl = async () => {};
  const renderValid = () =>
    harness.render(() =>
      harness.mockReact.createElement(SetupPasswordPageContent, {
        initialToken: VALID_SYNTHETIC_TOKEN,
        submitSetup: (p) => {
          calls.push(p);
          return nextImpl(p);
        },
      }),
    );
  tree = renderValid();
  assert.equal(calls.length, 0);
  assert.equal(renderHtml(tree).includes('Thiết lập mật khẩu'), true);

  const getInput = (name) =>
    findNodes(tree, (n) => n.type === 'input' && n.props.name === name)[0];

  // Mismatch -> validation error, 0 API calls
  getInput('password').props.onChange({ target: { value: 'ValidPassword123!' } });
  getInput('confirmation').props.onChange({ target: { value: 'DifferentPass123!' } });
  tree = renderValid();
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({
    preventDefault() {},
  });
  tree = renderValid();
  assert.equal(calls.length, 0);
  assert.equal(renderHtml(tree).includes('Mật khẩu xác nhận không khớp'), true);

  // 400 from BE -> generic invalid/expired message
  getInput('confirmation').props.onChange({ target: { value: 'ValidPassword123!' } });
  tree = renderValid();
  nextImpl = async () => {
    throw new AuthServiceError('VALIDATION_ERROR', 400, 'Invalid or expired setup request');
  };
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({
    preventDefault() {},
  });
  tree = renderValid();
  assert.equal(calls.length, 1);
  assert.equal(
    renderHtml(tree).includes('Liên kết thiết lập không hợp lệ, đã hết hạn'),
    true,
  );

  // 503 -> network unavailable message
  nextImpl = async () => {
    throw new AuthServiceError('BACKEND_UNAVAILABLE', 503);
  };
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({
    preventDefault() {},
  });
  tree = renderValid();
  assert.equal(calls.length, 2);
  assert.equal(
    renderHtml(tree).includes('Mất kết nối hoặc máy chủ xác thực chưa phản hồi'),
    true,
  );

  // Double-submit -> only 1 POST; 204 -> "Đã thiết lập mật khẩu"
  let resolveSetup;
  nextImpl = () =>
    new Promise((resolve) => {
      resolveSetup = resolve;
    });
  const form = findNodes(tree, (n) => n.type === 'form')[0];
  const p1 = form.props.onSubmit({ preventDefault() {} });
  const p2 = form.props.onSubmit({ preventDefault() {} });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], {
    token: VALID_SYNTHETIC_TOKEN,
    password: 'ValidPassword123!',
    confirmation: 'ValidPassword123!',
  });

  resolveSetup();
  await Promise.all([p1, p2]);
  tree = renderValid();
  assert.equal(renderHtml(tree).includes('Đã thiết lập mật khẩu'), true);

  harness.unmount();
});
