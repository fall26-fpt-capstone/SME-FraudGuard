const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const moduleCache = new Map();

function resolveTsModulePath(fromDir, spec) {
  const base = spec.startsWith('@/')
    ? path.join(ROOT, 'src', spec.slice(2))
    : path.resolve(fromDir, spec);
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  throw new Error(`Cannot resolve module "${spec}" from "${fromDir}"`);
}

function load(relative, imports = {}) {
  const filename = path.isAbsolute(relative) ? relative : path.join(ROOT, relative);
  const hasOverrides = Object.keys(imports).length > 0;
  if (!hasOverrides && moduleCache.has(filename)) {
    return moduleCache.get(filename);
  }
  const source = fs.readFileSync(filename, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  if (!hasOverrides) {
    moduleCache.set(filename, mod.exports);
  }
  const localRequire = (spec) => {
    if (spec in imports) return imports[spec];
    if (spec.endsWith('.css')) {
      return new Proxy(
        {},
        {
          get: (_, prop) =>
            prop === '__esModule' || prop === 'then' || typeof prop === 'symbol'
              ? undefined
              : String(prop),
        }
      );
    }
    if (spec === 'lucide-react' || spec === 'recharts') {
      return new Proxy({}, { get: () => () => null });
    }
    if (spec.startsWith('@/') || spec.startsWith('.')) {
      return load(resolveTsModulePath(path.dirname(filename), spec), imports);
    }
    return require(spec);
  };

  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`,
    { filename }
  );
  fn(mod.exports, localRequire, mod, filename, path.dirname(filename));
  if (!hasOverrides) {
    moduleCache.set(filename, mod.exports);
  }
  return mod.exports;
}

function makeUnsignedTestJwt(accountId, sessionId, expiresAtEpochSeconds) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: 'fraudguard-service',
      aud: ['fraudguard-api'],
      sub: accountId,
      jti: sessionId,
      iat: expiresAtEpochSeconds - 900,
      exp: expiresAtEpochSeconds,
    })
  ).toString('base64url');
  return `${header}.${payload}.test-signature`;
}

/**
 * Contract-accurate local HTTP test double matching Spring Boot 3.3.5 +
 * WorkspaceController / WorkspaceServiceImpl.specification:
 * By default, 404 responses replicate Spring Boot BasicErrorController's actual
 * wire payload ({ timestamp, status: 404, error: 'Not Found', path }) where
 * ResponseStatusException reason strings are NOT sent to the client.
 */
async function startContractWorkspaceSpecificationUpstream({
  workspaces = [],
  specificationsByWorkspaceId = {},
  accounts = [],
  expose404ReasonInProblemDetail = false,
} = {}) {
  const store = new Map(workspaces.map((w) => [w.id, { ...w }]));
  const specStore = new Map(
    Object.entries(specificationsByWorkspaceId).map(([k, v]) => [k, { ...v }])
  );
  const accountMap = new Map(accounts.map((a) => [a.token, a]));
  const receivedRequests = [];
  let nextForcedSpecResponse = null;

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ALLOWED_METADATA_KEYS = new Set([
    'version',
    'enterpriseName',
    'contactName',
    'contactEmail',
    'contactPhone',
  ]);

  const sendNotFound = (res, pathname, reason) => {
    if (expose404ReasonInProblemDetail) {
      res.writeHead(404, { 'Content-Type': 'application/problem+json' });
      res.end(JSON.stringify({ status: 404, detail: reason }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        timestamp: '2026-11-29T01:45:00.000+00:00',
        status: 404,
        error: 'Not Found',
        path: pathname,
      })
    );
  };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const parsedUrl = new URL(req.url, 'http://127.0.0.1');
      let parsedBody = null;
      if (rawBody) {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ status: 400, detail: 'Malformed JSON' }));
          return;
        }
      }

      receivedRequests.push({
        method: req.method,
        pathname: parsedUrl.pathname,
        search: parsedUrl.search,
        authHeader: req.headers['authorization'] ?? null,
        body: parsedBody,
      });

      const auth = req.headers['authorization'] || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      const actor = accountMap.get(token);
      if (!actor || actor.expired) {
        res.writeHead(401, { 'WWW-Authenticate': 'Bearer error="invalid_token"' });
        res.end();
        return;
      }

      if (actor.mustChangePassword) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
        return;
      }

      if (req.method === 'GET' && parsedUrl.pathname === '/api/v1/workspaces') {
        if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
          return;
        }
        const page = Number(parsedUrl.searchParams.get('page') ?? '0');
        const size = Number(parsedUrl.searchParams.get('size') ?? '20');
        const needle = (parsedUrl.searchParams.get('search') ?? '').trim().toLowerCase();
        const sorted = Array.from(store.values()).sort((a, b) =>
          a.enterpriseName < b.enterpriseName ? -1 : a.enterpriseName > b.enterpriseName ? 1 : 0
        );
        const filtered = sorted.filter(
          (w) =>
            !needle ||
            w.enterpriseName.toLowerCase().includes(needle) ||
            w.workspaceKey.toLowerCase().includes(needle)
        );
        const totalElements = filtered.length;
        const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
        const items = filtered.slice(page * size, page * size + size);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ items, page, size, totalElements, totalPages }));
        return;
      }

      if (parsedUrl.pathname.startsWith('/api/v1/workspaces/')) {
        const suffix = parsedUrl.pathname.slice('/api/v1/workspaces/'.length);
        let rawId = suffix;
        let subRoute = '';
        if (suffix.endsWith('/specification')) {
          rawId = suffix.slice(0, -'/specification'.length);
          subRoute = '/specification';
        }
        rawId = decodeURIComponent(rawId);

        if (!UUID_RE.test(rawId)) {
          res.writeHead(400, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ status: 400, detail: 'Invalid UUID' }));
          return;
        }

        if (subRoute === '/specification') {
          if (req.method !== 'GET') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 405, error: 'Method Not Allowed' }));
            return;
          }
          if (nextForcedSpecResponse) {
            const forced = nextForcedSpecResponse;
            nextForcedSpecResponse = null;
            if (forced.dropSocket) {
              req.socket.destroy();
              return;
            }
            res.writeHead(forced.status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(forced.body));
            return;
          }
          const isPlatform =
            actor.role === 'PLATFORM_ADMIN' || actor.role === 'IMPLEMENTATION_STAFF';
          if (!isPlatform && actor.role !== 'SME_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          if (isPlatform && actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const existingWs = store.get(rawId);
          if (!existingWs) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          if (actor.role === 'SME_ADMIN' && actor.workspaceId !== rawId) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          const spec = specStore.get(rawId);
          if (!spec) {
            sendNotFound(res, parsedUrl.pathname, 'Specification not submitted');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(spec));
          return;
        }

        if (!subRoute && req.method === 'GET') {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const existing = store.get(rawId);
          if (!existing) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(existing));
          return;
        }

        if (!subRoute && req.method === 'PUT') {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          for (const k of Object.keys(parsedBody ?? {})) {
            if (!ALLOWED_METADATA_KEYS.has(k)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Unknown property' }));
              return;
            }
          }
          const existing = store.get(rawId);
          if (!existing) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          if (existing.version !== parsedBody.version) {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 409, error: 'Conflict' }));
            return;
          }
          const updated = {
            ...existing,
            enterpriseName: parsedBody.enterpriseName.trim(),
            contactName: parsedBody.contactName.trim(),
            contactEmail: parsedBody.contactEmail.trim(),
            contactPhone:
              parsedBody.contactPhone == null ? null : parsedBody.contactPhone.trim(),
            version: existing.version + 1,
            updatedAt: new Date(Date.parse(existing.updatedAt) + 60_000).toISOString(),
          };
          store.set(rawId, updated);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(updated));
          return;
        }
      }

      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 405, error: 'Method Not Allowed' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    store,
    specStore,
    receivedRequests,
    forceNextSpecResponse(opts) {
      nextForcedSpecResponse = opts;
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

function makeStatefulHarness() {
  const instances = new Map();
  let activeInstance = null;
  let pendingEffects = [];

  function depsChanged(prev, next) {
    if (!prev || !next) return true;
    if (prev.length !== next.length) return true;
    for (let i = 0; i < prev.length; i += 1) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  }

  function getInstance(id) {
    if (!instances.has(id)) {
      instances.set(id, {
        states: [],
        refs: [],
        memos: [],
        effectDeps: [],
        cleanups: [],
        sIdx: 0,
        rIdx: 0,
        mIdx: 0,
        eIdx: 0,
      });
    }
    return instances.get(id);
  }

  const mockReact = {
    ...React,
    useState(init) {
      const inst = activeInstance;
      const i = inst.sIdx++;
      if (!(i in inst.states)) {
        inst.states[i] = typeof init === 'function' ? init() : init;
      }
      return [
        inst.states[i],
        (next) => {
          inst.states[i] = typeof next === 'function' ? next(inst.states[i]) : next;
        },
      ];
    },
    useRef(init) {
      const inst = activeInstance;
      const i = inst.rIdx++;
      if (!(i in inst.refs)) {
        inst.refs[i] = { current: init };
      }
      return inst.refs[i];
    },
    useMemo(fn, deps) {
      const inst = activeInstance;
      const i = inst.mIdx++;
      if (!(i in inst.memos) || depsChanged(inst.memos[i].deps, deps)) {
        inst.memos[i] = { value: fn(), deps };
      }
      return inst.memos[i].value;
    },
    useCallback(fn, deps) {
      return mockReact.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const inst = activeInstance;
      const i = inst.eIdx++;
      if (!(i in inst.effectDeps) || depsChanged(inst.effectDeps[i], deps)) {
        inst.effectDeps[i] = deps;
        pendingEffects.push({ inst, idx: i, fn });
      }
    },
  };

  function expandTree(node, pathKey, seenPaths) {
    if (node === null || node === undefined || typeof node === 'boolean') {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) =>
        expandTree(child, `${pathKey}[${child?.key ?? idx}]`, seenPaths)
      );
    }
    if (typeof node !== 'object') {
      return node;
    }
    if (typeof node.type === 'function') {
      const compName = node.type.displayName || node.type.name || 'Anon';
      const instKey = `${pathKey}/${compName}`;
      seenPaths.add(instKey);
      const prevInst = activeInstance;
      const inst = getInstance(instKey);
      inst.sIdx = 0;
      inst.rIdx = 0;
      inst.mIdx = 0;
      inst.eIdx = 0;
      activeInstance = inst;
      let rendered;
      try {
        rendered = node.type(node.props || {});
      } finally {
        activeInstance = prevInst;
      }
      return expandTree(rendered, instKey, seenPaths);
    }
    if (node.props && 'children' in node.props) {
      if (Array.isArray(node.props.children)) {
        const expandedChildren = node.props.children.map((c, idx) =>
          expandTree(c, `${pathKey}.${String(node.type)}[${c?.key ?? idx}]`, seenPaths)
        );
        return React.cloneElement(node, node.props, ...expandedChildren);
      }
      const expandedChild = expandTree(
        node.props.children,
        `${pathKey}.${String(node.type)}[0]`,
        seenPaths
      );
      return React.cloneElement(node, node.props, expandedChild);
    }
    return node;
  }

  return {
    mockReact,
    render(renderFn) {
      let tree;
      let safety = 0;
      do {
        pendingEffects = [];
        const seenPaths = new Set(['root']);
        const rootInst = getInstance('root');
        rootInst.sIdx = 0;
        rootInst.rIdx = 0;
        rootInst.mIdx = 0;
        rootInst.eIdx = 0;
        activeInstance = rootInst;
        let rawTree;
        try {
          rawTree = renderFn();
        } finally {
          activeInstance = null;
        }
        tree = expandTree(rawTree, 'root', seenPaths);

        for (const [key, inst] of instances.entries()) {
          if (!seenPaths.has(key)) {
            for (const cleanup of inst.cleanups) {
              if (typeof cleanup === 'function') cleanup();
            }
            instances.delete(key);
          }
        }

        const toRun = [...pendingEffects];
        pendingEffects = [];
        for (const eff of toRun) {
          if (typeof eff.inst.cleanups[eff.idx] === 'function') {
            eff.inst.cleanups[eff.idx]();
          }
          eff.inst.cleanups[eff.idx] = eff.fn();
        }
        safety += 1;
      } while (pendingEffects.length > 0 && safety < 10);
      return tree;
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

function findNodes(node, pred, out = []) {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) findNodes(child, pred, out);
    return out;
  }
  if (typeof node === 'object') {
    if (pred(node)) out.push(node);
    if (node.props?.children) findNodes(node.props.children, pred, out);
  }
  return out;
}

function renderRawHtml(node) {
  if (!node || typeof node !== 'object') return String(node ?? '');
  return renderToStaticMarkup(node);
}

function renderDecodedHtml(node) {
  return renderRawHtml(node)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

test('BFF GET /api/workspaces/[id]/specification: validates UUID, forwards Bearer cookie, verifies workspaceId match, strips extra fields, and maps 400/401/403/404/502/503', async () => {
  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = '99999999-1111-4111-8111-111111111111';
  const operatorId = '77777777-1111-4111-8111-111111111111';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const operatorToken = makeUnsignedTestJwt(operatorId, crypto.randomUUID(), expSec);
  const expiredToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);

  const wsWithSpecId = '11111111-1111-4111-8111-111111111111';
  const wsWithoutSpecId = '22222222-2222-4222-8222-222222222222';
  const missingWsId = '33333333-3333-4333-8333-333333333333';

  const upstream = await startContractWorkspaceSpecificationUpstream({
    workspaces: [
      {
        id: wsWithSpecId,
        workspaceKey: 'alpha-co',
        enterpriseName: 'Alpha Commerce',
        contactName: 'Liên hệ A',
        contactEmail: 'a@alpha.vn',
        contactPhone: null,
        version: 2,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T08:00:00Z',
      },
      {
        id: wsWithoutSpecId,
        workspaceKey: 'beta-co',
        enterpriseName: 'Beta Logistics',
        contactName: 'Liên hệ B',
        contactEmail: 'b@beta.vn',
        contactPhone: null,
        version: 0,
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-11-28T08:30:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsWithSpecId]: {
        workspaceId: wsWithSpecId,
        businessSpecification: 'Dòng 1: Đối soát COD.\nDòng 2: Ngưỡng giá trị đơn > 20.000.000 VND.',
        fieldDescriptions: 'orderId: mã đơn\namount: giá trị thanh toán',
        knownAnomalyConditions: null,
        version: 0,
        updatedAt: '2026-11-29T01:30:00Z',
        internalSecret: 'must-never-leak-to-client',
      },
    },
    accounts: [
      {
        token: adminToken,
        accountId: adminId,
        role: 'PLATFORM_ADMIN',
        workspaceId: null,
        mustChangePassword: false,
      },
      {
        token: operatorToken,
        accountId: operatorId,
        role: 'OPERATOR',
        workspaceId: wsWithSpecId,
        mustChangePassword: false,
      },
      {
        token: expiredToken,
        accountId: adminId,
        role: 'PLATFORM_ADMIN',
        workspaceId: null,
        mustChangePassword: false,
        expired: true,
      },
    ],
  });

  try {
    const {
      classifyWorkspaceSpecificationNotFound,
      buildWorkspaceSpecificationUpstreamPath,
      parseWorkspaceSpecificationPayload,
      handleWorkspaceSpecificationBridgeRequest,
    } = load('src/services/workspaces.ts');

    // Unit checks on 404 classification
    assert.equal(classifyWorkspaceSpecificationNotFound(undefined), 'AMBIGUOUS');
    assert.equal(classifyWorkspaceSpecificationNotFound('Not Found'), 'AMBIGUOUS');
    assert.equal(
      classifyWorkspaceSpecificationNotFound('Specification not submitted'),
      'NOT_SUBMITTED'
    );
    assert.equal(
      classifyWorkspaceSpecificationNotFound('Workspace not found'),
      'WORKSPACE_NOT_FOUND'
    );

    assert.equal(
      buildWorkspaceSpecificationUpstreamPath(wsWithSpecId),
      `/api/v1/workspaces/${wsWithSpecId}/specification`
    );

    // Rejects mismatched workspaceId in payload
    assert.equal(
      parseWorkspaceSpecificationPayload(
        {
          workspaceId: wsWithoutSpecId,
          businessSpecification: 'Spec',
          fieldDescriptions: null,
          knownAnomalyConditions: null,
          version: 0,
          updatedAt: '2026-11-29T01:30:00Z',
        },
        wsWithSpecId
      ),
      null
    );

    const env = { FRAUDGUARD_BACKEND_URL: upstream.baseUrl, NODE_ENV: 'development' };
    const adminCookie = `fg_access_token=${encodeURIComponent(adminToken)}`;
    const makeGetHeaders = (cookie = adminCookie, extra = {}) => {
      const h = new Headers({
        host: 'localhost:3000',
        'sec-fetch-site': 'same-origin',
        ...extra,
      });
      if (cookie) h.set('cookie', cookie);
      return h;
    };

    // Reject non-GET method and non-UUID workspaceKey before hitting upstream
    const wrongMethod = await handleWorkspaceSpecificationBridgeRequest({
      method: 'POST',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(wrongMethod.status, 405);

    const keyInsteadOfUuid = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: 'alpha-co',
      requestUrl: 'http://localhost:3000/api/workspaces/alpha-co/specification',
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(keyInsteadOfUuid.status, 400);
    assert.equal(keyInsteadOfUuid.body.errorCode, 'VALIDATION_ERROR');
    assert.equal(upstream.receivedRequests.length, 0);

    // 401 without cookie
    const unauth = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(''),
      env,
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.errorCode, 'UNAUTHENTICATED');

    // 401 SESSION_EXPIRED + Set-Cookie clear
    const expired = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(`fg_access_token=${encodeURIComponent(expiredToken)}`),
      env,
    });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.errorCode, 'SESSION_EXPIRED');
    assert.match(expired.setCookie, /Max-Age=0/);

    // 403 FORBIDDEN for disallowed role
    const forbidden = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(`fg_access_token=${encodeURIComponent(operatorToken)}`),
      env,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.errorCode, 'FORBIDDEN');

    // 200 OK strips unknown fields, keeps multiline text, version=0, and null optional field
    const okRes = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.body, {
      workspaceId: wsWithSpecId,
      businessSpecification:
        'Dòng 1: Đối soát COD.\nDòng 2: Ngưỡng giá trị đơn > 20.000.000 VND.',
      fieldDescriptions: 'orderId: mã đơn\namount: giá trị thanh toán',
      knownAnomalyConditions: null,
      version: 0,
      updatedAt: '2026-11-29T01:30:00Z',
    });
    assert.equal(JSON.stringify(okRes.body).includes('internalSecret'), false);
    assert.equal(JSON.stringify(okRes.body).includes(adminToken), false);

    // 502 UPSTREAM_ERROR if upstream returns specification belonging to another workspaceId!
    upstream.forceNextSpecResponse({
      status: 200,
      body: {
        workspaceId: wsWithoutSpecId,
        businessSpecification: 'Wrong tenant spec',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 1,
        updatedAt: '2026-11-29T01:30:00Z',
      },
    });
    const wrongTenantSpec = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(wrongTenantSpec.status, 502);
    assert.equal(wrongTenantSpec.body.errorCode, 'UPSTREAM_ERROR');

    // 404 from real Spring Boot BasicErrorController ({ status: 404, error: "Not Found" })
    const notSubmittedGeneric = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: wsWithoutSpecId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsWithoutSpecId}/specification`,
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(notSubmittedGeneric.status, 404);
    assert.equal(notSubmittedGeneric.body.errorCode, 'NOT_FOUND');
    assert.equal(
      classifyWorkspaceSpecificationNotFound(notSubmittedGeneric.body.detail),
      'AMBIGUOUS'
    );

    const missingWsGeneric = await handleWorkspaceSpecificationBridgeRequest({
      method: 'GET',
      workspaceId: missingWsId,
      requestUrl: `http://localhost:3000/api/workspaces/${missingWsId}/specification`,
      headers: makeGetHeaders(),
      env,
    });
    assert.equal(missingWsGeneric.status, 404);
    assert.equal(missingWsGeneric.body.errorCode, 'NOT_FOUND');

    // Verify Next.js route wrapper sets Cache-Control: no-store and Vary: Cookie
    const prevBase = process.env.FRAUDGUARD_BACKEND_URL;
    process.env.FRAUDGUARD_BACKEND_URL = upstream.baseUrl;
    try {
      const routeMod = load('src/app/api/workspaces/[id]/specification/route.ts');
      const routeRes = await routeMod.GET(
        new Request(
          `http://localhost:3000/api/workspaces/${wsWithSpecId}/specification`,
          {
            method: 'GET',
            headers: makeGetHeaders(),
          }
        ),
        { params: Promise.resolve({ id: wsWithSpecId }) }
      );
      assert.equal(routeRes.status, 200);
      assert.match(routeRes.headers.get('cache-control') || '', /no-store/);
      assert.equal(routeRes.headers.get('vary'), 'Cookie');
    } finally {
      if (prevBase === undefined) {
        delete process.env.FRAUDGUARD_BACKEND_URL;
      } else {
        process.env.FRAUDGUARD_BACKEND_URL = prevBase;
      }
    }
  } finally {
    await upstream.close();
  }
});

