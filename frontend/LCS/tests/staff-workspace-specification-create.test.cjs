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
 * Contract-accurate HTTP test double mirroring Spring Boot 3.3.5 +
 * WorkspaceController / SpecificationRequest / WorkspaceServiceImpl.createSpecification.
 */
async function startContractSpecificationCreateUpstream({
  workspaces = [],
  specificationsByWorkspaceId = {},
  initialAssignments = [],
  accounts = [],
  expose404ReasonInProblemDetail = false,
} = {}) {
  const store = new Map(workspaces.map((w) => [w.id, { ...w }]));
  const specStore = new Map(
    Object.entries(specificationsByWorkspaceId).map(([k, v]) => [k, { ...v }])
  );
  const activeAssignments = new Set(
    initialAssignments.map(({ workspaceId, staffId }) => `${workspaceId}:${staffId}`)
  );
  const accountMap = new Map(accounts.map((a) => [a.token, { ...a }]));
  const receivedRequests = [];
  const nextForcedResponses = [];

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ALLOWED_SPEC_CREATE_KEYS = new Set([
    'businessSpecification',
    'fieldDescriptions',
    'knownAnomalyConditions',
  ]);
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
        timestamp: '2026-11-29T11:00:00.000+00:00',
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

      if (nextForcedResponses.length > 0) {
        const idx = nextForcedResponses.findIndex(
          (entry) =>
            (!entry.method || entry.method === req.method) &&
            (!entry.pathname || entry.pathname === parsedUrl.pathname)
        );
        if (idx !== -1) {
          const [forced] = nextForcedResponses.splice(idx, 1);
          if (forced.dropSocket) {
            req.socket.destroy();
            return;
          }
          res.writeHead(forced.status, {
            'Content-Type': forced.contentType ?? 'application/problem+json',
          });
          res.end(
            forced.rawBody !== undefined
              ? forced.rawBody
              : JSON.stringify(
                  forced.jsonBody ?? { status: forced.status, detail: forced.detail }
                )
          );
          return;
        }
      }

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

      const isPlatformReader =
        (actor.role === 'PLATFORM_ADMIN' || actor.role === 'IMPLEMENTATION_STAFF') &&
        actor.workspaceId === null;

      if (req.method === 'GET' && parsedUrl.pathname === '/api/v1/workspaces') {
        if (!isPlatformReader) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
          return;
        }
        const page = Number(parsedUrl.searchParams.get('page') ?? '0');
        const size = Number(parsedUrl.searchParams.get('size') ?? '20');
        const needle = (parsedUrl.searchParams.get('search') ?? '').trim().toLowerCase();
        const visible = Array.from(store.values())
          .filter((w) =>
            actor.role === 'PLATFORM_ADMIN'
              ? true
              : activeAssignments.has(`${w.id}:${actor.accountId}`)
          )
          .sort((a, b) =>
            a.enterpriseName < b.enterpriseName ? -1 : a.enterpriseName > b.enterpriseName ? 1 : 0
          );
        const filtered = visible.filter(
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
        const parts = suffix.split('/');
        const rawId = decodeURIComponent(parts[0] ?? '');
        const subParts = parts.slice(1);

        if (!UUID_RE.test(rawId)) {
          res.writeHead(400, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ status: 400, detail: 'Invalid UUID' }));
          return;
        }

        if (
          subParts.length === 2 &&
          subParts[0] === 'staff-assignments' &&
          req.method === 'DELETE'
        ) {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const ws = store.get(rawId);
          if (!ws) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          const staffId = decodeURIComponent(subParts[1]);
          const key = `${rawId}:${staffId}`;
          if (activeAssignments.has(key)) {
            activeAssignments.delete(key);
            ws.version += 1;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              workspaceId: rawId,
              staffId,
              assigned: false,
              workspaceVersion: ws.version,
            })
          );
          return;
        }

        if (subParts.length === 0 && req.method === 'PUT') {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const ws = store.get(rawId);
          if (!ws) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'Invalid body' }));
            return;
          }
          for (const k of Object.keys(parsedBody)) {
            if (!ALLOWED_METADATA_KEYS.has(k)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Unknown property' }));
              return;
            }
          }
          if (parsedBody.version !== ws.version) {
            res.writeHead(409, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 409, detail: 'Record changed; reload before saving' }));
            return;
          }
          const updated = {
            ...ws,
            enterpriseName: String(parsedBody.enterpriseName).trim(),
            contactName: String(parsedBody.contactName).trim(),
            contactEmail: String(parsedBody.contactEmail).trim(),
            contactPhone:
              parsedBody.contactPhone === null
                ? null
                : String(parsedBody.contactPhone).trim() || null,
            version: ws.version + 1,
            updatedAt: '2026-11-29T12:30:00Z',
          };
          store.set(rawId, updated);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(updated));
          return;
        }

        if (subParts.length === 0 && req.method === 'GET') {
          if (!isPlatformReader) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const ws = store.get(rawId);
          const allowed =
            actor.role === 'PLATFORM_ADMIN' ||
            activeAssignments.has(`${rawId}:${actor.accountId}`);
          if (!ws || !allowed) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(ws));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'specification') {
          const canAccessSpecRole =
            isPlatformReader || actor.role === 'SME_ADMIN';
          if (!canAccessSpecRole) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const ws = store.get(rawId);
          const allowed =
            actor.role === 'PLATFORM_ADMIN' ||
            (actor.role === 'IMPLEMENTATION_STAFF' &&
              activeAssignments.has(`${rawId}:${actor.accountId}`)) ||
            (actor.role === 'SME_ADMIN' && actor.workspaceId === rawId);
          if (!ws || !allowed) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }

          if (req.method === 'GET') {
            const spec = specStore.get(rawId);
            if (!spec) {
              sendNotFound(res, parsedUrl.pathname, 'Specification not submitted');
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(spec));
            return;
          }

          if (req.method === 'POST') {
            if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(
                JSON.stringify({
                  status: 400,
                  detail: 'Check required fields and permitted lengths',
                })
              );
              return;
            }
            for (const k of Object.keys(parsedBody)) {
              if (!ALLOWED_SPEC_CREATE_KEYS.has(k)) {
                res.writeHead(400, { 'Content-Type': 'application/problem+json' });
                res.end(JSON.stringify({ status: 400, detail: 'Unknown specification property' }));
                return;
              }
            }
            const biz = parsedBody.businessSpecification;
            const fields = parsedBody.fieldDescriptions;
            const anomalies = parsedBody.knownAnomalyConditions;
            if (
              typeof biz !== 'string' ||
              biz.trim().length === 0 ||
              biz.length > 10000 ||
              (fields !== null &&
                fields !== undefined &&
                (typeof fields !== 'string' || fields.length > 10000)) ||
              (anomalies !== null &&
                anomalies !== undefined &&
                (typeof anomalies !== 'string' || anomalies.length > 10000))
            ) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(
                JSON.stringify({
                  status: 400,
                  detail: 'Check required fields and permitted lengths',
                })
              );
              return;
            }
            if (specStore.has(rawId)) {
              res.writeHead(409, { 'Content-Type': 'application/problem+json' });
              res.end(
                JSON.stringify({
                  status: 409,
                  detail: 'Specification already exists; use the update endpoint',
                })
              );
              return;
            }
            const created = {
              workspaceId: rawId,
              businessSpecification: biz.trim(),
              fieldDescriptions: fields ?? null,
              knownAnomalyConditions: anomalies ?? null,
              version: 0,
              updatedAt: '2026-11-29T11:30:00Z',
            };
            specStore.set(rawId, created);
            res.writeHead(201, {
              'Content-Type': 'application/json',
              Location: `/api/v1/workspaces/${rawId}/specification`,
            });
            res.end(JSON.stringify(created));
            return;
          }
        }
      }

      sendNotFound(res, parsedUrl.pathname, 'Not found');
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    receivedRequests,
    putSeedSpecification(workspaceId, spec) {
      specStore.set(workspaceId, { ...spec });
    },
    revokeAssignment(workspaceId, staffId) {
      activeAssignments.delete(`${workspaceId}:${staffId}`);
    },
    queueForcedResponse(spec) {
      nextForcedResponses.push(spec);
    },
    expireAccount(token) {
      const target = accountMap.get(token);
      if (target) target.expired = true;
    },
    setAccountRole(token, role) {
      const target = accountMap.get(token);
      if (target) target.role = role;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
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
    useMemo(factory, deps) {
      const inst = activeInstance;
      const i = inst.mIdx++;
      if (!inst.memos[i] || depsChanged(inst.memos[i].deps, deps)) {
        inst.memos[i] = { value: factory(), deps };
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
        pendingEffects.push({ inst, i, fn });
      }
    },
  };

  function resolveElementTree(node, pathKey = 'root') {
    if (node === null || node === undefined || typeof node === 'boolean') return node;
    if (typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) {
      return node.map((child, idx) =>
        resolveElementTree(child, `${pathKey}.${child?.key ?? idx}`)
      );
    }
    if (typeof node.type === 'function') {
      const compName = node.type.displayName || node.type.name || 'Anon';
      const instKey = `${pathKey}:${compName}`;
      const prevInst = activeInstance;
      const inst = getInstance(instKey);
      inst.sIdx = 0;
      inst.rIdx = 0;
      inst.mIdx = 0;
      inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prevInst;
      return resolveElementTree(rendered, instKey);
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

function renderNodeHtml(tree) {
  return renderToStaticMarkup(tree)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

function createBffBridgeFetch({ env, cookieToken, workspacesService }) {
  const bffCalls = [];
  const pending = [];

  const fetchImpl = (url, init = {}) => {
    const u = String(url);
    const method = (init.method ?? 'GET').toUpperCase();
    const rawBody = init.body !== undefined ? String(init.body) : '';
    bffCalls.push({ method, url: u, body: rawBody ? JSON.parse(rawBody) : null });

    const p = (async () => {
      const fullUrl = new URL(u, 'http://localhost:3000').toString();
      const parsed = new URL(fullUrl);
      const headers = new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `fg_access_token=${encodeURIComponent(cookieToken())}`,
        'sec-fetch-site': 'same-origin',
        ...(init.headers || {}),
      });

      let result;
      if (parsed.pathname === '/api/workspaces') {
        result = await workspacesService.handleWorkspaceListBridgeRequest({
          method,
          requestUrl: fullUrl,
          headers,
          env,
        });
      } else if (parsed.pathname.startsWith('/api/workspaces/')) {
        const suffix = parsed.pathname.slice('/api/workspaces/'.length);
        if (suffix.endsWith('/specification')) {
          const workspaceId = decodeURIComponent(suffix.slice(0, -'/specification'.length));
          if (method === 'POST') {
            result = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
              method: 'POST',
              workspaceId,
              requestUrl: fullUrl,
              headers,
              readBodyText: async () => rawBody,
              env,
            });
          } else {
            result = await workspacesService.handleWorkspaceSpecificationBridgeRequest({
              method,
              workspaceId,
              requestUrl: fullUrl,
              headers,
              env,
            });
          }
        } else {
          const workspaceId = decodeURIComponent(suffix);
          if (method === 'PUT') {
            result = await workspacesService.handleWorkspaceUpdateBridgeRequest({
              method: 'PUT',
              workspaceId,
              requestUrl: fullUrl,
              headers,
              readBodyText: async () => rawBody,
              env,
            });
          } else {
            result = await workspacesService.handleWorkspaceDetailBridgeRequest({
              method,
              workspaceId,
              requestUrl: fullUrl,
              headers,
              env,
            });
          }
        }
      } else {
        throw new Error(`Unexpected BFF URL ${method} ${u}`);
      }

      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { 'Content-Type': 'application/json' },
      });
    })();

    pending.push(p);
    return p;
  };

  async function flush() {
    for (let i = 0; i < 6; i += 1) {
      while (pending.length > 0) {
        const batch = pending.splice(0, pending.length);
        await Promise.allSettled(batch);
      }
      await new Promise((r) => setImmediate(r));
    }
  }

  return { fetchImpl, bffCalls, flush };
}

