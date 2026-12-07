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
    if (absPath.endsWith('.module.css') || absPath.endsWith('.css')) {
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
      if (spec === 'next/server') {
        return {
          NextResponse: class {
            static json(body, init) {
              return { status: init?.status ?? 200, body, headers: new Map() };
            }
          },
        };
      }
      if (spec.endsWith('.module.css') || spec.endsWith('.css')) {
        return new Proxy({}, { get: (_, k) => (k === '__esModule' ? false : String(k)) });
      }
      if (spec === 'lucide-react') {
        return new Proxy({}, { get: (_, name) => () => React.createElement('svg', { 'data-icon': String(name) }) });
      }
      if (spec === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (spec === 'react') return extraMocks.react || React;
      if (spec.startsWith('@/') || spec.startsWith('./') || spec.startsWith('../')) {
        const baseDir = spec.startsWith('@/')
          ? path.join(LCS_ROOT, 'src', spec.slice(2))
          : path.resolve(path.dirname(absPath), spec);
        const candidates = [
          baseDir,
          `${baseDir}.ts`,
          `${baseDir}.tsx`,
          `${baseDir}.js`,
          path.join(baseDir, 'index.ts'),
          path.join(baseDir, 'index.tsx'),
        ];
        const found = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
        if (!found) {
          throw new Error(`Module not found: ${spec} (from ${absPath})`);
        }
        return loadModule(found);
      }
      return require(spec);
    }

    const wrapped = `(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`;
    const fn = vm.runInThisContext(wrapped, { filename: absPath });
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
}

function createHookHarness() {
  const states = [];
  const refs = [];
  const memos = [];
  const effects = [];
  let stateIdx = 0;
  let refIdx = 0;
  let memoIdx = 0;
  let effectIdx = 0;

  const reactMock = {
    ...React,
    useId: () => 'test-id',
    useState: (initial) => {
      const idx = stateIdx++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? initial() : initial;
      }
      const setState = (updater) => {
        states[idx] = typeof updater === 'function' ? updater(states[idx]) : updater;
      };
      return [states[idx], setState];
    },
    useRef: (initial) => {
      const idx = refIdx++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
    useCallback: (fn) => fn,
    useMemo: (factory, deps) => {
      const idx = memoIdx++;
      const prev = memos[idx];
      if (
        !prev ||
        !deps ||
        prev.deps.length !== deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]))
      ) {
        memos[idx] = { deps: deps || [], value: factory() };
      }
      return memos[idx].value;
    },
    useEffect: (fn, deps) => {
      const idx = effectIdx++;
      const prev = effects[idx];
      const changed =
        !prev ||
        !deps ||
        prev.deps.length !== deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      effects[idx] = { deps: deps || [], fn, changed, cleanup: prev?.cleanup };
    },
  };

  async function render(Component, props) {
    stateIdx = 0;
    refIdx = 0;
    memoIdx = 0;
    effectIdx = 0;
    const tree = expandElement(Component(props));
    for (let i = 0; i < effectIdx; i++) {
      const eff = effects[i];
      if (eff.changed) {
        if (typeof eff.cleanup === 'function') eff.cleanup();
        eff.cleanup = eff.fn();
        eff.changed = false;
      }
    }
    await new Promise((r) => setTimeout(r, 0));
    return tree;
  }

  function expandElement(node) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map(expandElement);
    }
    if (typeof node === 'object') {
      if (typeof node.type === 'function') {
        return expandElement(node.type(node.props || {}));
      }
      if (node.props && node.props.children !== undefined) {
        return {
          ...node,
          props: {
            ...node.props,
            children: expandElement(node.props.children),
          },
        };
      }
    }
    return node;
  }

  return { reactMock, render };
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

const WS_ID = '11111111-1111-4111-8111-111111111111';
const RULE_UUID_1 = '22222222-2222-4222-8222-222222222222';
const RULE_UUID_2 = '33333333-3333-4333-8333-333333333333';
const USER_UUID = '44444444-4444-4444-8444-444444444444';

