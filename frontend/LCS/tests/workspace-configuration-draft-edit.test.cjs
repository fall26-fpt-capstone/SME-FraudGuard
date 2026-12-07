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

const WS_ID = '11111111-1111-4111-8111-111111111111';

// Exact valid configuration pattern from backend RuleConfigurationIT
const VALID_IT_DEFINITION = {
  fields: [
    { name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: null },
    { name: 'contact', type: 'STRING', required: false, sensitive: true, description: null },
  ],
  jsonMapping: [
    { target: 'amount', source: '/total', transform: 'DECIMAL', otherSource: null },
    { target: 'contact', source: '/contact', transform: 'TRIM', otherSource: null },
  ],
  csvMapping: [
    { target: 'amount', source: 'Total', transform: 'DECIMAL', otherSource: null },
    { target: 'contact', source: 'Contact', transform: 'TRIM', otherSource: null },
  ],
  rules: [
    {
      id: 'large',
      name: 'Large payment review',
      description: null,
      enabled: true,
      logic: 'AND',
      conditions: [{ field: 'amount', operator: 'GTE', value: 800000 }],
    },
  ],
};

test('validateWorkspaceConfigurationDefinition & PUT /draft bridge enforce BE RuleConfigurationIT contract', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  assert.equal(svc.validateWorkspaceConfigurationDefinition(VALID_IT_DEFINITION), null);

  // Invalid: incompatible transform (DECIMAL on STRING)
  assert.ok(
    svc.validateWorkspaceConfigurationDefinition({
      ...VALID_IT_DEFINITION,
      jsonMapping: [
        { target: 'amount', source: '/total', transform: 'DECIMAL', otherSource: null },
        { target: 'contact', source: '/contact', transform: 'DECIMAL', otherSource: null },
      ],
    }),
  );

  // Invalid: no enabled rule
  assert.ok(
    svc.validateWorkspaceConfigurationDefinition({
      ...VALID_IT_DEFINITION,
      rules: [{ ...VALID_IT_DEFINITION.rules[0], enabled: false }],
    }),
  );

  // Invalid: JSON pointer must start with '/'
  assert.ok(
    svc.validateWorkspaceConfigurationDefinition({
      ...VALID_IT_DEFINITION,
      jsonMapping: [
        { target: 'amount', source: 'total', transform: 'DECIMAL', otherSource: null },
        { target: 'contact', source: '/contact', transform: 'TRIM', otherSource: null },
      ],
    }),
  );

  // PUT /draft bridge forwards version: null and returns 200 Draft
  const putRes = await svc.handleWorkspaceConfigurationDraftSaveBridgeRequest({
    method: 'PUT',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/configuration/draft`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
    }),
    readBodyText: async () => JSON.stringify({ version: null, definition: VALID_IT_DEFINITION }),
    env,
    fetchImpl: async (url, init) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_ID}/configuration/draft`);
      assert.equal(init.method, 'PUT');
      return new Response(
        JSON.stringify({
          workspaceId: WS_ID,
          version: 0,
          specificationVersion: 1,
          definition: VALID_IT_DEFINITION,
          updatedAt: '2026-12-07T07:00:00Z',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.body.version, 0);
});

test('WorkspaceConfigurationDraftPanel handles create, edit preserving unedited fields, spec gate, 409 conflict without auto-retry, cancel guard, and read-only role', async () => {
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effects = [];
  let effectPrevDeps = [];
  let effectIdx = 0;

  const reactMock = {
    ...React,
    useState(init) {
      const i = stateIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      return [
        states[i],
        (val) => {
          states[i] = typeof val === 'function' ? val(states[i]) : val;
        },
      ];
    },
    useRef(init) {
      const i = refIdx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
    useCallback(fn) {
      return fn;
    },
    useMemo(fn) {
      return fn();
    },
    useEffect(fn, deps) {
      const i = effectIdx++;
      const prev = effectPrevDeps[i];
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, idx) => !Object.is(d, prev[idx]));
      if (changed) {
        effectPrevDeps[i] = deps;
        effects.push(fn);
      }
    },
  };

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationDraftPanel.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let canEdit = false;
  let specMode = 'missing';
  let draftMode = 'missing';
  let saveMode = 'ok';
  let savedDraft = null;
  let putCalls = [];
  let openedSpecCount = 0;

  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const onOpenSpecification = () => {
    openedSpecCount += 1;
  };
  const loadSpecification = async () => {
    if (specMode === 'missing') throw new WorkspaceServiceError('NOT_FOUND', 404, 'Specification not submitted');
    if (specMode === 'denied') throw new WorkspaceServiceError('NOT_FOUND', 404, 'Workspace not found');
    return {
      workspaceId: WS_ID,
      businessSpecification: 'Spec',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 1,
      updatedAt: '2026-12-07T07:00:00Z',
    };
  };
  const loadDraft = async () => {
    if (draftMode === 'missing') throw new WorkspaceServiceError('NOT_FOUND', 404, 'Configuration draft not found');
    if (draftMode === 'denied') throw new WorkspaceServiceError('NOT_FOUND', 404, 'Workspace not found');
    return savedDraft;
  };
  const saveDraft = async (_wsId, payload) => {
    putCalls.push(payload);
    if (saveMode === 'conflict') {
      throw new WorkspaceServiceError('CONFLICT', 409, 'Draft changed; reload before continuing');
    }
    savedDraft = {
      workspaceId: WS_ID,
      version: payload.version === null ? 0 : payload.version + 1,
      specificationVersion: 1,
      definition: payload.definition,
      updatedAt: '2026-12-07T07:05:00Z',
    };
    draftMode = 'ready';
    return savedDraft;
  };

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    return mod.WorkspaceConfigurationDraftPanel({
      workspaceId: WS_ID,
      canEdit,
      onSessionExpired,
      onUnauthenticated,
      loadDraft,
      saveDraft,
      loadSpecification,
      onOpenSpecification,
    });
  }

  async function settle() {
    let tree = rerender();
    for (let i = 0; i < 6; i += 1) {
      while (effects.length > 0) {
        const queued = effects.splice(0);
        for (const fn of queued) fn();
      }
      await new Promise((r) => setImmediate(r));
      tree = rerender();
    }
    return tree;
  }

  // 1) Read-only role (Platform Admin / SME Admin) has NO Create/Edit button
  let tree = await settle();
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tạo bản nháp')).length, 0);

  // 2) Staff with missing specification -> directed to Specification tab, NO Create button
  canEdit = true;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Cần tạo đặc tả nghiệp vụ trước/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đi tới Đặc tả'))[0].props.onClick();
  assert.equal(openedSpecCount, 1);

  // 3) Staff with specification ready -> Create button -> fill valid config -> confirm save -> PUT version: null
  specMode = 'ready';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tạo bản nháp cấu hình'))[0].props.onClick();
  tree = await settle();

  // Fill field 1: amount (NUMBER)
  const inputs = findNodes(tree, (n) => n.type === 'input');
  const selects = findNodes(tree, (n) => n.type === 'select');
  inputs[0].props.onChange({ target: { value: 'amount' } }); // field name
  selects[0].props.onChange({ target: { value: 'NUMBER' } }); // type
  inputs[4].props.onChange({ target: { value: '/total' } }); // jsonSource
  inputs[5].props.onChange({ target: { value: 'Total' } }); // csvSource
  inputs[6].props.onChange({ target: { value: 'large' } }); // rule id
  inputs[7].props.onChange({ target: { value: 'Large payment review' } }); // rule name
  inputs[10].props.onChange({ target: { value: 'amount' } }); // condition field
  selects[4].props.onChange({ target: { value: 'GTE' } }); // condition operator
  inputs[11].props.onChange({ target: { value: '800000' } }); // condition value
  tree = await settle();

  // Click Save -> shows test invalidation confirmation -> Confirm save
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = await settle();
  assert.match(collectText(tree), /mất hiệu lực các kết quả chạy thử/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận lưu'))[0].props.onClick();
  tree = await settle();

  assert.equal(putCalls.length, 1);
  assert.equal(putCalls[0].version, null);
  assert.equal(putCalls[0].definition.fields[0].name, 'amount');
  assert.match(collectText(tree), /v\s*0/);

  // 4) Edit preserving unedited properties (otherSource, description, disabled rule) + 409 conflict without auto-retry
  savedDraft = {
    workspaceId: WS_ID,
    version: 3,
    specificationVersion: 1,
    updatedAt: '2026-12-07T07:06:00Z',
    definition: {
      fields: [
        { name: 'amount', type: 'NUMBER', required: true, sensitive: false, description: 'Preserve field desc' },
        { name: 'mismatch', type: 'BOOLEAN', required: true, sensitive: false, description: null },
      ],
      jsonMapping: [
        { target: 'amount', source: '/total', transform: 'DECIMAL', otherSource: null },
        { target: 'mismatch', source: '/a', transform: 'DIFFERENT_TEXT', otherSource: '/b' },
      ],
      csvMapping: [
        { target: 'amount', source: 'Total', transform: 'DECIMAL', otherSource: null },
        { target: 'mismatch', source: 'A', transform: 'DIFFERENT_TEXT', otherSource: 'B' },
      ],
      rules: [
        {
          id: 'large',
          name: 'Large payment',
          description: 'Preserve rule desc',
          enabled: true,
          logic: 'AND',
          conditions: [{ field: 'amount', operator: 'GTE', value: 800000 }],
        },
        {
          id: 'secondary-disabled',
          name: 'Disabled check',
          description: null,
          enabled: false,
          logic: 'OR',
          conditions: [{ field: 'mismatch', operator: 'EQ', value: true }],
        },
      ],
    },
  };
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chỉnh sửa bản nháp'))[0].props.onClick();
  tree = await settle();

  // Trigger dirty cancel warning first
  const editInputs = findNodes(tree, (n) => n.type === 'input');
  const amountValInput = editInputs.find((i) => i.props.value === '800000');
  amountValInput.props.onChange({ target: { value: '900000' } });
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Bạn có thay đổi chưa lưu/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tiếp tục chỉnh sửa'))[0].props.onClick();
  tree = await settle();

  // Save with 409 conflict -> keeps draft open, does NOT auto-retry PUT, offers Reload
  saveMode = 'conflict';
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = await settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận lưu'))[0].props.onClick();
  tree = await settle();
  assert.equal(putCalls.length, 2);
  assert.equal(putCalls[1].version, 3);
  assert.equal(putCalls[1].definition.jsonMapping[1].otherSource, '/b');
  assert.equal(putCalls[1].definition.csvMapping[1].otherSource, 'B');
  assert.equal(putCalls[1].definition.fields[0].description, 'Preserve field desc');
  assert.equal(putCalls[1].definition.rules[0].description, 'Preserve rule desc');
  assert.equal(putCalls[1].definition.rules[1].enabled, false);
  assert.strictEqual(putCalls[1].definition.rules[1].conditions[0].value, true);
  assert.match(collectText(tree), /409/);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải bản mới nhất')).length, 1);

  // 5) Lost assignment (404 Workspace not found) must NOT show Create button
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải bản mới nhất'))[0].props.onClick();
  specMode = 'denied';
  draftMode = 'denied';
  tree = await settle();
  assert.match(collectText(tree), /chưa được phân công/);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tạo bản nháp')).length, 0);
});