test('1. BFF POST /api/workspaces/[id]/specification: bảo vệ CSRF/origin, xác thực cookie, từ chối trường lạ, kiểm tra giới hạn 10.000/10.001 ký tự, giữ xuống dòng và trả 201', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const expSec = Math.floor(Date.now() / 1000) + 900;
  const staffId = '11111111-aaaa-4111-8111-111111111111';
  const operatorId = '22222222-bbbb-4222-8222-222222222222';
  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);
  const operatorToken = makeUnsignedTestJwt(operatorId, crypto.randomUUID(), expSec);
  const expiredToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);

  const wsId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  const otherWsId = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';

  const upstream = await startContractSpecificationCreateUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'alpha-fin',
        enterpriseName: 'Alpha FinTech',
        contactName: 'Liên hệ Alpha',
        contactEmail: 'contact@alpha.vn',
        contactPhone: null,
        version: 3,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T08:00:00Z',
      },
    ],
    initialAssignments: [{ workspaceId: wsId, staffId }],
    accounts: [
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: operatorToken, accountId: operatorId, role: 'OPERATOR', workspaceId: wsId },
      {
        token: expiredToken,
        accountId: staffId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
        expired: true,
      },
    ],
  });

  try {
    const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
    const makePostHeaders = (overrides = {}) =>
      new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-fraudguard-csrf': '1',
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        cookie: `fg_access_token=${encodeURIComponent(staffToken)}`,
        ...overrides,
      });

    // Unit validation: blank/whitespace required field & 10,000 vs 10,001 boundaries
    assert.equal(
      workspacesService.validateWorkspaceSpecificationCreateInput({
        businessSpecification: '   \n\t  ',
      }).ok,
      false
    );
    assert.equal(
      workspacesService.validateWorkspaceSpecificationCreateInput({
        businessSpecification: 'x'.repeat(10000),
        fieldDescriptions: 'y'.repeat(10000),
        knownAnomalyConditions: 'z'.repeat(10000),
      }).ok,
      true
    );
    assert.equal(
      workspacesService.validateWorkspaceSpecificationCreateInput({
        businessSpecification: 'x'.repeat(10001),
      }).code,
      'BUSINESS_SPECIFICATION_TOO_LONG'
    );
    assert.equal(
      workspacesService.validateWorkspaceSpecificationCreateInput({
        businessSpecification: 'Valid',
        fieldDescriptions: 'y'.repeat(10001),
      }).code,
      'FIELD_DESCRIPTIONS_TOO_LONG'
    );
    assert.equal(
      workspacesService.validateWorkspaceSpecificationCreateInput({
        businessSpecification: 'Valid',
        knownAnomalyConditions: 'z'.repeat(10001),
      }).code,
      'KNOWN_ANOMALY_CONDITIONS_TOO_LONG'
    );

    // Reject missing CSRF or cross-site origin without calling upstream
    const missingCsrf = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        cookie: `fg_access_token=${encodeURIComponent(staffToken)}`,
      }),
      readBodyText: async () => JSON.stringify({ businessSpecification: 'Spec' }),
      env,
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(missingCsrf.body.errorCode, 'CSRF_REJECTED');

    // Reject injected keys: version, staffId, workspaceId, specification wrapper
    for (const forbiddenPayload of [
      { businessSpecification: 'Spec', version: 0 },
      { businessSpecification: 'Spec', staffId },
      { businessSpecification: 'Spec', workspaceId: wsId },
      { specification: { businessSpecification: 'Spec' } },
    ]) {
      const injected = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
        method: 'POST',
        workspaceId: wsId,
        requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
        headers: makePostHeaders(),
        readBodyText: async () => JSON.stringify(forbiddenPayload),
        env,
      });
      assert.equal(injected.status, 400);
      assert.equal(injected.body.errorCode, 'VALIDATION_ERROR');
    }
    assert.equal(upstream.receivedRequests.length, 0);

    // Expired session -> 401 SESSION_EXPIRED + clears cookie
    const expiredRes = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makePostHeaders({ cookie: `fg_access_token=${encodeURIComponent(expiredToken)}` }),
      readBodyText: async () => JSON.stringify({ businessSpecification: 'Spec' }),
      env,
    });
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.errorCode, 'SESSION_EXPIRED');
    assert.match(expiredRes.setCookie, /Max-Age=0/);

    // Disallowed role -> 403 FORBIDDEN
    const forbiddenRes = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makePostHeaders({ cookie: `fg_access_token=${encodeURIComponent(operatorToken)}` }),
      readBodyText: async () => JSON.stringify({ businessSpecification: 'Spec' }),
      env,
    });
    assert.equal(forbiddenRes.status, 403);
    assert.equal(forbiddenRes.body.errorCode, 'FORBIDDEN');

    // Mismatched workspaceId in upstream 201 response -> rejected with 502 UPSTREAM_ERROR
    upstream.queueForcedResponse({
      method: 'POST',
      pathname: `/api/v1/workspaces/${wsId}/specification`,
      status: 201,
      contentType: 'application/json',
      jsonBody: {
        workspaceId: otherWsId,
        businessSpecification: 'Wrong workspace response',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 0,
        updatedAt: '2026-11-29T11:30:00Z',
      },
    });
    const mismatchRes = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makePostHeaders(),
      readBodyText: async () => JSON.stringify({ businessSpecification: 'Spec' }),
      env,
    });
    assert.equal(mismatchRes.status, 502);
    assert.equal(mismatchRes.body.errorCode, 'UPSTREAM_ERROR');

    // Valid 201 Created with multiline text and blank optional fields -> flat 3-field body forwarded
    const createRes = await workspacesService.handleWorkspaceSpecificationCreateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makePostHeaders(),
      readBodyText: async () =>
        JSON.stringify({
          businessSpecification: 'Dòng 1: Đối soát QR.\nDòng 2: Ngưỡng 50.000.000 VND.',
          fieldDescriptions: '   ',
          knownAnomalyConditions: null,
        }),
      env,
    });
    assert.equal(createRes.status, 201);
    assert.deepEqual(createRes.body, {
      workspaceId: wsId,
      businessSpecification: 'Dòng 1: Đối soát QR.\nDòng 2: Ngưỡng 50.000.000 VND.',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 0,
      updatedAt: '2026-11-29T11:30:00Z',
    });

    const lastUpstream = upstream.receivedRequests.at(-1);
    assert.equal(lastUpstream.method, 'POST');
    assert.equal(lastUpstream.pathname, `/api/v1/workspaces/${wsId}/specification`);
    assert.deepEqual(lastUpstream.body, {
      businessSpecification: 'Dòng 1: Đối soát QR.\nDòng 2: Ngưỡng 50.000.000 VND.',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
    });
  } finally {
    await upstream.close();
  }
});

