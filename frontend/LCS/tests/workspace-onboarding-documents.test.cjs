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

const WS_1 = '11111111-1111-4111-8111-111111111111';
const WS_2 = '22222222-2222-4222-8222-222222222222';
const DOC_1 = '33333333-3333-4333-8333-333333333333';
const USER_1 = '44444444-4444-4444-8444-444444444444';

test('validateWorkspaceDocumentFile enforces BE extensions, name rules, non-empty, and 2 MiB limit', () => {
  const svc = loadLcs('src/services/workspaces.ts');

  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'contract.PDF', size: 1024 }), null);
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'spec.docx', size: svc.MAX_WORKSPACE_DOCUMENT_BYTES }), null);
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'notes.txt', size: 1 }), null);
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'scan.png', size: 512 }), null);
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'photo.jpeg', size: 512 }), null);

  assert.equal(svc.validateWorkspaceDocumentFile({ name: '../policy.txt', size: 10 }), 'INVALID_NAME');
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'a\\b.txt', size: 10 }), 'INVALID_NAME');
  assert.equal(svc.validateWorkspaceDocumentFile({ name: `${'a'.repeat(197)}.txt`, size: 10 }), 'INVALID_NAME');
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'payload.exe', size: 10 }), 'UNSUPPORTED_TYPE');
  assert.equal(svc.validateWorkspaceDocumentFile({ name: 'empty.pdf', size: 0 }), 'EMPTY_FILE');
  assert.equal(
    svc.validateWorkspaceDocumentFile({ name: 'oversized.pdf', size: svc.MAX_WORKSPACE_DOCUMENT_BYTES + 1 }),
    'FILE_TOO_LARGE',
  );
});

test('document bridge handlers enforce auth/CSRF, forward multipart FormData, preserve array list, and stream binary content', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1) List documents returns raw DocumentResponse[] array
  const listCalls = [];
  const listRes = await svc.handleWorkspaceDocumentsListBridgeRequest({
    method: 'GET',
    workspaceId: WS_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_1}/documents?page=0&size=20`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
    }),
    env,
    fetchImpl: async (url, init) => {
      listCalls.push({ url, init });
      return new Response(
        JSON.stringify([
          {
            id: DOC_1,
            fileName: 'onboarding.pdf',
            byteSize: 2048,
            uploadedBy: USER_1,
            uploadedAt: '2026-12-07T02:00:00Z',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(listRes.ok, true);
  assert.equal(listRes.items.length, 1);
  assert.equal(listRes.items[0].fileName, 'onboarding.pdf');
  assert.equal(listCalls[0].url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_1}/documents?page=0&size=20`);

  // 2) Upload forwards multipart FormData without manual Content-Type and preserves 201 + 413
  const form = new FormData();
  form.append('file', new File([new Uint8Array([1, 2, 3])], 'policy.txt', { type: 'text/plain' }));
  let uploadInit;
  const uploadRes = await svc.handleWorkspaceDocumentUploadBridgeRequest({
    method: 'POST',
    workspaceId: WS_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_1}/documents`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
    }),
    readFormData: async () => form,
    env,
    fetchImpl: async (_url, init) => {
      uploadInit = init;
      return new Response(
        JSON.stringify({
          id: DOC_1,
          fileName: 'policy.txt',
          byteSize: 3,
          uploadedBy: USER_1,
          uploadedAt: '2026-12-07T02:05:00Z',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(uploadRes.status, 201);
  assert.equal(uploadRes.body.fileName, 'policy.txt');
  assert.ok(uploadInit.body instanceof FormData);
  assert.equal(uploadInit.headers['Content-Type'], undefined);

  // Oversized > 2 MiB rejects with 413 PAYLOAD_TOO_LARGE
  const bigForm = new FormData();
  bigForm.append('file', new File([new Uint8Array(svc.MAX_WORKSPACE_DOCUMENT_BYTES + 1)], 'huge.pdf'));
  const bigRes = await svc.handleWorkspaceDocumentUploadBridgeRequest({
    method: 'POST',
    workspaceId: WS_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_1}/documents`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
    }),
    readFormData: async () => bigForm,
    env,
  });
  assert.equal(bigRes.status, 413);
  assert.equal(bigRes.body.errorCode, 'PAYLOAD_TOO_LARGE');

  // 3) Download streams exact binary bytes + attachment headers
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x10]);
  const dlRes = await svc.handleWorkspaceDocumentDownloadBridgeRequest({
    method: 'GET',
    workspaceId: WS_1,
    documentId: DOC_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_1}/documents/${DOC_1}/content`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
    }),
    env,
    fetchImpl: async () =>
      new Response(pdfBytes, {
        status: 200,
        headers: {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename=document-${DOC_1}`,
          'x-content-type-options': 'nosniff',
        },
      }),
  });
  assert.equal(dlRes.ok, true);
  assert.deepEqual(Array.from(new Uint8Array(dlRes.bytes)), Array.from(pdfBytes));
  assert.equal(dlRes.contentDisposition, `attachment; filename=document-${DOC_1}`);
  assert.equal(dlRes.contentTypeOptions, 'nosniff');
});

