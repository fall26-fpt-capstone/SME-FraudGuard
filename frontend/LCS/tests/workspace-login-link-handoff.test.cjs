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
    render(renderRootFn, { strictDoubleEffect = false } = {}) {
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
        if (strictDoubleEffect) {
          if (typeof eff.inst.cleanups[eff.i] === 'function') {
            eff.inst.cleanups[eff.i]();
          }
          eff.inst.cleanups[eff.i] = eff.fn();
        }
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

async function settle(renderFn) {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
    renderFn();
  }
  return renderFn();
}

test('1. buildEnterpriseLoginUrl & resolveConfiguredEnterpriseDomain: preserves scheme/port, supports two keys, rejects missing/invalid domain', () => {
  const {
    buildEnterpriseLoginUrl,
    resolveConfiguredEnterpriseDomain,
  } = loadLcs('src/utils/enterprise-login-url.ts');

  assert.equal(
    buildEnterpriseLoginUrl({
      workspaceKey: 'aiclabs',
      enterpriseDomain: 'localhost',
      currentOrigin: 'http://localhost:3000',
    }),
    'http://aiclabs.localhost:3000/login',
  );
  assert.equal(
    buildEnterpriseLoginUrl({
      workspaceKey: 'binhminh',
      enterpriseDomain: 'localhost',
      currentOrigin: 'http://localhost:3000',
    }),
    'http://binhminh.localhost:3000/login',
  );
  assert.equal(
    buildEnterpriseLoginUrl({
      workspaceKey: 'acme',
      enterpriseDomain: 'fraudguard.top',
      currentOrigin: 'https://platform.fraudguard.top',
    }),
    'https://acme.fraudguard.top/login',
  );

  // Missing/invalid enterpriseDomain returns null
  assert.equal(
    buildEnterpriseLoginUrl({
      workspaceKey: 'aiclabs',
      enterpriseDomain: null,
      currentOrigin: 'http://localhost:3000',
    }),
    null,
  );
  assert.equal(
    buildEnterpriseLoginUrl({
      workspaceKey: 'aiclabs',
      enterpriseDomain: 'https://bad.com',
      currentOrigin: 'http://localhost:3000',
    }),
    null,
  );
  assert.equal(
    resolveConfiguredEnterpriseDomain({ NODE_ENV: 'production' }),
    null,
  );
  assert.equal(
    resolveConfiguredEnterpriseDomain({
      NODE_ENV: 'production',
      FRAUDGUARD_ENTERPRISE_DOMAIN: 'fraudguard.top',
    }),
    'fraudguard.top',
  );
  assert.equal(
    resolveConfiguredEnterpriseDomain({ NODE_ENV: 'development' }),
    'localhost',
  );
});