test('2. Luồng component đầu-cuối: 404 chung kiểm tra lại detail trước khi mở form, Hủy gửi 0 request ghi, khóa bấm Lưu liên tiếp, kiểm tra 10.000/10.001 ký tự, lưu 201 rồi đóng mở lại và Platform Admin đọc đúng nội dung với version độc lập', async () => {
  const { translations } = load('src/config/translations.ts');
  const workspacesService = load('src/services/workspaces.ts');

  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = 'aaaaaaaa-9999-4999-8999-000000000001';
  const staffId = 'bbbbbbbb-9999-4999-8999-000000000002';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);

  const wsAId = 'cccccccc-1111-4111-8111-111111111111';

  const upstream = await startContractSpecificationCreateUpstream({
    workspaces: [
      {
        id: wsAId,
        workspaceKey: 'minh-phat-pay',
        enterpriseName: 'Công ty Cổ phần Thanh Toán Minh Phát',
        contactName: 'Trần Minh Phát',
        contactEmail: 'phat@minhphat.vn',
        contactPhone: '+84 909 111 222',
        version: 5, // Independent workspace metadata version = 5
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
    ],
    initialAssignments: [{ workspaceId: wsAId, staffId }],
    accounts: [
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const staffBridge = createBffBridgeFetch({
    env,
    cookieToken: () => staffToken,
    workspacesService,
  });
  const adminBridge = createBffBridgeFetch({
    env,
    cookieToken: () => adminToken,
    workspacesService,
  });

  const staffHarness = makeStatefulHarness();
  const adminHarness = makeStatefulHarness();

  try {
    let staffLang = 'vi';
    let gatePostResolve = null;

    const { PlatformWorkspaceListView: StaffView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: staffHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({
            language: staffLang,
            t: translations[staffLang],
            toggleLanguage() {},
          }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderStaff = () =>
      staffHarness.render(() =>
        StaffView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: staffBridge.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, {
              ...opts,
              fetchImpl: staffBridge.fetchImpl,
            }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: staffBridge.fetchImpl,
            }),
          createSpecification: async (id, payload, opts) => {
            const p = workspacesService.createWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: staffBridge.fetchImpl,
            });
            if (gatePostResolve) {
              await new Promise((resolve) => {
                gatePostResolve = resolve;
              });
            }
            return p;
          },
          searchDebounceMs: 0,
        })
      );

    // Load Staff list -> open Enterprise A -> open Đặc tả nghiệp vụ (BE returns generic 404)
    let tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const notFoundHtml = renderNodeHtml(dialog);
    assert.equal(
      notFoundHtml.includes('Không tìm thấy đặc tả hoặc doanh nghiệp hiện không còn khả dụng.'),
      true
    );
    const createBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0];
    assert.ok(createBtn, 'Staff should see Tạo đặc tả button on 404 state');

    // Clicking Tạo đặc tả on generic 404 MUST verify access via GET /api/v1/workspaces/{wsAId} first!
    const detailCountBeforePrecheck = upstream.receivedRequests.filter(
      (r) => r.method === 'GET' && r.pathname === `/api/v1/workspaces/${wsAId}`
    ).length;
    createBtn.props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    const detailCountAfterPrecheck = upstream.receivedRequests.filter(
      (r) => r.method === 'GET' && r.pathname === `/api/v1/workspaces/${wsAId}`
    ).length;
    assert.equal(detailCountAfterPrecheck, detailCountBeforePrecheck + 1);

    // Enterprise name & workspaceKey are clearly displayed on the create form
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const formHtml = renderNodeHtml(dialog);
    assert.equal(formHtml.includes('Công ty Cổ phần Thanh Toán Minh Phát'), true);
    assert.equal(formHtml.includes('minh-phat-pay'), true);
    assert.equal(formHtml.includes('Lập bản đặc tả nghiệp vụ đầu tiên'), true);

    // Type draft then click Hủy -> sends 0 POST requests and returns to specification panel
    let bizTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0];
    bizTextarea.props.onChange({ target: { value: 'Bản nháp thử hủy' } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'button' && flattenText(n) === 'Hủy')[0].props.onClick();
    tree = renderStaff();
    const discardDialog1 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-discard-confirm-title'
    )[0];
    assert.ok(discardDialog1, 'Cancelling dirty create form must ask discard confirmation');
    findNodes(discardDialog1, (n) => n.type === 'button' && flattenText(n).trim() === 'Bỏ thay đổi')[0].props.onClick();
    tree = renderStaff();
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'POST').length,
      0,
      'Cancel must send 0 write requests'
    );

    // Open form again -> test whitespace-only required field & 10,001-char limits -> 0 POST requests
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    bizTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0];
    bizTextarea.props.onChange({ target: { value: '   \n  ' } });
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      renderNodeHtml(dialog).includes('không được để trống hoặc chỉ chứa khoảng trắng'),
      true
    );
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'POST').length, 0);

    // 10,001 characters rejected on client
    bizTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0];
    bizTextarea.props.onChange({ target: { value: 'a'.repeat(10001) } });
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('không được vượt quá 10.000 ký tự'), true);
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'POST').length, 0);

    // Enter valid multiline specification (including 10,000-char optional fieldDescription and empty knownAnomalyConditions)
    const multilineSpec =
      '1. Giao dịch ví điện tử nội địa.\n2. Đối soát tự động cuối ca.\n3. Kiểm tra hạn mức khách hàng mới.';
    const exact10kFieldDesc = `amount: VND\n${'m'.repeat(10000 - 'amount: VND\n'.length)}`;
    assert.equal(exact10kFieldDesc.length, 10000);

    bizTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0];
    const fieldsTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0];
    const anomaliesTextarea = findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0];
    bizTextarea.props.onChange({ target: { value: multilineSpec } });
    fieldsTextarea.props.onChange({ target: { value: exact10kFieldDesc } });
    anomaliesTextarea.props.onChange({ target: { value: '' } });
    tree = renderStaff();

    // Gate POST in flight and submit twice consecutively -> ONLY 1 POST request sent!
    gatePostResolve = true;
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const formNode = findNodes(dialog, (n) => n.type === 'form')[0];
    formNode.props.onSubmit({ preventDefault() {} });
    formNode.props.onSubmit({ preventDefault() {} }); // Duplicate click while saving
    tree = renderStaff();

    await staffBridge.flush();
    const postReqsWhileSaving = upstream.receivedRequests.filter((r) => r.method === 'POST');
    assert.equal(postReqsWhileSaving.length, 1, 'Duplicate Save clicks must send only 1 POST');
    assert.equal(postReqsWhileSaving[0].pathname, `/api/v1/workspaces/${wsAId}/specification`);
    assert.deepEqual(postReqsWhileSaving[0].body, {
      businessSpecification: multilineSpec,
      fieldDescriptions: exact10kFieldDesc,
      knownAnomalyConditions: null,
    });

    // Release 201 Created response -> renders saved specification immediately
    const release = gatePostResolve;
    gatePostResolve = null;
    if (typeof release === 'function') release();
    await staffBridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const savedHtml = renderNodeHtml(dialog);
    assert.equal(savedHtml.includes('Đã lưu bản đặc tả nghiệp vụ đầu tiên.'), true);
    assert.equal(savedHtml.includes('3. Kiểm tra hạn mức khách hàng mới.'), true);
    assert.equal(savedHtml.includes('>-<'), true); // Empty optional knownAnomalyConditions renders "-"

    // Staff closes modal, re-opens Enterprise A -> Đặc tả nghiệp vụ -> reads saved content from BE
    findNodes(dialog, (n) => n.type === 'button' && n.props.children === 'Đóng')[0].props.onClick();
    tree = renderStaff();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await staffBridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const specParas = findNodes(
      dialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    );
    assert.equal(specParas[0].props.children, multilineSpec);

    // Platform Admin opens Enterprise A -> reads exact saved specification (no Tạo đặc tả button) -> edits metadata with independent version=5 (not spec version=0!)
    const { PlatformWorkspaceListView: AdminView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: adminHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );
    const renderAdmin = () =>
      adminHarness.render(() =>
        AdminView({
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: adminBridge.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, {
              ...opts,
              fetchImpl: adminBridge.fetchImpl,
            }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: adminBridge.fetchImpl,
            }),
          saveMetadata: (id, payload, opts) =>
            workspacesService.updateWorkspaceMetadata(id, payload, {
              ...opts,
              fetchImpl: adminBridge.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let adminTree = renderAdmin();
    await adminBridge.flush();
    adminTree = renderAdmin();

    findNodes(
      adminTree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    adminTree = renderAdmin();
    await adminBridge.flush();
    adminTree = renderAdmin();

    let adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      adminDialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    adminTree = renderAdmin();
    await adminBridge.flush();
    adminTree = renderAdmin();

    adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    const adminSpecParas = findNodes(
      adminDialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    );
    assert.equal(adminSpecParas[0].props.children, multilineSpec);
    assert.equal(renderNodeHtml(adminDialog).includes('Tạo đặc tả'), false);

    // Return to enterprise info and save metadata -> sends workspace version=5 (independent of spec version=0)
    findNodes(
      adminDialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    adminTree = renderAdmin();

    adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      adminDialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    adminTree = renderAdmin();

    adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      adminDialog,
      (n) => n.type === 'input' && n.props.name === 'contactPhone'
    )[0].props.onChange({ target: { value: '+84 988 999 000' } });
    adminTree = renderAdmin();

    adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    findNodes(adminDialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    adminTree = renderAdmin();
    const adminEditConfirm = findNodes(
      adminTree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title'
    )[0];
    findNodes(
      adminEditConfirm,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0].props.onClick();
    adminTree = renderAdmin();
    await adminBridge.flush();
    adminTree = renderAdmin();

    const putReqs = upstream.receivedRequests.filter((r) => r.method === 'PUT');
    assert.equal(putReqs.length, 1);
    assert.equal(putReqs[0].body.version, 5);
  } finally {
    staffHarness.unmount();
    adminHarness.unmount();
    await upstream.close();
  }
});

test('3. Xử lý 409 Conflict giữ bản nháp + Xem bản hiện có (không tự gửi PUT/POST), mất kết nối + Tải lại trạng thái hiện tại trung lập, mất phân công trước/trong khi lưu (404/403) và chuyển nhanh A sang B', async () => {
  const { translations } = load('src/config/translations.ts');
  const workspacesService = load('src/services/workspaces.ts');

  const expSec = Math.floor(Date.now() / 1000) + 900;
  const staffId = 'dddddddd-0000-4000-8000-000000000004';
  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);

  const wsAId = '1111aaaa-1111-4111-8111-111111111111';
  const wsBId = '2222bbbb-2222-4222-8222-222222222222';
  const wsRevokePrecheckId = '3333cccc-3333-4333-8333-333333333333';
  const wsRevokeOnSaveId = '4444dddd-4444-4444-8444-444444444444';

  const upstream = await startContractSpecificationCreateUpstream({
    workspaces: [
      {
        id: wsAId,
        workspaceKey: 'alpha-conflict-ws',
        enterpriseName: 'Alpha Conflict Enterprise',
        contactName: 'Liên hệ A',
        contactEmail: 'a@conflict.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
      {
        id: wsBId,
        workspaceKey: 'beta-disconnect-ws',
        enterpriseName: 'Beta Disconnect Enterprise',
        contactName: 'Liên hệ B',
        contactEmail: 'b@disconnect.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-11-28T09:30:00Z',
      },
      {
        id: wsRevokePrecheckId,
        workspaceKey: 'gamma-revoke-precheck',
        enterpriseName: 'Gamma Revoke Before Form',
        contactName: 'Liên hệ Gamma',
        contactEmail: 'g@revoke.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-03T00:00:00Z',
        updatedAt: '2026-11-28T10:00:00Z',
      },
      {
        id: wsRevokeOnSaveId,
        workspaceKey: 'delta-revoke-onsave',
        enterpriseName: 'Delta Revoke Before Save',
        contactName: 'Liên hệ Delta',
        contactEmail: 'd@revoke.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-04T00:00:00Z',
        updatedAt: '2026-11-28T10:30:00Z',
      },
    ],
    initialAssignments: [
      { workspaceId: wsAId, staffId },
      { workspaceId: wsBId, staffId },
      { workspaceId: wsRevokePrecheckId, staffId },
      { workspaceId: wsRevokeOnSaveId, staffId },
    ],
    accounts: [
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const bridge = createBffBridgeFetch({
    env,
    cookieToken: () => staffToken,
    workspacesService,
  });

  const harness = makeStatefulHarness();

  try {
    const { PlatformWorkspaceListView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderStaff = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: bridge.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridge.fetchImpl }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          createSpecification: (id, payload, opts) =>
            workspacesService.createWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // --- Scenario 3A: 409 Conflict preserves draft, never sends PUT or retries POST, and lets Staff view existing spec via GET ---
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Alpha Conflict Enterprise'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Another user creates the specification right before Staff clicks Lưu
    upstream.putSeedSpecification(wsAId, {
      workspaceId: wsAId,
      businessSpecification: 'Bản đặc tả do SME Admin tạo trước trên máy chủ.',
      fieldDescriptions: 'txId: mã giao dịch',
      knownAnomalyConditions: null,
      version: 0,
      updatedAt: '2026-11-29T11:10:00Z',
    });

    const staffDraftText = 'Bản nháp của Staff cần giữ nguyên để sao chép và đối chiếu.';
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: staffDraftText } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const conflictHtml = renderNodeHtml(dialog);
    assert.equal(
      conflictHtml.includes('Một người dùng khác đã tạo bản đặc tả cho doanh nghiệp này trước đó'),
      true
    );
    // Staff draft is preserved in textarea!
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      staffDraftText
    );
    // Zero PUT requests and only 1 POST request sent
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, 0);
    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'POST' && r.pathname === `/api/v1/workspaces/${wsAId}/specification`
      ).length,
      1
    );

    // Click "Xem bản hiện có" -> fetches GET /specification and shows server content WHILE keeping Staff draft!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Xem bản hiện có')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const compareHtml = renderNodeHtml(dialog);
    assert.equal(
      compareHtml.includes('Bản đặc tả do SME Admin tạo trước trên máy chủ.'),
      true
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      staffDraftText
    );

    // --- Scenario 3B: Network disconnect on Save preserves draft, never auto-retries POST, and neutral GET reload avoids claiming ownership ---
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Beta Disconnect Enterprise'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Confirm switching from A to B wiped A's draft & conflict state!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes(staffDraftText), false);

    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    const draftABiz =
      'Bản A của Staff dòng 1: Đối soát lô cuối ngày.\nBản A dòng 2: Ngưỡng 80.000.000 VND.';
    const draftAFields = 'merchantId: mã điểm bán\nterminalId: mã thiết bị POS';
    const draftAAnomalies =
      'Quẹt thẻ liên tiếp 5 lần trong 2 phút.\nHoàn tiền ngay sau thanh toán.';

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: draftABiz } });
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0].props.onChange({ target: { value: draftAFields } });
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: draftAAnomalies } });
    tree = renderStaff();

    upstream.queueForcedResponse({
      method: 'POST',
      pathname: `/api/v1/workspaces/${wsBId}/specification`,
      dropSocket: true,
    });
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    const betaPostCountAfterDrop = upstream.receivedRequests.filter(
      (r) => r.method === 'POST' && r.pathname === `/api/v1/workspaces/${wsBId}/specification`
    ).length;
    assert.equal(betaPostCountAfterDrop, 1, 'Network drop must NOT auto-retry POST');

    // Server now holds distinct specification B for the same enterprise
    const serverBBiz =
      'Bản B trên hệ thống dòng 1: Đối soát ví doanh nghiệp.\nBản B dòng 2: Ngưỡng 120.000.000 VND.';
    const serverBFields = 'walletId: mã ví doanh nghiệp\ncurrency: VND';
    const serverBAnomalies = 'Rút tiền ngoài khung giờ hành chính.';
    upstream.putSeedSpecification(wsBId, {
      workspaceId: wsBId,
      businessSpecification: serverBBiz,
      fieldDescriptions: serverBFields,
      knownAnomalyConditions: serverBAnomalies,
      version: 0,
      updatedAt: '2026-11-29T11:20:00Z',
    });

    const getSpecCountBeforeReload = upstream.receivedRequests.filter(
      (r) => r.method === 'GET' && r.pathname === `/api/v1/workspaces/${wsBId}/specification`
    ).length;

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tải lại trạng thái hiện tại')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Reload status called GET only; total POST remains 1 and total PUT is 0!
    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'GET' && r.pathname === `/api/v1/workspaces/${wsBId}/specification`
      ).length,
      getSpecCountBeforeReload + 1
    );
    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'POST' && r.pathname === `/api/v1/workspaces/${wsBId}/specification`
      ).length,
      1,
      'Total POST calls for workspace B must remain 1'
    );
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'PUT').length,
      0,
      'Total PUT calls must be 0'
    );

    // Staff still sees ALL THREE fields of draft A verbatim (including newlines) AND all three fields of B verbatim in the same screen!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      draftABiz
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
      )[0].props.value,
      draftAFields
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      draftAAnomalies
    );

    const serverBParaTexts = findNodes(
      dialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    ).map((n) => n.props.children);
    assert.deepEqual(serverBParaTexts, [serverBBiz, serverBFields, serverBAnomalies]);

    const reconnectedHtml = renderNodeHtml(dialog);
    assert.equal(
      reconnectedHtml.includes(
        'Đã tìm thấy một bản đặc tả trên hệ thống. Bạn có thể đối chiếu với bản vừa nhập.'
      ),
      true
    );
    assert.equal(reconnectedHtml.includes('Đã lưu bản đặc tả nghiệp vụ đầu tiên.'), false);

    // Staff can proactively close the comparison pane while keeping draft A intact...
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đóng phần so sánh')
    )[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      findNodes(dialog, (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent')
        .length,
      0
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      draftABiz
    );

    // ...or discard the draft (Hủy -> Bỏ thay đổi) to view B in read mode without any extra write requests!
    findNodes(dialog, (n) => n.type === 'button' && flattenText(n) === 'Hủy')[0].props.onClick();
    tree = renderStaff();
    const discardDialog2 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-discard-confirm-title'
    )[0];
    assert.ok(discardDialog2, 'Cancelling dirty create form must ask discard confirmation');
    findNodes(discardDialog2, (n) => n.type === 'button' && flattenText(n).trim() === 'Bỏ thay đổi')[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      findNodes(dialog, (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent')[0]
        .props.children,
      serverBBiz
    );
    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'POST' && r.pathname === `/api/v1/workspaces/${wsBId}/specification`
      ).length,
      1
    );
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, 0);

    // --- Scenario 3C: Lost assignment BEFORE opening create form (on generic 404 -> Tạo đặc tả -> detail returns 404) ---
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Gamma Revoke Before Form'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Revoke assignment now, BEFORE Staff clicks Tạo đặc tả!
    upstream.revokeAssignment(wsRevokePrecheckId, staffId);

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const revokedPrecheckHtml = renderNodeHtml(dialog);
    assert.equal(revokedPrecheckHtml.includes('Liên hệ Gamma'), false);
    assert.equal(revokedPrecheckHtml.includes('Không tìm thấy doanh nghiệp'), true);
    assert.equal(
      findNodes(dialog, (n) => n.type === 'textarea').length,
      0,
      'Create form must NOT open when detail pre-check fails with 404'
    );

    // --- Scenario 3D: Lost assignment BEFORE clicking Lưu (form open -> revoked -> POST returns 404 -> wipes draft & stale detail) ---
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Delta Revoke Before Save'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'Bản nháp Delta trước khi mất phân công' } });
    tree = renderStaff();

    // Admin removes Staff's assignment right before Staff clicks Lưu!
    upstream.revokeAssignment(wsRevokeOnSaveId, staffId);

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const revokedOnSaveHtml = renderNodeHtml(dialog);
    assert.equal(
      revokedOnSaveHtml.includes('Bản nháp Delta trước khi mất phân công'),
      false
    );
    assert.equal(revokedOnSaveHtml.includes('Liên hệ Delta'), false);
    assert.equal(revokedOnSaveHtml.includes('Không tìm thấy doanh nghiệp'), true);
  } finally {
    harness.unmount();
    await upstream.close();
  }
});