function makeLibraryItem(overrides = {}) {
  return {
    id: RULE_UUID_1,
    version: 3,
    rule: {
      id: 'high_amount',
      name: 'High amount transfer',
      description: 'Flag large transfers',
      enabled: false,
      logic: 'AND',
      conditions: [{ field: 'amount', operator: 'GT', value: 5000000 }],
    },
    deleted: false,
    updatedBy: USER_UUID,
    updatedAt: '2026-12-07T10:00:00Z',
    ...overrides,
  };
}

function makeDraft() {
  return {
    workspaceId: WS_ID,
    version: 2,
    specificationVersion: 1,
    definition: {
      fields: [
        { name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: null },
        { name: 'channel', type: 'STRING', required: true, sensitive: false, description: null },
      ],
      jsonMapping: [
        { target: 'amount', source: '/amount', transform: 'DECIMAL', otherSource: null },
        { target: 'channel', source: '/channel', transform: 'TRIM', otherSource: null },
      ],
      csvMapping: [
        { target: 'amount', source: 'amount', transform: 'DECIMAL', otherSource: null },
        { target: 'channel', source: 'channel', transform: 'TRIM', otherSource: null },
      ],
      rules: [
        {
          id: 'existing_rule',
          name: 'Existing draft rule',
          description: null,
          enabled: true,
          logic: 'AND',
          conditions: [{ field: 'amount', operator: 'GTE', value: 1000000 }],
        },
      ],
    },
    updatedAt: '2026-12-07T09:00:00Z',
  };
}

test('Rule Library 5 bridge APIs enforce auth/CSRF, parse array & 204, handle 409, and validate disabled rules', async () => {
  const workspaces = loadLcs('src/services/workspaces.ts');
  const item = makeLibraryItem();

  // 1. Validation allows disabled rules in library, while draft definition requires >= 1 enabled rule
  const fields = makeDraft().definition.fields;
  assert.equal(workspaces.validateWorkspaceRuleLibraryRule(item.rule, fields), null);
  assert.equal(
    workspaces.validateWorkspaceRuleLibraryRule(
      { ...item.rule, conditions: [{ field: 'unknown_field', operator: 'EQ', value: 'x' }] },
      fields,
    ),
    'Rule references an undeclared field or invalid operator.',
  );
  assert.equal(
    workspaces.validateWorkspaceConfigurationDefinition({
      ...makeDraft().definition,
      rules: [item.rule],
    }),
    'At least one rule must be enabled.',
  );

  // 2. List GET returns JSON array directly
  const listCalls = [];
  const listRes = await workspaces.handleWorkspaceRuleLibraryListBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/rules?page=0&size=10`,
    headers: new Headers({ cookie: 'fg_access_token=tok123', 'sec-fetch-site': 'same-origin' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      listCalls.push({ url: String(url), method: init.method });
      return new Response(JSON.stringify([item]), { status: 200 });
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(Array.isArray(listRes.body), true);
  assert.equal(listRes.body.length, 1);
  assert.equal(listCalls[0].url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_ID}/rules?page=0&size=10`);

  // 3. Create POST sends { rule } only and returns 201
  const createBodies = [];
  const createRes = await workspaces.handleWorkspaceRuleLibraryCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/rules`,
    headers: new Headers({
      cookie: 'fg_access_token=tok123',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify({ rule: item.rule }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (_url, init) => {
      createBodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify(item), { status: 201 });
    },
  });
  assert.equal(createRes.status, 201);
  assert.deepEqual(Object.keys(createBodies[0]), ['rule']);

  // 4. GET detail
  const getRes = await workspaces.handleWorkspaceRuleLibraryGetBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    ruleId: RULE_UUID_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/rules/${RULE_UUID_1}`,
    headers: new Headers({ cookie: 'fg_access_token=tok123', 'sec-fetch-site': 'same-origin' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response(JSON.stringify(item), { status: 200 }),
  });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.id, RULE_UUID_1);

  // 5. PUT update sends { version, rule } and surfaces 409 conflict
  const updateConflictRes = await workspaces.handleWorkspaceRuleLibraryUpdateBridgeRequest({
    method: 'PUT',
    workspaceId: WS_ID,
    ruleId: RULE_UUID_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/rules/${RULE_UUID_1}`,
    headers: new Headers({
      cookie: 'fg_access_token=tok123',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify({ version: 2, rule: item.rule }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Rule version changed; reload' }), { status: 409 }),
  });
  assert.equal(updateConflictRes.status, 409);

  // 6. DELETE returns 204 and forwards ?version=
  const deleteUrls = [];
  const deleteRes = await workspaces.handleWorkspaceRuleLibraryDeleteBridgeRequest({
    method: 'DELETE',
    workspaceId: WS_ID,
    ruleId: RULE_UUID_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/rules/${RULE_UUID_1}?version=3`,
    headers: new Headers({
      cookie: 'fg_access_token=tok123',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
    }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      deleteUrls.push({ url: String(url), method: init.method });
      return new Response(null, { status: 204 });
    },
  });
  assert.equal(deleteRes.status, 204);
  assert.equal(
    deleteUrls[0].url,
    `http://127.0.0.1:8080/api/v1/workspaces/${WS_ID}/rules/${RULE_UUID_1}?version=3`,
  );
});