test('2. PlatformWorkspaceListView: shows and copies distinct workspace login URLs in create banner and detail modal, and blocks copy when domain config is missing', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  const { PlatformWorkspaceListView } = loadLcs(
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
    {
      react: harness.mockReact,
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', t: translations.vi }),
      },
      '@/hooks/useDialogFocus': {
        useDialogFocus: () => ({ current: null }),
      },
    },
  );

  const copiedValues = [];
  const origClipboard = globalThis.navigator?.clipboard;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      clipboard: {
        writeText: async (txt) => {
          copiedValues.push(txt);
        },
      },
    },
  });

  try {
    const wsA = {
      id: '11111111-1111-4111-8111-111111111111',
      workspaceKey: 'aiclabs',
      enterpriseName: 'AIC Labs',
      contactName: 'An',
      contactEmail: 'contact@aiclabs.vn',
      contactPhone: '+84 901 234 567',
      version: 0,
      createdAt: '2026-12-06T08:00:00Z',
      updatedAt: '2026-12-06T08:00:00Z',
    };
    const wsB = {
      id: '22222222-2222-4222-8222-222222222222',
      workspaceKey: 'binhminh',
      enterpriseName: 'Binh Minh Corp',
      contactName: 'Binh',
      contactEmail: 'contact@binhminh.vn',
      contactPhone: '+84 902 222 333',
      version: 0,
      createdAt: '2026-12-06T08:05:00Z',
      updatedAt: '2026-12-06T08:05:00Z',
    };

    const renderWithDomain = (enterpriseDomain) =>
      harness.render(() =>
        harness.mockReact.createElement(PlatformWorkspaceListView, {
          viewerRole: 'PLATFORM_ADMIN',
          enterpriseDomain,
          currentOrigin: 'http://localhost:3000',
          loadPage: async () => ({
            items: [wsA, wsB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === wsA.id ? wsA : wsB),
          loadPersonnel: async () => [],
        }),
      );

    let tree = await settle(() => renderWithDomain('localhost'));

    // Open wsA detail -> shows http://aiclabs.localhost:3000/login and copies it
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
    )[0].props.onClick();
    tree = await settle(() => renderWithDomain('localhost'));
    let html = renderHtml(tree);
    assert.equal(html.includes('Trang đăng nhập của doanh nghiệp'), true);
    assert.equal(html.includes('http://aiclabs.localhost:3000/login'), true);

    await findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Sao chép liên kết'),
    )[0].props.onClick();
    assert.deepEqual(copiedValues, ['http://aiclabs.localhost:3000/login']);

    // Close and open wsB detail -> shows http://binhminh.localhost:3000/login and copies it
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Đóng',
    )[0].props.onClick();
    tree = renderWithDomain('localhost');
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
    )[1].props.onClick();
    tree = await settle(() => renderWithDomain('localhost'));
    html = renderHtml(tree);
    assert.equal(html.includes('http://binhminh.localhost:3000/login'), true);
    await findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Sao chép liên kết'),
    )[0].props.onClick();
    assert.deepEqual(copiedValues, [
      'http://aiclabs.localhost:3000/login',
      'http://binhminh.localhost:3000/login',
    ]);

    // Missing domain config -> shows clear unavailable state and NO copy button
    tree = renderWithDomain(null);
    html = renderHtml(tree);
    assert.equal(
      html.includes('Chưa cấu hình tên miền doanh nghiệp hợp lệ'),
      true,
    );
    assert.equal(
      findNodes(
        tree,
        (n) => n.type === 'button' && flattenText(n).includes('Sao chép liên kết'),
      ).length,
      0,
    );

    harness.unmount();
  } finally {
    if (origClipboard !== undefined) {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { clipboard: origClipboard },
      });
    }
  }
});

test('3. SetupPasswordPage: strips #token fragment via history.replaceState, survives React Strict Mode double-effect, preserves path/query, and submits exact token without auto-POST', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  const VALID_TOKEN = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v';

  const replaceCalls = [];
  const mockLocation = {
    pathname: '/setup-password',
    search: '?source=email',
    hash: `#token=${VALID_TOKEN}`,
  };
  const origWindow = globalThis.window;
  globalThis.window = {
    location: mockLocation,
    history: {
      replaceState: (_state, _title, url) => {
        replaceCalls.push(url);
        mockLocation.hash = '';
      },
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  try {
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

    const submitCalls = [];
    const renderPage = () =>
      harness.render(
        () =>
          harness.mockReact.createElement(SetupPasswordPageContent, {
            submitSetup: async (payload) => {
              submitCalls.push(payload);
            },
          }),
        { strictDoubleEffect: true },
      );

    let tree = renderPage();
    // replaceState stripped #token while keeping pathname and query
    assert.deepEqual(replaceCalls, ['/setup-password?source=email']);
    assert.equal(mockLocation.hash, '');
    // Opening link never sends POST
    assert.equal(submitCalls.length, 0);

    // After Strict Mode double-effect, form is still rendered and submits the preserved token
    tree = renderPage();
    assert.equal(renderHtml(tree).includes('Thiết lập mật khẩu'), true);
    const getInput = (name) =>
      findNodes(tree, (n) => n.type === 'input' && n.props.name === name)[0];
    getInput('password').props.onChange({ target: { value: 'ValidPassword123!' } });
    getInput('confirmation').props.onChange({
      target: { value: 'ValidPassword123!' },
    });
    tree = renderPage();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({
      preventDefault() {},
    });
    assert.equal(submitCalls.length, 1);
    assert.equal(submitCalls[0].token, VALID_TOKEN);

    tree = renderPage();
    const html = renderHtml(tree);
    assert.equal(html.includes('Đã thiết lập mật khẩu'), true);
    assert.equal(html.includes('do quản trị viên cung cấp'), true);

    harness.unmount();
  } finally {
    globalThis.window = origWindow;
  }
});