test('WorkspaceDocumentsPanel handles upload, retry on error, binary download, no fabricated totals, and workspace switch isolation', async () => {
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

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceDocumentsPanel.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let currentWs = WS_1;
  let ws1Docs = [];
  let ws1ResolveDelayed;
  let delayWs1Load = false;
  let failNextUpload = true;
  const triggeredDownloads = [];

  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const loadDocuments = async (wsId) => {
    if (wsId === WS_1 && delayWs1Load) {
      return new Promise((resolve) => {
        ws1ResolveDelayed = resolve;
      });
    }
    return wsId === WS_1
      ? ws1Docs
      : [
          {
            id: DOC_1,
            fileName: 'ws2-only.pdf',
            byteSize: 512,
            uploadedBy: USER_1,
            uploadedAt: '2026-12-07T02:10:00Z',
          },
        ];
  };
  const uploadDocument = async (_wsId, file) => {
    if (failNextUpload) {
      failNextUpload = false;
      throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503, 'Storage unavailable');
    }
    const item = {
      id: DOC_1,
      fileName: file.name,
      byteSize: file.size,
      uploadedBy: USER_1,
      uploadedAt: '2026-12-07T02:15:00Z',
    };
    ws1Docs = [item];
    return item;
  };
  const downloadDocument = async (_wsId, _docId, fileName) => ({
    blob: new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46])]),
    fileName,
    contentType: 'application/octet-stream',
  });
  const triggerDownload = (blob, fileName) => {
    triggeredDownloads.push({ size: blob.size, fileName });
  };

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    return mod.WorkspaceDocumentsPanel({
      workspaceId: currentWs,
      onSessionExpired,
      onUnauthenticated,
      loadDocuments,
      uploadDocument,
      downloadDocument,
      triggerDownload,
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

  // 1) Initial empty state + no fabricated total count or total pages
  let tree = await settle();
  let txt = collectText(tree);
  assert.match(txt, /Chưa có tài liệu đính kèm nào/);
  assert.match(txt, /Trang 1/);
  assert.doesNotMatch(txt, /Trang 1 \//);

  // 2) Select file -> upload fails (503) -> shows Retry -> retry succeeds and reloads list
  const fileInput = findNodes(tree, (n) => n.type === 'input' && n.props.type === 'file')[0];
  const sampleFile = new File([new Uint8Array([1, 2, 3, 4])], 'enterprise-spec.pdf', { type: 'application/pdf' });
  fileInput.props.onChange({ target: { files: [sampleFile] } });
  tree = await settle();
  const uploadBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải lên'))[0];
  uploadBtn.props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /Storage unavailable/);

  const retryBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Thử lại')[0];
  retryBtn.props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /Đã tải lên "enterprise-spec\.pdf"/);
  assert.match(txt, /enterprise-spec\.pdf/);

  // 3) Download triggers binary blob download
  const dlBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải xuống'))[0];
  dlBtn.props.onClick();
  tree = await settle();
  assert.deepEqual(triggeredDownloads, [{ size: 4, fileName: 'enterprise-spec.pdf' }]);

  // 4) Switch workspace while WS_1 reload is slow: late WS_1 response must NOT overwrite WS_2
  delayWs1Load = true;
  const refreshBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0];
  refreshBtn.props.onClick();
  tree = rerender();
  while (effects.length > 0) {
    const queued = effects.splice(0);
    for (const fn of queued) fn();
  }

  currentWs = WS_2;
  tree = await settle();
  ws1ResolveDelayed([
    {
      id: DOC_1,
      fileName: 'stale-ws1.pdf',
      byteSize: 100,
      uploadedBy: USER_1,
      uploadedAt: '2026-12-07T02:00:00Z',
    },
  ]);
  await new Promise((r) => setImmediate(r));
  tree = rerender();
  txt = collectText(tree);
  assert.match(txt, /ws2-only\.pdf/);
  assert.doesNotMatch(txt, /stale-ws1\.pdf/);
});

test('fetchWorkspaceDocuments accepts 200 [] and DocumentResponse[] arrays and upload bridge preserves 503 storage detail', async () => {
  const svc = loadLcs('src/services/workspaces.ts');

  const emptyItems = await svc.fetchWorkspaceDocuments(
    WS_1,
    { page: 0, size: 20 },
    {
      fetchImpl: async () =>
        new Response('[]', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    },
  );
  assert.deepEqual(emptyItems, []);

  const filledItems = await svc.fetchWorkspaceDocuments(
    WS_1,
    { page: 0, size: 20 },
    {
      fetchImpl: async () =>
        new Response(
          JSON.stringify([
            {
              id: DOC_1,
              fileName: '86a452fdb4f3a8b1aaeefd4b1e9f3f.jpeg',
              byteSize: 438272,
              uploadedBy: USER_1,
              uploadedAt: '2026-12-07T03:00:00Z',
            },
          ]),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
    },
  );
  assert.equal(filledItems.length, 1);
  assert.equal(filledItems[0].fileName, '86a452fdb4f3a8b1aaeefd4b1e9f3f.jpeg');

  const form = new FormData();
  form.append('file', new File([new Uint8Array([1, 2, 3])], 'sample.jpeg', { type: 'image/jpeg' }));
  const unavailableRes = await svc.handleWorkspaceDocumentUploadBridgeRequest({
    method: 'POST',
    workspaceId: WS_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_1}/documents`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
    }),
    readFormData: async () => form,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          status: 503,
          message: 'Protected storage key is not configured',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(unavailableRes.status, 503);
  assert.equal(unavailableRes.body.errorCode, 'BACKEND_UNAVAILABLE');
  assert.equal(unavailableRes.body.detail, 'Protected storage key is not configured');
});
