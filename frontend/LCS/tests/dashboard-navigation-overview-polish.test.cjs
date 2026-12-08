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

  const { translations } = loadLcs('src/config/translations.ts');
  const mod = loadLcs(relPath, {
    react: mockReact,
    'next/navigation': {
      useRouter: () => ({ push: () => {}, replace: () => {} }),
      usePathname: () => '/fraud',
    },
    '@/context/LanguageContext': {
      useLanguage: () => ({ language: lang, t: translations[lang], toggleLanguage: () => {} }),
    },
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

  async function settle(ticks = 5) {
    for (let i = 0; i < ticks; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      render(currentProps);
    }
    return tree;
  }

  return { mod, render, settle };
}

test('Part B: Permission Matrix removed from UserProfileMenu for all roles and restricted to Platform Admin /fraud/permissions', () => {
  const { canAccessView } = loadLcs('src/utils/permissions.ts');
  const { getSectionsForRole } = loadLcs('src/routes/navigation.ts');
  const { getDashboardPath } = loadLcs('src/routes/role-home.ts');
  const { translations } = loadLcs('src/config/translations.ts');

  assert.equal(canAccessView('Platform Admin', 'permissions'), true);
  assert.equal(canAccessView('Implementation Staff', 'permissions'), false);
  assert.equal(canAccessView('SME Admin', 'permissions'), false);
  assert.equal(canAccessView('Operator', 'permissions'), false);
  assert.equal(canAccessView('Investigator', 'permissions'), false);
  assert.equal(getDashboardPath('Platform Admin', 'permissions'), '/fraud/permissions');

  const adminItems = getSectionsForRole('Platform Admin', translations.vi).flatMap((s) => s.items);
  assert.ok(adminItems.some((item) => item.id === 'permissions' && item.label === 'Phân quyền'));
  const adminItemsEn = getSectionsForRole('Platform Admin', translations.en).flatMap((s) => s.items);
  assert.ok(adminItemsEn.some((item) => item.id === 'permissions' && item.label === 'Permissions'));

  // Verify UserProfileMenu no longer renders RBAC matrix trigger but keeps account actions
  const prevDoc = global.document;
  global.document = {
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  try {
    const menuHarness = createHarness(
      'src/components/fraudguard-dashboard/UserProfileMenu.tsx',
      'UserProfileMenu',
      'vi',
    );
    let tree = menuHarness.render({
      currentUser: {
        id: 'u1',
        name: 'Admin',
        email: 'admin@fg.local',
        role: 'Platform Admin',
        title: 'Platform Admin',
        avatarLetter: 'A',
        avatarBg: '#0071e3',
        description: '',
      },
      onOpenEditDisplayName: () => {},
      onOpenChangePassword: () => {},
      onRefreshSession: () => {},
      onLogout: () => {},
    });
    const trigger = findNodes(tree, (n) => n.type === 'button' && n.props?.['aria-haspopup'] === 'true')[0];
    trigger.props.onClick();
    tree = menuHarness.render();
    const menuText = collectText(tree);
    assert.equal(menuText.includes('ma trận phân quyền'), false);
    assert.equal(menuText.includes('Ma trận phân quyền'), false);
    assert.equal(menuText.includes(translations.vi.userMenu.editDisplayName), true);
    assert.equal(menuText.includes(translations.vi.userMenu.changePassword), true);
    assert.equal(menuText.includes(translations.vi.userMenu.verifySession), true);
    assert.equal(menuText.includes(translations.vi.userMenu.logout), true);
  } finally {
    global.document = prevDoc;
  }

  // Verify PermissionMatrixView renders STT and read-only reference note
  const pageHarness = createHarness(
    'src/components/fraudguard-dashboard/PermissionMatrixModal.tsx',
    'PermissionMatrixView',
    'vi',
  );
  const pageTree = pageHarness.render({});
  const pageText = collectText(pageTree);
  assert.match(pageText, /Phân quyền/);
  assert.match(pageText, /không hỗ trợ chỉnh sửa quyền động/);
  const headers = findNodes(pageTree, (n) => n.type === 'th').map((th) => collectText(th).trim());
  assert.equal(headers[0], 'STT');
});

test('Part C: Implementation Staff sidebar exposes 6 distinct pages with dedicated URLs and role isolation', () => {
  const { canAccessView } = loadLcs('src/utils/permissions.ts');
  const { getSectionsForRole } = loadLcs('src/routes/navigation.ts');
  const { getDashboardPath } = loadLcs('src/routes/role-home.ts');
  const { translations } = loadLcs('src/config/translations.ts');

  const staffItems = getSectionsForRole('Implementation Staff', translations.vi).flatMap((s) => s.items);
  assert.deepEqual(
    staffItems.map((i) => i.id),
    [
      'projects',
      'staff-specifications',
      'staff-documents',
      'staff-configuration',
      'staff-woocommerce',
      'staff-personnel',
    ],
  );
  assert.deepEqual(
    staffItems.map((i) => i.label),
    [
      'Doanh nghiệp được phân công',
      'Đặc tả nghiệp vụ',
      'Tài liệu đính kèm',
      'Cấu hình dữ liệu & quy tắc',
      'Kết nối WooCommerce',
      'Nhân sự doanh nghiệp',
    ],
  );
  assert.deepEqual(
    staffItems.map((i) => getDashboardPath('Implementation Staff', i.id)),
    [
      '/fraud/assigned-workspaces',
      '/fraud/specifications',
      '/fraud/documents',
      '/fraud/configuration',
      '/fraud/woocommerce',
      '/fraud/personnel',
    ],
  );

  // Other roles cannot access Staff-only views
  for (const role of ['Platform Admin', 'SME Admin', 'Operator', 'Investigator']) {
    for (const view of ['staff-specifications', 'staff-documents', 'staff-configuration', 'staff-woocommerce', 'staff-personnel']) {
      assert.equal(canAccessView(role, view), false, `${role} must not access ${view}`);
    }
  }
});

test('Part D: PlatformOperationsView separates current status from period metrics, shows truthful zeros, and adds STT to recent failures', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const h = createHarness(
    'src/components/fraudguard-dashboard/PlatformOperationsView.tsx',
    'PlatformOperationsView',
    'vi',
    { '@/services/workspaces': svc },
  );

  h.render({
    accountId: '11111111-1111-4111-8111-111111111111',
    loadOperations: async () => ({
      observedAt: '2026-12-08T01:00:00Z',
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-08T00:00:00Z',
      database: 'AVAILABLE',
      ai: 'UNKNOWN',
      emailDispatcher: 'CONFIGURED',
      counts: {
        completedImports: 0,
        processingImports: 0,
        failedImports: 0,
        aiAttempts: 0,
        ruleAttempts: 0,
        fallbackAttempts: 0,
        enterprises: 4,
        activeEnterprises: 2,
        onboardingEnterprises: 2,
        recentHttpErrors: 0,
      },
      coverage: {
        ai: 'No live provider probe',
      },
      recentFailures: [
        {
          reference: '33333333-3333-4333-8333-333333333333',
          occurredAt: '2026-12-07T20:00:00Z',
          category: 'IMPORT',
          status: 500,
        },
      ],
      telemetryStartedAt: '2026-12-07T10:00:00Z',
    }),
    loadAiConnection: async () => ({
      enabled: true,
      configured: true,
      available: true,
      state: 'READY',
      modelVersion: 'iforest-2.1',
      version: 1,
      updatedAt: '2026-12-08T00:50:00Z',
      updatedBy: '11111111-1111-4111-8111-111111111111',
    }),
  });

  const tree = await h.settle(6);
  const txt = collectText(tree);

  assert.match(txt, /Không thăm dò trực tiếp/);
  assert.match(txt, /không đồng nghĩa AI đang lỗi/);
  assert.match(txt, /Tất cả chỉ số đánh giá trong kỳ chọn đều bằng 0/);
  assert.match(txt, /Tất cả chỉ số đợt nhập trong kỳ chọn đều bằng 0/);
  assert.match(txt, /số dòng hiển thị không thay thế cho tổng số sự cố của cả kỳ/);

  const tables = findNodes(tree, (n) => n.type === 'table');
  const failuresTable = tables[tables.length - 1];
  const failureHeaders = findNodes(failuresTable, (n) => n.type === 'th').map((th) => collectText(th).trim());
  assert.equal(failureHeaders[0], 'STT');
});

test('Part E: Zero em dashes and zero hardcoded chart hex colors in updated dashboard files', () => {
  const files = [
    'src/config/permissions.ts',
    'src/components/fraudguard-dashboard/PermissionMatrixModal.tsx',
    'src/components/fraudguard-dashboard/UserProfileMenu.tsx',
    'src/components/fraudguard-dashboard/PlatformOperationsView.tsx',
    'src/routes/navigation.ts',
    'src/routes/role-home.ts',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(LCS_ROOT, rel), 'utf8');
    assert.equal(content.includes('\u2014'), false, `${rel} must not contain em dash`);
  }
  const opsSource = fs.readFileSync(
    path.join(LCS_ROOT, 'src/components/fraudguard-dashboard/PlatformOperationsView.tsx'),
    'utf8',
  );
  assert.equal(/fill:\s*["']#[0-9a-fA-F]{3,6}["']/.test(opsSource), false, 'Chart fills must use CSS tokens');
  assert.match(opsSource, /var\(--security-blue\)/);
  assert.match(opsSource, /var\(--security-green\)/);
  assert.match(opsSource, /var\(--security-orange\)/);
  assert.match(opsSource, /var\(--security-red\)/);
});

test('Part C behavioral: real history stack/index preserves Forward on Back->Cancel, Back->Confirm, Forward->B, cross-page Back, and opens focused popup modal without multi-tab nav', async () => {
  const WS_A = '11111111-1111-4111-8111-111111111111';
  const WS_B = '22222222-2222-4222-8222-222222222222';
  const wsA = {
    id: WS_A,
    workspaceKey: 'alpha-sme',
    enterpriseName: 'Alpha SME',
    contactName: 'Nguyen A',
    contactEmail: 'a@alpha.vn',
    contactPhone: '0901111111',
    status: 'ONBOARDING',
    version: 1,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-02T00:00:00Z',
  };
  const wsB = {
    id: WS_B,
    workspaceKey: 'beta-sme',
    enterpriseName: 'Beta SME',
    contactName: 'Tran B',
    contactEmail: 'b@beta.vn',
    contactPhone: '0902222222',
    status: 'ONBOARDING',
    version: 1,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-02T00:00:00Z',
  };

  // Real History stack + index simulator (preserves Next.js router state, truncates forward ONLY on pushState!)
  const listeners = new Map();
  const stack = [
    { url: 'http://localhost:3000/fraud/documents', state: { __NA: true, __fgHistoryIndex: 0 } },
    { url: 'http://localhost:3000/fraud/specifications', state: { __NA: true, __fgHistoryIndex: 1 } },
  ];
  let index = 1;
  let pushCount = 0;

  const dispatchPopState = () => {
    const entry = stack[index];
    const event = { state: entry.state };
    for (const fn of listeners.get('popstate') || []) {
      fn(event);
    }
  };

  const prevWindow = global.window;
  const prevDoc = global.document;
  const mockWindow = {
    get location() {
      const parsed = new URL(stack[index].url);
      return {
        href: parsed.toString(),
        pathname: parsed.pathname,
        search: parsed.search,
        hash: parsed.hash,
        origin: parsed.origin,
      };
    },
    history: {
      get state() {
        return stack[index].state;
      },
      get length() {
        return stack.length;
      },
      pushState(state, _title, url) {
        pushCount += 1;
        stack.splice(index + 1);
        stack.push({
          url: new URL(String(url), stack[index].url).toString(),
          state,
        });
        index = stack.length - 1;
      },
      replaceState(state, _title, url) {
        stack[index] = {
          url: new URL(String(url), stack[index].url).toString(),
          state,
        };
      },
      go(delta) {
        const next = index + delta;
        if (next < 0 || next >= stack.length) return;
        index = next;
        dispatchPopState();
      },
      back() {
        this.go(-1);
      },
      forward() {
        this.go(1);
      },
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };
  global.window = mockWindow;
  global.document = {
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  try {
    let registeredGuard = null;
    const focusStates = [];
    const h = createHarness(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      'PlatformWorkspaceListView',
      'vi',
      {
        '@/hooks/useDialogFocus': {
          useDialogFocus: (isOpen, onClose) => {
            focusStates.push({ isOpen, onClose });
            return { current: null };
          },
        },
      },
    );

    const specA = {
      workspaceId: WS_A,
      businessSpecification: 'Original spec A',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 0,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const specB = {
      workspaceId: WS_B,
      businessSpecification: 'Original spec B',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 0,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    h.render({
      viewerRole: 'IMPLEMENTATION_STAFF',
      staffSection: 'specification',
      accountId: 'staff-1',
      onRegisterNavigationGuard: (guard) => {
        registeredGuard = guard;
      },
      loadPage: async () => ({
        items: [wsA, wsB],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 1,
      }),
      loadDetail: async (id) => (id === WS_A ? wsA : wsB),
      loadSpecification: async (id) => (id === WS_A ? specA : specB),
      searchDebounceMs: 0,
    });
    let tree = await h.settle(6);

    // 0. Clean state: sidebar guard returns false
    assert.ok(registeredGuard);
    assert.equal(registeredGuard(() => {}), false);

    // 1. Open A via standardized DetailAction ("Chi tiết") with page-specific aria-label -> opens focused popup modal
    const detailBtns = findNodes(
      tree,
      (n) => n.type === 'button' && collectText(n).trim() === 'Chi tiết',
    );
    assert.equal(detailBtns.length, 2);
    assert.equal(detailBtns[0].props['aria-label'], 'Xem đặc tả nghiệp vụ của Alpha SME');
    assert.equal(detailBtns[1].props['aria-label'], 'Xem đặc tả nghiệp vụ của Beta SME');
    detailBtns[0].props.onClick({ currentTarget: null });
    tree = await h.settle(6);

    assert.equal(index, 2);
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_A);
    assert.equal(stack[index].state.__NA, true, 'Must preserve Next.js router history state');
    const modalA = findNodes(tree, (n) => n.props?.['data-testid'] === 'staff-feature-modal-specification')[0];
    assert.ok(modalA, 'Expected focused popup modal for Staff specification page');
    assert.equal(findNodes(tree, (n) => n.props?.['data-testid'] === 'staff-feature-panel-specification').length, 0);
    const modalAText = collectText(modalA);
    assert.match(modalAText, /Alpha SME/);
    assert.match(modalAText, /alpha-sme/);
    assert.match(modalAText, /Original spec A/);
    assert.equal(modalAText.includes('Quay lại thông tin doanh nghiệp'), false);
    assert.equal(findNodes(modalA, (n) => n.type === 'nav').length, 0, 'Focused modal must not render multi-tab nav');

    // Open B via standardized DetailAction ("Chi tiết") -> push B onto history stack
    const detailBtns2 = findNodes(
      tree,
      (n) => n.type === 'button' && collectText(n).trim() === 'Chi tiết',
    );
    assert.equal(detailBtns2.length, 2);
    detailBtns2[1].props.onClick({ currentTarget: null });
    tree = await h.settle(6);
    assert.equal(index, 3);
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_B);
    assert.equal(stack.length, 4);

    // 2. Edit draft B
    const editSpecBBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Chỉnh sửa')[0];
    assert.ok(editSpecBBtn);
    editSpecBBtn.props.onClick();
    tree = await h.settle(4);
    findNodes(tree, (n) => n.type === 'textarea')[0].props.onChange({ target: { value: 'Unsaved edited spec B' } });
    tree = await h.settle(3);

    // 3. Back -> Cancel: MUST NOT call pushState; stays at index 3 (B) with unsaved draft and full stack intact
    const pushCountBeforeBack = pushCount;
    mockWindow.history.back();
    tree = await h.settle(3);
    assert.equal(pushCount, pushCountBeforeBack, 'Must NOT call pushState to undo blocked Back');
    assert.equal(index, 3, 'Blocked Back must restore index 3 via history.go(+1)');
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_B);
    assert.equal(stack.length, 4);

    // Click Cancel -> still at index 3 (B) with unsaved draft intact
    const cancelBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tiếp tục chỉnh sửa'))[0];
    cancelBtn.props.onClick();
    tree = await h.settle(3);
    assert.equal(index, 3);
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_B);
    assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, 'Unsaved edited spec B');

    // 4. Back -> Confirm: moves to index 2 (A) ONCE, preserving index 3 (B) in Forward stack!
    mockWindow.history.back();
    tree = await h.settle(3);
    const confirmBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Bỏ thay đổi'))[0];
    confirmBtn.props.onClick();
    tree = await h.settle(6);
    assert.equal(index, 2);
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_A);
    assert.equal(stack.length, 4, 'Forward entry B must remain in history stack');
    assert.match(collectText(tree), /Original spec A/);

    // 5. Forward -> returns to index 3 (B)!
    mockWindow.history.forward();
    tree = await h.settle(6);
    assert.equal(index, 3);
    assert.equal(new URL(stack[index].url).searchParams.get('workspaceId'), WS_B);
    assert.match(collectText(tree), /Original spec B/);

    // 6. Repeat when Back leaves page to another Staff page (/fraud/documents at index 0)
    // Jump directly to index 0 from dirty B (simulating cross-page Back):
    const editSpecB2 = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Chỉnh sửa')[0];
    editSpecB2.props.onClick();
    tree = await h.settle(3);
    findNodes(tree, (n) => n.type === 'textarea')[0].props.onChange({ target: { value: 'Cross-page dirty B' } });
    tree = await h.settle(3);

    const pushBeforeCrossBack = pushCount;
    mockWindow.history.go(-3); // from index 3 (/fraud/specifications?workspaceId=B) -> index 0 (/fraud/documents)
    tree = await h.settle(3);
    assert.equal(pushCount, pushBeforeCrossBack, 'Cross-page Back block must NOT call pushState');
    assert.equal(index, 3, 'Must restore index 3 while confirmation dialog is open');
    assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, 'Cross-page dirty B');

    // Cancel cross-page Back -> stays on B with draft intact
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tiếp tục chỉnh sửa'))[0].props.onClick();
    tree = await h.settle(3);
    assert.equal(index, 3);
    assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, 'Cross-page dirty B');

    // Cross-page Back -> Confirm -> lands on index 0 (/fraud/documents) with Forward stack intact
    mockWindow.history.go(-3);
    tree = await h.settle(3);
    findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Bỏ thay đổi'))[0].props.onClick();
    tree = await h.settle(3);
    assert.equal(index, 0);
    assert.equal(new URL(stack[index].url).pathname, '/fraud/documents');
    assert.equal(stack.length, 4, 'Forward entries must stay intact after cross-page Back');
  } finally {
    global.window = prevWindow;
    global.document = prevDoc;
  }
});