test('WorkspaceRuleLibrarySection handles fresh detail, immutable code, 409 preserving draft inputs, soft delete, and read-only view', async () => {
  const { reactMock, render } = createHookHarness();
  const { WorkspaceRuleLibrarySection } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceRuleLibrarySection.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }),
      },
      '@/hooks/useDialogFocus': {
        useDialogFocus: () => ({ current: null }),
      },
    },
  );
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  const fields = makeDraft().definition.fields;
  let currentItem = makeLibraryItem({ version: 3 });
  let deletedVersion = null;

  const props = {
    workspaceId: WS_ID,
    canEdit: true,
    declaredFields: fields,
    loadRules: async () => [currentItem],
    loadRuleDetail: async () => ({ ...currentItem, version: 4 }),
    updateRule: async (_ws, _id, payload) => {
      if (payload.version === 4) {
        throw new WorkspaceServiceError('CONFLICT', 409, 'Rule version changed');
      }
      currentItem = { ...currentItem, version: payload.version + 1, rule: payload.rule };
      return currentItem;
    },
    deleteRule: async (_ws, _id, version) => {
      deletedVersion = version;
    },
  };

  let tree = await render(WorkspaceRuleLibrarySection, props);
  tree = await render(WorkspaceRuleLibrarySection, props);

  const text = collectText(tree);
  assert.ok(text.includes('high_amount'));
  assert.ok(text.includes('Trang 1'));

  // Open Detail -> refreshes version to v4
  const detailBtn = findNodes(
    tree,
    (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Chi tiết quy tắc'),
  )[0];
  detailBtn.props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(WorkspaceRuleLibrarySection, props);
  assert.match(collectText(tree), /v\s*4/);

  // Switch to Edit -> rule code is disabled/immutable
  const editBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Chỉnh sửa'),
  )[0];
  editBtn.props.onClick();
  tree = await render(WorkspaceRuleLibrarySection, props);

  const inputs = findNodes(tree, (n) => n.type === 'input');
  assert.equal(inputs[0].props.disabled, true);
  assert.equal(inputs[0].props.value, 'high_amount');

  // Modify rule name -> trigger 409 conflict -> edited name stays in input!
  inputs[1].props.onChange({ target: { value: 'Updated large transfer rule' } });
  tree = await render(WorkspaceRuleLibrarySection, props);

  const formNode = findNodes(tree, (n) => n.type === 'form')[0];
  await formNode.props.onSubmit({ preventDefault: () => {} });
  tree = await render(WorkspaceRuleLibrarySection, props);

  assert.ok(collectText(tree).includes('409'));
  assert.equal(findNodes(tree, (n) => n.type === 'input')[1].props.value, 'Updated large transfer rule');

  // Close edit, re-open detail, delete with ActionConfirmDialog
  const cancelBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).trim() === 'Hủy',
  )[0];
  cancelBtn.props.onClick();
  tree = await render(WorkspaceRuleLibrarySection, props);

  findNodes(
    tree,
    (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Chi tiết quy tắc'),
  )[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(WorkspaceRuleLibrarySection, props);

  findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Xóa khỏi thư viện'),
  )[0].props.onClick();
  tree = await render(WorkspaceRuleLibrarySection, props);

  const confirmDelBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).trim() === 'Xóa quy tắc',
  )[0];
  await confirmDelBtn.props.onConfirm ? confirmDelBtn.props.onConfirm() : confirmDelBtn.props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(deletedVersion, 4);

  // Read-only role hides Create button
  const readOnlyTree = await render(WorkspaceRuleLibrarySection, {
    ...props,
    canEdit: false,
  });
  assert.equal(
    findNodes(readOnlyTree, (n) => n.type === 'button' && collectText(n).includes('Thêm quy tắc')).length,
    0,
  );
});

