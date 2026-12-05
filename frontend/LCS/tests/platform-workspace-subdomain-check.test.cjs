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

async function settle(renderFn) {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
    renderFn();
  }
  return renderFn();
}

test('1. Subdomain bridges: encode Vietnamese & "&", enforce GET/auth/403/401/400/503, and validate SubdomainResponse DTO', async () => {
  const { AUTH_COOKIE_NAME } = loadLcs('src/services/auth.ts');
  const {
    handleWorkspaceSubdomainSuggestionBridgeRequest,
    handleWorkspaceSubdomainAvailabilityBridgeRequest,
    fetchWorkspaceSubdomainSuggestion,
    fetchWorkspaceSubdomainAvailability,
  } = loadLcs('src/services/workspaces.ts');

  const authHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=test-jwt`,
    host: 'localhost:3000',
  });

  // Suggestion encodes Vietnamese diacritics + "&" accurately
  const nameWithAmp = 'CÔNG TY TNHH ĐỨC & ĐẠT';
  let capturedUrl = '';
  const suggestRes = await handleWorkspaceSubdomainSuggestionBridgeRequest({
    method: 'GET',
    requestUrl: `http://localhost:3000/api/workspaces/subdomains/suggestion?${new URLSearchParams({ enterpriseName: nameWithAmp }).toString()}`,
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      assert.equal(init.method, 'GET');
      assert.equal(init.headers.Authorization, 'Bearer test-jwt');
      return new Response(
        JSON.stringify({
          workspaceKey: 'ducdat',
          hostname: 'ducdat.fraudguard.top',
          available: true,
          status: 'AVAILABLE',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(suggestRes.status, 200);
  assert.equal(
    new URL(capturedUrl).searchParams.get('enterpriseName'),
    nameWithAmp,
  );
  assert.equal(new URL(capturedUrl).pathname, '/api/v1/workspaces/subdomains/suggestion');
  assert.equal(suggestRes.body.workspaceKey, 'ducdat');
  assert.equal(suggestRes.body.hostname, 'ducdat.fraudguard.top');

  // Availability check returns RESERVED / INVALID_FORMAT (hostname: null)
  const availRes = await handleWorkspaceSubdomainAvailabilityBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/availability?workspaceKey=admin',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.equal(
        String(url),
        'http://127.0.0.1:8080/api/v1/workspaces/subdomains/availability?workspaceKey=admin',
      );
      return new Response(
        JSON.stringify({
          workspaceKey: 'admin',
          hostname: 'admin.fraudguard.top',
          available: false,
          status: 'RESERVED',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(availRes.status, 200);
  assert.equal(availRes.body.status, 'RESERVED');
  assert.equal(availRes.body.available, false);

  // Missing session -> 401
  const noSession = await handleWorkspaceSubdomainSuggestionBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/suggestion?enterpriseName=An+Phu',
    headers: new Headers({ host: 'localhost:3000' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Must not call upstream');
    },
  });
  assert.equal(noSession.status, 401);

  // Wrong role (403) & invalid input (400) & network error (503) & malformed DTO (502)
  const forbidden = await handleWorkspaceSubdomainAvailabilityBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/availability?workspaceKey=anphu',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response('', { status: 403 }),
  });
  assert.equal(forbidden.status, 403);

  const blankName = await handleWorkspaceSubdomainSuggestionBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/suggestion?enterpriseName=+++',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('Must not call upstream for blank enterpriseName');
    },
  });
  assert.equal(blankName.status, 400);

  const networkFail = await handleWorkspaceSubdomainAvailabilityBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/availability?workspaceKey=anphu',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(networkFail.status, 503);

  const badDto = await handleWorkspaceSubdomainAvailabilityBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces/subdomains/availability?workspaceKey=anphu',
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          workspaceKey: 'anphu',
          hostname: 'anphu.fraudguard.top',
          available: true,
          status: 'TAKEN',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.equal(badDto.status, 502);

  // Client fetchers encode Vietnamese + "&" cleanly
  const clientRes = await fetchWorkspaceSubdomainSuggestion(nameWithAmp, {
    fetchImpl: async (url) => {
      assert.equal(
        new URL(`http://localhost:3000${url}`).searchParams.get('enterpriseName'),
        nameWithAmp,
      );
      return new Response(
        JSON.stringify({
          workspaceKey: 'ducdat',
          hostname: 'ducdat.fraudguard.top',
          available: true,
          status: 'AVAILABLE',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(clientRes.workspaceKey, 'ducdat');

  const clientAvail = await fetchWorkspaceSubdomainAvailability('dienanphu-hcm', {
    fetchImpl: async (url) => {
      assert.equal(
        String(url),
        '/api/workspaces/subdomains/availability?workspaceKey=dienanphu-hcm',
      );
      return new Response(
        JSON.stringify({
          workspaceKey: 'dienanphu-hcm',
          hostname: 'dienanphu-hcm.fraudguard.top',
          available: true,
          status: 'AVAILABLE',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(clientAvail.available, true);
});

test('2. Subdomain modal UI: suggestion (no extra availability call), direct check, editing key clears stale success, out-of-order responses ignored, and close/reopen isolates stale response', async () => {
  const { translations } = loadLcs('src/config/translations.ts');
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  const suggestCalls = [];
  const checkCalls = [];
  let pendingCheckResolvers = [];
  let modalOpen = true;
  let expiredCount = 0;

  const h = makeStatefulHarness();
  try {
    const { WorkspaceSubdomainCheckModal } = loadLcs(
      'src/components/fraudguard-dashboard/WorkspaceSubdomainCheckModal.tsx',
      {
        react: h.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
        '@/services/workspaces': {
          MAX_ENTERPRISE_NAME_LENGTH: 255,
          WorkspaceServiceError,
          fetchWorkspaceSubdomainSuggestion: async () => {
            throw new Error('Injected prop expected');
          },
          fetchWorkspaceSubdomainAvailability: async () => {
            throw new Error('Injected prop expected');
          },
        },
      },
    );

    const suggestProp = async (name) => {
      suggestCalls.push(name);
      return {
        workspaceKey: 'dienanphu',
        hostname: 'dienanphu.fraudguard.top',
        available: true,
        status: 'AVAILABLE',
      };
    };

    const checkProp = (key) => {
      checkCalls.push(key);
      return new Promise((resolve, reject) => {
        pendingCheckResolvers.push({ key, resolve, reject });
      });
    };

    const renderModal = () =>
      h.render(() =>
        WorkspaceSubdomainCheckModal({
          open: modalOpen,
          onClose: () => {
            modalOpen = false;
          },
          onSessionExpired: () => {
            expiredCount += 1;
          },
          suggestSubdomain: suggestProp,
          checkAvailability: checkProp,
        }),
      );

    let tree = renderModal();
    assert.equal(renderHtml(tree).includes('Chưa kiểm tra'), true);
    assert.equal(renderHtml(tree).includes('Kết quả kiểm tra không giữ chỗ subdomain.'), true);

    // 1) Suggestion flow: calls suggestSubdomain ONLY (0 availability calls!), renders proposed hostname as plain code (not <a>)
    findNodes(tree, (n) => n.type === 'input' && n.props.name === 'enterpriseName')[0].props.onChange({
      target: { value: 'Công ty TNHH Điện An Phú' },
    });
    tree = renderModal();
    await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderModal();

    assert.equal(suggestCalls.length, 1);
    assert.equal(checkCalls.length, 0, 'Must NOT call availability after suggestion already returned status');
    const htmlAfterSuggest = renderHtml(tree);
    assert.equal(htmlAfterSuggest.includes('Có thể sử dụng'), true);
    assert.equal(htmlAfterSuggest.includes('dienanphu.fraudguard.top'), true);
    assert.equal(findNodes(tree, (n) => n.type === 'a').length, 0, 'Proposed hostname must NOT be an active link');

    // 2) Editing workspaceKey immediately clears previous "Có thể sử dụng" and proposed hostname!
    findNodes(tree, (n) => n.type === 'input' && n.props.name === 'workspaceKey')[0].props.onChange({
      target: { value: 'dienanphu-hcm' },
    });
    tree = renderModal();
    const htmlAfterEdit = renderHtml(tree);
    assert.equal(htmlAfterEdit.includes('Có thể sử dụng'), false);
    assert.equal(htmlAfterEdit.includes('dienanphu.fraudguard.top'), false);
    assert.equal(htmlAfterEdit.includes('Chưa kiểm tra'), true);

    // 3) Out-of-order responses: start check A -> edit to B -> start check B -> B resolves -> A resolves late -> B stays!
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderModal();
    assert.equal(checkCalls.length, 1);
    assert.equal(renderHtml(tree).includes('Đang kiểm tra'), true);

    // Duplicate click while waiting must be ignored
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    assert.equal(checkCalls.length, 1);

    // User edits input while A is in-flight -> cancels A, starts B ("admin")
    findNodes(tree, (n) => n.type === 'input' && n.props.name === 'workspaceKey')[0].props.onChange({
      target: { value: 'admin' },
    });
    tree = renderModal();
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderModal();
    assert.equal(checkCalls.length, 2);

    // B ("admin") resolves RESERVED first
    pendingCheckResolvers[1].resolve({
      workspaceKey: 'admin',
      hostname: 'admin.fraudguard.top',
      available: false,
      status: 'RESERVED',
    });
    tree = await settle(renderModal);
    assert.equal(renderHtml(tree).includes('thuộc danh sách dành riêng'), true);

    // A ("dienanphu-hcm") resolves AVAILABLE late -> MUST NOT overwrite B!
    pendingCheckResolvers[0].resolve({
      workspaceKey: 'dienanphu-hcm',
      hostname: 'dienanphu-hcm.fraudguard.top',
      available: true,
      status: 'AVAILABLE',
    });
    tree = await settle(renderModal);
    assert.equal(renderHtml(tree).includes('thuộc danh sách dành riêng'), true);
    assert.equal(renderHtml(tree).includes('Có thể sử dụng'), false);

    // 4) Close & reopen modal while a request is pending -> late response from previous open MUST NOT leak!
    findNodes(tree, (n) => n.type === 'input' && n.props.name === 'workspaceKey')[0].props.onChange({
      target: { value: 'fresh-co' },
    });
    tree = renderModal();
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderModal();
    const staleOpenResolver = pendingCheckResolvers[2];

    // Close modal -> reopen modal
    findNodes(tree, (n) => n.type === 'button' && flattenText(n).trim() === 'Đóng')[0].props.onClick();
    tree = renderModal();
    modalOpen = true;
    tree = renderModal();

    staleOpenResolver.resolve({
      workspaceKey: 'fresh-co',
      hostname: 'fresh-co.fraudguard.top',
      available: true,
      status: 'AVAILABLE',
    });
    tree = await settle(renderModal);
    assert.equal(renderHtml(tree).includes('Chưa kiểm tra'), true);
    assert.equal(renderHtml(tree).includes('fresh-co.fraudguard.top'), false);

    // 5) 401 closes modal and calls onSessionExpired
    findNodes(tree, (n) => n.type === 'input' && n.props.name === 'workspaceKey')[0].props.onChange({
      target: { value: 'expired-test' },
    });
    tree = renderModal();
    findNodes(tree, (n) => n.type === 'form')[1].props.onSubmit({ preventDefault() {} });
    tree = renderModal();
    pendingCheckResolvers[3].reject(new WorkspaceServiceError('SESSION_EXPIRED', 401));
    await settle(renderModal);
    assert.equal(expiredCount, 1);
    assert.equal(modalOpen, false);
  } finally {
    h.unmount();
  }
});

test('3. Visibility: Platform Admin sees "Kiểm tra subdomain" even on empty workspace list; Implementation Staff does NOT', async () => {
  const { translations } = loadLcs('src/config/translations.ts');

  for (const [role, expectedVisible] of [
    ['PLATFORM_ADMIN', true],
    ['IMPLEMENTATION_STAFF', false],
  ]) {
    const h = makeStatefulHarness();
    try {
      const { PlatformWorkspaceListView } = loadLcs(
        'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
        {
          react: h.mockReact,
          '@/context/LanguageContext': {
            useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
          },
          '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
        },
      );
      const loadEmpty = async () => ({
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
      });
      const renderView = () =>
        h.render(() =>
          PlatformWorkspaceListView({
            viewerRole: role,
            loadPage: loadEmpty,
          }),
        );
      renderView();
      const tree = await settle(renderView);
      const hasBtn =
        findNodes(
          tree,
          (n) => n.type === 'button' && flattenText(n).includes('Kiểm tra subdomain'),
        ).length > 0;
      assert.equal(hasBtn, expectedVisible, `Role ${role} button visibility mismatch`);
    } finally {
      h.unmount();
    }
  }
});