test('Modal flow (VI & EN): lazy-loads specification on click using exact UUID, renders multiline plain text & empty optional fields, returns to detail info, and keeps enterprise version isolated from specification version on subsequent Edit', async () => {
  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = '99999999-2222-4222-8222-222222222222';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const adminCookie = `fg_access_token=${encodeURIComponent(adminToken)}`;

  const wsId = 'aaaaaaaa-1111-4111-8111-111111111111';
  const multilineBusinessSpec =
    '1. Giao dịch thanh toán trực tuyến B2B.\n2. Kiểm tra hạn mức <script>alert("xss")</script> & <b>đối tác mới</b>.\n3. Đối soát hoàn tiền trong 24 giờ.';
  const multilineFieldDesc =
    'transactionId: Mã giao dịch duy nhất\ncustomerCode: Mã khách hàng doanh nghiệp\namountVnd: Số tiền giao dịch (VND)';

  const upstream = await startContractWorkspaceSpecificationUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'acme-commerce',
        enterpriseName: 'Acme Commerce VN',
        contactName: 'Nguyễn Minh An',
        contactEmail: 'an@acme.vn',
        contactPhone: '0901234567',
        version: 2, // Enterprise metadata version = 2
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T08:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsId]: {
        workspaceId: wsId,
        businessSpecification: multilineBusinessSpec,
        fieldDescriptions: multilineFieldDesc,
        knownAnomalyConditions: null, // Optional empty field!
        version: 9, // Independent specification version = 9 (must NOT overwrite workspace version 2!)
        updatedAt: '2026-11-29T01:15:00Z',
      },
    },
    accounts: [
      {
        token: adminToken,
        accountId: adminId,
        role: 'PLATFORM_ADMIN',
        workspaceId: null,
        mustChangePassword: false,
      },
    ],
  });

  const harness = makeStatefulHarness();
  try {
    const { translations } = load('src/config/translations.ts');
    const {
      handleWorkspaceListBridgeRequest,
      handleWorkspaceDetailBridgeRequest,
      handleWorkspaceSpecificationBridgeRequest,
      handleWorkspaceUpdateBridgeRequest,
      fetchWorkspacePage,
      fetchWorkspaceDetail,
      fetchWorkspaceSpecification,
      updateWorkspaceMetadata,
    } = load('src/services/workspaces.ts');

    const env = { FRAUDGUARD_BACKEND_URL: upstream.baseUrl, NODE_ENV: 'development' };
    const pendingBff = [];
    const flushAll = async () => {
      for (let i = 0; i < 6; i += 1) {
        while (pendingBff.length > 0) {
          const batch = pendingBff.splice(0);
          await Promise.allSettled(batch);
        }
        await new Promise((r) => setImmediate(r));
      }
    };

    const bridgeFetch = (url, init = {}) => {
      const p = (async () => {
        const fullUrl = new URL(url, 'http://localhost:3000').toString();
        const parsed = new URL(fullUrl);
        const method = init.method || 'GET';
        const headers = new Headers({
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: adminCookie,
          'sec-fetch-site': 'same-origin',
          ...(init.headers || {}),
        });
        let result;
        if (parsed.pathname === '/api/workspaces') {
          result = await handleWorkspaceListBridgeRequest({
            method,
            requestUrl: fullUrl,
            headers,
            env,
          });
        } else if (parsed.pathname.startsWith('/api/workspaces/')) {
          const suffix = parsed.pathname.slice('/api/workspaces/'.length);
          if (suffix.endsWith('/specification')) {
            result = await handleWorkspaceSpecificationBridgeRequest({
              method,
              workspaceId: decodeURIComponent(suffix.slice(0, -'/specification'.length)),
              requestUrl: fullUrl,
              headers,
              env,
            });
          } else {
            const wsUuid = decodeURIComponent(suffix);
            if (method === 'PUT') {
              result = await handleWorkspaceUpdateBridgeRequest({
                method: 'PUT',
                workspaceId: wsUuid,
                requestUrl: fullUrl,
                headers,
                readBodyText: async () => String(init.body ?? ''),
                env,
              });
            } else {
              result = await handleWorkspaceDetailBridgeRequest({
                method: 'GET',
                workspaceId: wsUuid,
                requestUrl: fullUrl,
                headers,
                env,
              });
            }
          }
        } else {
          throw new Error(`Unexpected URL ${url}`);
        }
        return new Response(JSON.stringify(result.body), {
          status: result.status,
          headers: { 'Content-Type': 'application/json' },
        });
      })();
      pendingBff.push(p);
      return p;
    };

    let currentLang = 'vi';
    const { PlatformWorkspaceListView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: currentLang,
            t: translations[currentLang],
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': {
          useDialogFocus: () => ({ current: null }),
        },
      }
    );

    const renderView = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          loadPage: (q, opts) => fetchWorkspacePage(q, { ...opts, fetchImpl: bridgeFetch }),
          loadDetail: (id, opts) => fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridgeFetch }),
          loadSpecification: (id, opts) =>
            fetchWorkspaceSpecification(id, { ...opts, fetchImpl: bridgeFetch }),
          saveMetadata: (id, payload, opts) =>
            updateWorkspaceMetadata(id, payload, { ...opts, fetchImpl: bridgeFetch }),
          searchDebounceMs: 0,
        })
      );

    // 1) Load list, apply search filter 'acme', open detail modal
    let tree = renderView();
    await flushAll();
    tree = renderView();

    const searchInput = findNodes(
      tree,
      (n) => n.type === 'input' && n.props.name === 'workspaceSearch'
    )[0];
    searchInput.props.onChange({ target: { value: 'acme' } });
    tree = renderView();
    await flushAll();
    tree = renderView();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    // Lazy loading check: 0 specification requests before clicking "Đặc tả nghiệp vụ"!
    assert.equal(
      upstream.receivedRequests.filter((r) => r.pathname.endsWith('/specification')).length,
      0,
      'Specification must NOT be fetched until user opens Đặc tả nghiệp vụ'
    );

    // 2) Click "Đặc tả nghiệp vụ" inside the action group alongside Nhân sự phụ trách and Lịch sử
    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const openSpecBtn = findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Đặc tả nghiệp vụ')
    )[0];
    assert.ok(openSpecBtn);
    openSpecBtn.props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    const specReqs = upstream.receivedRequests.filter((r) =>
      r.pathname.endsWith('/specification')
    );
    assert.equal(specReqs.length, 1);
    assert.equal(specReqs[0].method, 'GET');
    assert.equal(specReqs[0].pathname, `/api/v1/workspaces/${wsId}/specification`);

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const rawSpecHtml = renderRawHtml(dialog);
    const decodedSpecHtml = renderDecodedHtml(dialog);

    // Labels in VI
    assert.equal(decodedSpecHtml.includes('Nội dung đặc tả nghiệp vụ'), true);
    assert.equal(decodedSpecHtml.includes('Mô tả các trường dữ liệu'), true);
    assert.equal(decodedSpecHtml.includes('Điều kiện bất thường đã biết'), true);
    assert.equal(decodedSpecHtml.includes('Cập nhật lần cuối'), true);

    // Multiline text preserved inside .workspaceSpecContent & HTML tags escaped as plain text!
    const specContentParas = findNodes(
      dialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    );
    assert.equal(specContentParas.length, 2);
    assert.equal(specContentParas[0].props.children, multilineBusinessSpec);
    assert.equal(specContentParas[1].props.children, multilineFieldDesc);
    assert.equal(
      rawSpecHtml.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'),
      true,
      'User-entered HTML/script tags must be escaped as plain text'
    );
    assert.equal(rawSpecHtml.includes('<script>'), false);

    // Empty optional field knownAnomalyConditions uses dashboard emptyValue ("-")
    const mutedEmptyNodes = findNodes(
      dialog,
      (n) => n.type === 'span' && n.props.className === 'muted' && n.props.children === '-'
    );
    assert.equal(mutedEmptyNodes.length, 1);

    // Verify EN labels as well
    currentLang = 'en';
    tree = renderView();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const enHtml = renderDecodedHtml(dialog);
    assert.equal(enHtml.includes('Business specification content'), true);
    assert.equal(enHtml.includes('Data field descriptions'), true);
    assert.equal(enHtml.includes('Known anomaly conditions'), true);
    assert.equal(enHtml.includes('Last updated'), true);
    currentLang = 'vi';
    tree = renderView();

    // 3) Click "Quay lại thông tin doanh nghiệp" -> keeps exact enterprise & outer search filter!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const returnedDetailHtml = renderDecodedHtml(dialog);
    assert.equal(returnedDetailHtml.includes('Acme Commerce VN'), true);
    assert.equal(returnedDetailHtml.includes('acme-commerce'), true);
    assert.equal(returnedDetailHtml.includes('Nguyễn Minh An'), true);

    // 4) Click "Chỉnh sửa" -> edit phone -> Save -> PUT MUST send enterprise version=2 (NOT spec version=9!)
    findNodes(
      dialog,
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const phoneInput = findNodes(
      dialog,
      (n) => n.type === 'input' && n.props.name === 'contactPhone'
    )[0];
    phoneInput.props.onChange({ target: { value: '0909888777' } });
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({
      preventDefault() {},
    });
    tree = renderView();
    {
      const cDialog = findNodes(
        tree,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title'
      )[0];
      if (cDialog) {
        findNodes(cDialog, (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Lưu thay đổi'))[0].props.onClick();
        tree = renderView();
      }
    }
    await flushAll();
    tree = renderView();

    const putReqs = upstream.receivedRequests.filter((r) => r.method === 'PUT');
    assert.equal(putReqs.length, 1);
    assert.equal(
      putReqs[0].body.version,
      2,
      'Specification version (9) must NEVER overwrite workspace metadata version (2)'
    );
    assert.equal(putReqs[0].body.contactPhone, '0909888777');

    // Outer search filter remained intact
    const afterSearchInput = findNodes(
      tree,
      (n) => n.type === 'input' && n.props.name === 'workspaceSearch'
    )[0];
    assert.equal(afterSearchInput.props.value, 'acme');
  } finally {
    harness.unmount();
    await upstream.close();
  }
});