test('Picker copies rule into draft editor, requires confirmation on duplicate code, and keeps snapshot independent from library edits', async () => {
  const { reactMock, render } = createHookHarness();
  const { WorkspaceRuleLibraryPickerModal } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceRuleLibrarySection.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }),
      },
      '@/hooks/useDialogFocus': {
        useDialogFocus: () => ({ current: null }),
      },
    },
  );

  const libNew = makeLibraryItem({
    id: RULE_UUID_1,
    rule: {
      id: 'new_lib_rule',
      name: 'New Library Rule',
      description: 'Library description',
      enabled: true,
      logic: 'AND',
      conditions: [{ field: 'amount', operator: 'GT', value: 9000 }],
    },
  });
  const libDuplicate = makeLibraryItem({
    id: RULE_UUID_2,
    rule: {
      id: 'existing_rule',
      name: 'Replacement Library Rule',
      description: null,
      enabled: true,
      logic: 'OR',
      conditions: [{ field: 'amount', operator: 'LTE', value: 100 }],
    },
  });

  const selected = [];
  const props = {
    open: true,
    workspaceId: WS_ID,
    draftFieldNames: ['amount'],
    existingDraftRuleIds: ['existing_rule'],
    onClose: () => {},
    onSelectRule: (rule, mode) => selected.push({ rule, mode }),
    loadRules: async () => [libNew, libDuplicate],
  };

  let tree = await render(WorkspaceRuleLibraryPickerModal, props);
  tree = await render(WorkspaceRuleLibraryPickerModal, props);

  // Click duplicate rule -> opens ActionConfirmDialog, does not apply immediately
  const replaceBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Thay thế...'),
  )[0];
  replaceBtn.props.onClick();
  tree = await render(WorkspaceRuleLibraryPickerModal, props);
  assert.equal(selected.length, 0);
  assert.ok(collectText(tree).includes('Thay thế quy tắc trùng mã?'));

  // Cancel replacement keeps picker open and nothing applied
  const cancelBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).trim() === 'Hủy',
  )[0];
  cancelBtn.props.onClick();
  tree = await render(WorkspaceRuleLibraryPickerModal, props);
  assert.equal(selected.length, 0);

  // Copy non-duplicate rule -> copies cloned definition
  const copyBtn = findNodes(
    tree,
    (n) => n.type === 'button' && collectText(n).includes('Sao chép vào nháp'),
  )[0];
  copyBtn.props.onClick();
  assert.equal(selected.length, 1);
  assert.equal(selected[0].mode, 'append');
  assert.equal(selected[0].rule.id, 'new_lib_rule');

  // Mutate source library item after copy -> copied snapshot remains intact
  libNew.rule.conditions[0].value = 1;
  assert.equal(selected[0].rule.conditions[0].value, 9000);
});