test('4. Đóng modal hoặc chuyển từ doanh nghiệp A sang B trong lúc chờ phản hồi tạo đặc tả không làm bản nháp hay kết quả muộn của A xuất hiện ở B + kiểm toán tĩnh không có em dash', async () => {
  const { translations } = load('src/config/translations.ts');

  const idA = 'aaaa0000-1111-4111-8111-000000000001';
  const idB = 'bbbb0000-2222-4222-8222-000000000002';
  const wsA = {
    id: idA,
    workspaceKey: 'ws-a',
    enterpriseName: 'Doanh nghiệp Alpha Đang Lưu',
    contactName: 'Liên hệ A',
    contactEmail: 'a@ws.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T00:00:00Z',
  };
  const wsB = {
    id: idB,
    workspaceKey: 'ws-b',
    enterpriseName: 'Doanh nghiệp Beta Mới Mở',
    contactName: 'Liên hệ B',
    contactEmail: 'b@ws.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-02T00:00:00Z',
    updatedAt: '2026-11-28T01:00:00Z',
  };

  let resolvePostA;
  const harness = makeStatefulHarness();

  try {
    const { PlatformWorkspaceListView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const { WorkspaceServiceError } = load('src/services/workspaces.ts');

    const renderStaff = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({
            items: [wsA, wsB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === idA ? wsA : wsB),
          loadSpecification: async () => {
            throw new WorkspaceServiceError('NOT_FOUND', 404, 'Specification not submitted');
          },
          createSpecification: (id) => {
            if (id === idA) {
              return new Promise((resolve) => {
                resolvePostA = resolve;
              });
            }
            return Promise.resolve({
              workspaceId: idB,
              businessSpecification: 'Đặc tả Beta',
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: 0,
              updatedAt: '2026-11-29T12:00:00Z',
            });
          },
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    // Open A -> Đặc tả nghiệp vụ (not_submitted) -> Tạo đặc tả -> type draft -> click Lưu (stays in flight)
    const triggers = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    triggers[0].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'NHÁP CỦA ALPHA KHÔNG ĐƯỢC SANG BETA' } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();

    // Switch immediately to Enterprise B while A's POST is still pending!
    triggers[1].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    // Resolve late 201 from A now -> must NEVER appear in B!
    resolvePostA({
      workspaceId: idA,
      businessSpecification: 'KẾT QUẢ MUỘN CỦA ALPHA KHÔNG ĐƯỢC HIỆN Ở BETA',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 0,
      updatedAt: '2026-11-29T12:05:00Z',
    });
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Tạo đặc tả')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const dialogBHtml = renderNodeHtml(dialog);
    assert.equal(dialogBHtml.includes('Doanh nghiệp Beta Mới Mở'), true);
    assert.equal(dialogBHtml.includes('NHÁP CỦA ALPHA'), false);
    assert.equal(dialogBHtml.includes('KẾT QUẢ MUỘN CỦA ALPHA'), false);
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      ''
    );

    // Close modal via header X button -> dialog closes cleanly
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'drawerCloseBtn'
    )[0].props.onClick();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
  } finally {
    harness.unmount();
  }

  // Static audit: zero em dashes (\u2014) and zero demo imports across modified files
  for (const rel of [
    'src/types/workspace.ts',
    'src/services/workspaces.ts',
    'src/app/api/workspaces/[id]/specification/route.ts',
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(content.includes('\u2014'), false, `Unexpected em dash in ${rel}`);
    assert.equal(
      /@\/data\/|useOnboardingWorkflow|workspace-storage|OnboardingEnterpriseListScreen/.test(
        content
      ),
      false,
      `Demo import leaked into ${rel}`
    );
  }

  for (const lang of ['vi', 'en']) {
    const createCopyJson = JSON.stringify(
      translations[lang].platformWorkspaces.detail.specification.create
    );
    assert.equal(createCopyJson.includes('\u2014'), false);
  }
});