test('Edge states & races: generic 404 vs explicit Not Submitted 404, 403 forbidden, disconnect + Retry, stale content cleared on every state change, Workspace A -> B late response isolation, 401 redirect, and static audit', async () => {
  const { translations } = load('src/config/translations.ts');
  const { WorkspaceServiceError } = load('src/services/workspaces.ts');
  const harness = makeStatefulHarness();

  const wsAId = 'aaaaaaaa-8888-4888-8888-000000000001';
  const wsBId = 'aaaaaaaa-8888-4888-8888-000000000002';

  const wsADetail = {
    id: wsAId,
    workspaceKey: 'ws-alpha',
    enterpriseName: 'Doanh nghiệp Alpha',
    contactName: 'Liên hệ A',
    contactEmail: 'a@alpha.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };
  const wsBDetail = {
    id: wsBId,
    workspaceKey: 'ws-beta',
    enterpriseName: 'Doanh nghiệp Beta',
    contactName: 'Liên hệ B',
    contactEmail: 'b@beta.vn',
    contactPhone: null,
    version: 0,
    createdAt: '2026-10-02T00:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };

  const STALE_MARKER = 'NOI_DUNG_DAC_TA_CU_PHAI_XOA';
  let specHandler = null;
  let sessionExpiredCount = 0;

  try {
    const { PlatformWorkspaceListView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': {
          useDialogFocus: () => ({ current: null }),
        },
      }
    );

    const renderView = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          onSessionExpired: () => {
            sessionExpiredCount += 1;
          },
          loadPage: async () => ({
            items: [{ ...wsADetail }, { ...wsBDetail }],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === wsAId ? { ...wsADetail } : { ...wsBDetail }),
          loadSpecification: (id, opts) => specHandler(id, opts),
          searchDebounceMs: 0,
        })
      );

    let tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Open Workspace A -> Đặc tả nghiệp vụ -> succeeds with STALE_MARKER
    specHandler = async () => ({
      workspaceId: wsAId,
      businessSpecification: STALE_MARKER,
      fieldDescriptions: '   ', // whitespace-only optional field -> treated as empty "-"
      knownAnomalyConditions: '',
      version: 1,
      updatedAt: '2026-11-29T01:00:00Z',
    });

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderDecodedHtml(dialog).includes(STALE_MARKER), true);
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'span' && n.props.className === 'muted' && n.props.children === '-'
      ).length,
      2,
      'Both blank/whitespace optional fields must display emptyValue "-"'
    );

    // 1) Refresh enters loading -> immediately clears STALE_MARKER -> fails with 503 disconnect -> Retry recovers!
    let rejectDisconnect = null;
    specHandler = () =>
      new Promise((_, reject) => {
        rejectDisconnect = reject;
      });

    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const loadingHtml = renderDecodedHtml(dialog);
    assert.equal(loadingHtml.includes('Đang tải đặc tả nghiệp vụ'), true);
    assert.equal(
      loadingHtml.includes(STALE_MARKER),
      false,
      'Loading state must clear previous specification content'
    );

    rejectDisconnect(new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503));
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const errHtml = renderDecodedHtml(dialog);
    assert.equal(errHtml.includes('Không thể tải đặc tả nghiệp vụ'), true);
    assert.equal(errHtml.includes(STALE_MARKER), false);

    // Click Retry ("Thử lại") -> succeeds with fresh content!
    specHandler = async () => ({
      workspaceId: wsAId,
      businessSpecification: 'Nội dung mới sau khi thử lại thành công.',
      fieldDescriptions: null,
      knownAnomalyConditions: 'Giao dịch lặp trong 5 giây',
      version: 2,
      updatedAt: '2026-11-29T02:00:00Z',
    });
    findNodes(
      dialog,
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Thử lại')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      renderDecodedHtml(dialog).includes('Nội dung mới sau khi thử lại thành công.'),
      true
    );

    // 2) Generic 404 (actual Spring Boot HTTP body where detail is 'Not Found') -> honest ambiguous message & clears content!
    specHandler = async () => {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'Not Found');
    };
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const generic404Html = renderDecodedHtml(dialog);
    assert.equal(
      generic404Html.includes('Không tìm thấy đặc tả hoặc doanh nghiệp hiện không còn khả dụng.'),
      true
    );
    assert.equal(
      generic404Html.includes('Nội dung mới sau khi thử lại thành công.'),
      false
    );

    // 3) Explicit "Specification not submitted" 404 signal -> shows "Chưa có đặc tả nghiệp vụ"
    specHandler = async () => {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'Specification not submitted');
    };
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderDecodedHtml(dialog).includes('Chưa có đặc tả nghiệp vụ'), true);

    // 4) 403 FORBIDDEN -> shows lack of permission to view specification
    specHandler = async () => {
      throw new WorkspaceServiceError('FORBIDDEN', 403, 'Forbidden');
    };
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      renderDecodedHtml(dialog).includes('Không có quyền xem đặc tả nghiệp vụ'),
      true
    );

    // 5) Workspace A -> B switch race: slow response from A arrives AFTER opening B -> discarded!
    let resolveSlowSpecA = null;
    specHandler = (id) => {
      if (id === wsAId) {
        return new Promise((resolve) => {
          resolveSlowSpecA = resolve;
        });
      }
      return Promise.resolve({
        workspaceId: wsBId,
        businessSpecification: 'Đặc tả chính xác của Doanh nghiệp Beta.',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 0,
        updatedAt: '2026-11-29T02:10:00Z',
      });
    };

    // Trigger slow load on A
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();

    // Close modal A, open Workspace B -> Đặc tả nghiệp vụ
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.children === 'Đóng'
    )[0].props.onClick();
    tree = renderView();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[1].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Now resolve slow Specification A late!
    resolveSlowSpecA({
      workspaceId: wsAId,
      businessSpecification: 'RÒ RỈ TỪ ALPHA SANG BETA',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 5,
      updatedAt: '2026-11-29T02:15:00Z',
    });
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const wsBHtml = renderDecodedHtml(dialog);
    assert.equal(wsBHtml.includes('Doanh nghiệp Beta'), true);
    assert.equal(wsBHtml.includes('Đặc tả chính xác của Doanh nghiệp Beta.'), true);
    assert.equal(
      wsBHtml.includes('RÒ RỈ TỪ ALPHA SANG BETA'),
      false,
      'Late specification response from Workspace A must never appear in Workspace B'
    );

    // 6) 401 SESSION_EXPIRED triggers redirect and closes modal
    specHandler = async () => {
      throw new WorkspaceServiceError('SESSION_EXPIRED', 401);
    };
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    assert.equal(sessionExpiredCount, 1);
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
  } finally {
    harness.unmount();
  }

  // Static audit: zero em dashes (\u2014), zero demo imports, read-only GET route only
  for (const rel of [
    'src/types/workspace.ts',
    'src/services/workspaces.ts',
    'src/app/api/workspaces/[id]/specification/route.ts',
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
    'src/components/fraudguard-dashboard/SecurityDashboard.module.css',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(src.includes('\u2014'), false, `Unexpected em dash in ${rel}`);
    if (!rel.endsWith('.css')) {
      assert.equal(
        /@\/data\/|useOnboardingWorkflow|workspace-storage|OnboardingEnterpriseListScreen/.test(
          src
        ),
        false,
        `Demo import leaked into ${rel}`
      );
    }
  }
  const specRouteSrc = fs.readFileSync(
    path.join(ROOT, 'src/app/api/workspaces/[id]/specification/route.ts'),
    'utf8'
  );
  assert.equal(
    /export\s+async\s+function\s+GET/.test(specRouteSrc),
    true,
    'Specification BFF route must preserve GET handler'
  );
  assert.equal(
    /export\s+async\s+function\s+POST/.test(specRouteSrc),
    true,
    'Specification BFF route must preserve POST handler'
  );
  assert.equal(
    /export\s+async\s+function\s+PUT/.test(specRouteSrc),
    true,
    'Specification BFF route must preserve PUT handler'
  );
  assert.equal(
    /export\s+async\s+function\s+(PATCH|DELETE)/.test(specRouteSrc),
    false,
    'Specification BFF route must not expose PATCH/DELETE'
  );
});
