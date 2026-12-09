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
    useCallback(fn) {
      return fn;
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

const IMPORT_ID = '11111111-1111-4111-8111-111111111111';
const RELEASE_ID = '22222222-2222-4222-8222-222222222222';
const TX_1 = '33333333-3333-4333-8333-333333333333';

function makeBatch(overrides = {}) {
  return {
    id: IMPORT_ID,
    releaseId: RELEASE_ID,
    status: 'COMPLETED',
    total: 4,
    accepted: 1,
    duplicates: 1,
    errors: 2,
    rows: [
      { row: 1, status: 'PROCESSED', transactionId: TX_1, error: null },
      { row: 2, status: 'DUPLICATE', transactionId: TX_1, error: null },
      { row: 3, status: 'CONFLICT', transactionId: null, error: 'Row did not satisfy the transaction contract' },
      { row: 4, status: 'INVALID', transactionId: null, error: 'Row did not satisfy the transaction contract' },
    ],
    createdAt: '2026-12-07T10:00:00Z',
    completedAt: '2026-12-07T10:00:02Z',
    ...overrides,
  };
}

test('4 import API bridges enforce CSV, multipart Excel, JSON array list, detail, and size limits', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { canAccessView } = loadLcs('src/utils/permissions.ts');
  assert.equal(canAccessView('Operator', 'data-import'), true);
  assert.equal(canAccessView('Investigator', 'data-import'), false);

  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });
  const getHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
  });

  // 1) POST /imports/csv rejects > 262144 chars
  const tooLongCsv = await svc.handleWorkspaceImportCsvBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/imports/csv',
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ csv: 'a'.repeat(262145), idColumn: 'id', timeColumn: 'ts' }),
    backendOrigin: 'http://127.0.0.1:8080',
  });
  assert.equal(tooLongCsv.status, 400);

  // Valid CSV
  const csvRes = await svc.handleWorkspaceImportCsvBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/imports/csv',
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ csv: 'id,ts,amount\ntx1,2026-12-07T10:00:00Z,500', idColumn: 'id', timeColumn: 'ts' }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/imports/csv');
      assert.equal(JSON.parse(init.body).idColumn, 'id');
      return new Response(JSON.stringify(makeBatch()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(csvRes.status, 200);
  assert.equal(csvRes.body.accepted, 1);

  // 2) POST /imports/excel multipart
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'batch.xlsx');
  form.append('idColumn', 'tx_id');
  form.append('timeColumn', 'occurred_at');

  const excelRes = await svc.handleWorkspaceImportExcelBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/imports/excel',
    headers: new Headers({
      cookie: 'fg_access_token=jwt-op',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
    }),
    readFormData: async () => form,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/imports/excel?idColumn=tx_id&timeColumn=occurred_at');
      assert.equal(init.method, 'POST');
      return new Response(JSON.stringify(makeBatch()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(excelRes.status, 200);

  // 3) GET /imports returns JSON array
  const listRes = await svc.handleWorkspaceImportListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/imports?page=0&size=10',
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/imports?page=0&size=10');
      return new Response(JSON.stringify([makeBatch({ rows: [] })]), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(listRes.ok, true);
  assert.equal(listRes.items.length, 1);

  // 4) GET /imports/{id}
  const detailRes = await svc.handleWorkspaceImportDetailBridgeRequest({
    method: 'GET',
    importId: IMPORT_ID,
    requestUrl: `http://localhost:3000/api/imports/${IMPORT_ID}`,
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/imports/${IMPORT_ID}`);
      return new Response(JSON.stringify(makeBatch()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.rows.length, 4);
});

test('import history client accepts arrays and preserves validation, errors, and cancellation', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const controller = new AbortController();
  for (const items of [[], [makeBatch()]]) {
    const result = await svc.fetchWorkspaceImports(1, 10, {
      signal: controller.signal,
      fetchImpl: async (url, init) => {
        assert.equal(url, '/api/imports?page=1&size=10');
        assert.equal(init.credentials, 'same-origin');
        assert.equal(init.cache, 'no-store');
        assert.equal(init.signal, controller.signal);
        return Response.json(items);
      },
    });
    assert.deepEqual(result, items);
  }
  for (const body of [{ items: [] }, [{ id: 'invalid' }]]) {
    await assert.rejects(svc.fetchWorkspaceImports(0, 10, {
      fetchImpl: async () => Response.json(body),
    }), (err) => err.status === 502 && err.message.includes('Invalid import history payload'));
  }
  for (const status of [401, 403, 503]) {
    await assert.rejects(svc.fetchWorkspaceImports(0, 10, {
      fetchImpl: async () => Response.json({ detail: 'History unavailable' }, { status }),
    }), (err) => err.status === status && err.message.includes('History unavailable'));
  }
  const aborted = new DOMException('Cancelled', 'AbortError');
  await assert.rejects(svc.fetchWorkspaceImports(0, 10, {
    fetchImpl: async () => { throw aborted; },
  }), (err) => err === aborted);
  await assert.rejects(svc.fetchWorkspaceImports(-1, 10, {
    fetchImpl: async () => { assert.fail('Invalid pagination must not send a request'); },
  }), (err) => err.status === 400);
});

test('OperatorDataImportView validates columns, confirms import, shows mixed outcomes, avoids auto-retry on network error, and opens detail', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  let harness;
  const { OperatorDataImportView } = loadLcs(
    'src/components/fraudguard-dashboard/OperatorDataImportView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
    },
  );
  harness = createHarness(OperatorDataImportView);

  let csvCalls = 0;
  let failNext = true;
  const props = {
    loadHistory: async () => [makeBatch({ status: 'FAILED', accepted: 1, duplicates: 0, errors: 1, rows: [] })],
    loadDetail: async () => makeBatch(),
    submitCsv: async (payload) => {
      csvCalls += 1;
      if (failNext) {
        failNext = false;
        throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503, 'Timeout');
      }
      assert.equal(payload.idColumn, 'tx_id');
      assert.equal(payload.timeColumn, 'occurred_at');
      return makeBatch();
    },
    submitExcel: async () => makeBatch(),
  };

  harness.render(props);
  let tree = await harness.settle(props);

  // Blank submit shows field errors and 0 POST
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(props);
  assert.match(collectText(tree), /Vui lòng nhập tên cột mã giao dịch/);
  assert.equal(csvCalls, 0);

  // Fill fields -> open confirm -> Cancel sends 0 POST -> Confirm fails once without auto-retry
  findNodes(tree, (n) => n.type === 'input' && n.props.id === 'import-id-column')[0].props.onChange({ target: { value: 'tx_id' } });
  findNodes(tree, (n) => n.type === 'input' && n.props.id === 'import-time-column')[0].props.onChange({ target: { value: 'occurred_at' } });
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.onChange({ target: { value: 'tx_id,occurred_at,amount\ntx1,2026-12-07T10:00:00Z,500' } });
  tree = harness.render(props);

  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = harness.render(props);
  assert.equal(csvCalls, 0);

  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Bắt đầu nhập')[0].props.onClick();
  tree = await harness.settle(props);
  assert.equal(csvCalls, 1);
  assert.match(collectText(tree), /không tự gửi lại POST/);

  // Retry succeeds and shows mixed outcomes
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Bắt đầu nhập')[0].props.onClick();
  tree = await harness.settle(props);
  assert.equal(csvCalls, 2);
  const txt = collectText(tree);
  assert.match(txt, /Tiếp nhận/);
  assert.match(txt, /Trùng lặp/);
  assert.match(txt, /Xung đột dữ liệu/);
  assert.match(txt, /Lỗi dòng/);

  // Open detail modal from history row
  findNodes(tree, (n) => n.props && typeof n.props['aria-label'] === 'string' && n.props['aria-label'].includes('Xem chi tiết lô nhập'))[0].props.onClick();
  tree = await harness.settle(props);
  assert.match(collectText(tree), /Chi tiết lô nhập dữ liệu/);
  assert.match(collectText(tree), /Bản phát hành cấu hình/);
  harness.cleanupAll();
});

test('CSV file reader ignores stale reads (A then B where A finishes after B), handles file.text() errors, and ignores stale reads when user edits textarea', async () => {
  let harness;
  const { OperatorDataImportView } = loadLcs(
    'src/components/fraudguard-dashboard/OperatorDataImportView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
    },
  );
  harness = createHarness(OperatorDataImportView);

  const props = {
    loadHistory: async () => [],
    loadDetail: async () => makeBatch(),
    submitCsv: async () => makeBatch(),
    submitExcel: async () => makeBatch(),
  };

  harness.render(props);
  let tree = await harness.settle(props);

  // 1) Select file A (slow) then file B (fast) -> A resolves after B -> B wins and submit is locked during reading
  let resolveA;
  let resolveB;
  const fileA = {
    name: 'old-a.csv',
    text: () => new Promise((r) => { resolveA = r; }),
  };
  const fileB = {
    name: 'new-b.csv',
    text: () => new Promise((r) => { resolveB = r; }),
  };

  const fileInput = () => findNodes(tree, (n) => n.type === 'input' && n.props.id === 'import-csv-file')[0];
  fileInput().props.onChange({ target: { files: [fileA], value: 'old-a.csv' } });
  tree = harness.render(props);
  assert.match(collectText(tree), /Đang đọc tệp CSV \(old-a\.csv\)/);
  assert.equal(
    findNodes(tree, (n) => n.type === 'button' && n.props.type === 'submit')[0].props.disabled,
    true,
  );

  fileInput().props.onChange({ target: { files: [fileB], value: 'new-b.csv' } });
  tree = harness.render(props);
  resolveB('tx_id,ts,amt\nb1,2026-12-07T10:00:00Z,200');
  tree = await harness.settle(props);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.value, 'tx_id,ts,amt\nb1,2026-12-07T10:00:00Z,200');
  assert.match(collectText(tree), /Tệp đã chọn\s*:\s*new-b\.csv/);

  // Now stale file A finishes -> must be ignored!
  resolveA('tx_id,ts,amt\na1,2026-12-07T10:00:00Z,100');
  tree = await harness.settle(props);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.value, 'tx_id,ts,amt\nb1,2026-12-07T10:00:00Z,200');
  assert.match(collectText(tree), /Tệp đã chọn\s*:\s*new-b\.csv/);

  // 2) file.text() rejects -> shows VI error, clears mismatched file/text, unlocks submit
  const badFile = {
    name: 'broken.csv',
    text: () => Promise.reject(new Error('Read failure')),
  };
  fileInput().props.onChange({ target: { files: [badFile], value: 'broken.csv' } });
  tree = await harness.settle(props);
  assert.match(collectText(tree), /Không thể đọc tệp CSV đã chọn/);
  assert.doesNotMatch(collectText(tree), /Tệp đã chọn\s*:\s*broken\.csv/);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.value, '');

  // 3) User edits textarea while slow file C is still reading -> stale C must be ignored & filename cleared
  let resolveC;
  const fileC = {
    name: 'slow-c.csv',
    text: () => new Promise((r) => { resolveC = r; }),
  };
  fileInput().props.onChange({ target: { files: [fileC], value: 'slow-c.csv' } });
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.onChange({ target: { value: 'manual,csv,content' } });
  tree = harness.render(props);
  resolveC('stale-c-content');
  tree = await harness.settle(props);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea' && n.props.id === 'import-csv-content')[0].props.value, 'manual,csv,content');
  assert.doesNotMatch(collectText(tree), /Tệp đã chọn/);
  harness.cleanupAll();
});
