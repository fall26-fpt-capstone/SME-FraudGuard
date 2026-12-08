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
 * WorkspaceController / WorkspaceServiceImpl.specificationHistory.
 */
async function startContractSpecHistoryUpstream({
  workspaces = [],
  specificationsByWorkspaceId = {},
  eventsByWorkspaceId = {},
  initialAssignments = [],
  accounts = [],
} = {}) {
  const store = new Map(workspaces.map((w) => [w.id, { ...w }]));
  const specStore = new Map(
    Object.entries(specificationsByWorkspaceId).map(([k, v]) => [k, { ...v }])
  );
  const eventsStore = new Map(
    Object.entries(eventsByWorkspaceId).map(([k, list]) => [k, list.map((e) => ({ ...e }))])
  );
  const activeAssignments = new Set(
    initialAssignments.map(({ workspaceId, staffId }) => `${workspaceId}:${staffId}`)
  );
  const accountMap = new Map(accounts.map((a) => [a.token, { ...a }]));
  const receivedRequests = [];
  const nextForcedResponses = [];
  let eventClockCounter = 1;

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const sendNotFound = (res, pathname) => {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        timestamp: '2026-11-30T10:00:00.000+00:00',
        status: 404,
        error: 'Not Found',
        path: pathname,
      })
    );
  };

  const sortHistoryEvents = (list) =>
    [...list].sort((a, b) => {
      const ta = Date.parse(a.occurredAt);
      const tb = Date.parse(b.occurredAt);
      if (tb !== ta) return tb - ta;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });

  const pushEvent = (workspaceId, event) => {
    const arr = eventsStore.get(workspaceId) ?? [];
    arr.push(event);
    eventsStore.set(workspaceId, arr);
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
        const candidate = nextForcedResponses[0];
        if (
          (!candidate.method || candidate.method === req.method) &&
          (!candidate.pathname || candidate.pathname === parsedUrl.pathname)
        ) {
          const forced = nextForcedResponses.shift();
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

        const checkAccessible = (ownAdminAllowed) => {
          const platform =
            actor.role === 'PLATFORM_ADMIN' || actor.role === 'IMPLEMENTATION_STAFF';
          if (!platform && !(ownAdminAllowed && actor.role === 'SME_ADMIN')) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return null;
          }
          if (platform && actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return null;
          }
          const ws = store.get(rawId);
          if (!ws) {
            sendNotFound(res, parsedUrl.pathname);
            return null;
          }
          if (
            actor.role === 'IMPLEMENTATION_STAFF' &&
            !activeAssignments.has(`${rawId}:${actor.accountId}`)
          ) {
            sendNotFound(res, parsedUrl.pathname);
            return null;
          }
          if (actor.role === 'SME_ADMIN' && ws.id !== actor.workspaceId) {
            sendNotFound(res, parsedUrl.pathname);
            return null;
          }
          return ws;
        };

        const parsePagination = () => {
          const page = Number(parsedUrl.searchParams.get('page') ?? '0');
          const size = Number(parsedUrl.searchParams.get('size') ?? '20');
          if (
            !Number.isInteger(page) ||
            !Number.isInteger(size) ||
            page < 0 ||
            size < 1 ||
            size > 100 ||
            page * size > 2147483647
          ) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'Invalid pagination' }));
            return null;
          }
          return { page, size };
        };

        if (subParts.length === 0 && req.method === 'GET') {
          const ws = checkAccessible(false);
          if (!ws) return;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(ws));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'history' && req.method === 'GET') {
          const ws = checkAccessible(false);
          if (!ws) return;
          const pg = parsePagination();
          if (!pg) return;
          const allEvents = sortHistoryEvents(eventsStore.get(rawId) ?? []);
          const totalElements = allEvents.length;
          const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / pg.size);
          const items = allEvents.slice(pg.page * pg.size, pg.page * pg.size + pg.size);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ items, page: pg.page, size: pg.size, totalElements, totalPages }));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'specification') {
          if (req.method === 'GET') {
            const ws = checkAccessible(true);
            if (!ws) return;
            const spec = specStore.get(rawId);
            if (!spec) {
              sendNotFound(res, parsedUrl.pathname);
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(spec));
            return;
          }

          if (req.method === 'POST') {
            if (actor.role === 'PLATFORM_ADMIN') {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
              return;
            }
            const ws = checkAccessible(true);
            if (!ws) return;
            if (specStore.has(rawId)) {
              res.writeHead(409, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 409, detail: 'Already exists' }));
              return;
            }
            const normalizeOpt = (v) =>
              v === null || v === undefined || String(v).trim().length === 0
                ? null
                : String(v).trim();
            const ts = `2026-11-30T10:1${eventClockCounter++}:00Z`;
            const created = {
              workspaceId: rawId,
              businessSpecification: String(parsedBody.businessSpecification).trim(),
              fieldDescriptions: normalizeOpt(parsedBody.fieldDescriptions),
              knownAnomalyConditions: normalizeOpt(parsedBody.knownAnomalyConditions),
              version: 0,
              updatedAt: ts,
            };
            specStore.set(rawId, created);
            pushEvent(rawId, {
              id: `e0000000-0000-4000-8000-00000000000${eventClockCounter}`,
              actorId: actor.accountId,
              action: 'SPECIFICATION_CREATED',
              workspaceVersion: ws.version,
              occurredAt: ts,
              details: created,
            });
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(created));
            return;
          }

          if (req.method === 'PUT') {
            if (actor.role === 'PLATFORM_ADMIN') {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
              return;
            }
            const ws = checkAccessible(true);
            if (!ws) return;
            const existing = specStore.get(rawId);
            if (!existing) {
              sendNotFound(res, parsedUrl.pathname);
              return;
            }
            if (existing.version !== parsedBody.version) {
              res.writeHead(409, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 409, detail: 'Record changed; reload before saving' }));
              return;
            }
            const inner = parsedBody.specification;
            const normalizeOpt = (v) =>
              v === null || v === undefined || String(v).trim().length === 0
                ? null
                : String(v).trim();
            const ts = `2026-11-30T10:2${eventClockCounter++}:00Z`;
            const before = { ...existing };
            const after = {
              workspaceId: rawId,
              businessSpecification: String(inner.businessSpecification).trim(),
              fieldDescriptions: normalizeOpt(inner.fieldDescriptions),
              knownAnomalyConditions: normalizeOpt(inner.knownAnomalyConditions),
              version: existing.version + 1,
              updatedAt: ts,
            };
            specStore.set(rawId, after);
            pushEvent(rawId, {
              id: `e0000000-0000-4000-8000-00000000000${eventClockCounter}`,
              actorId: actor.accountId,
              actorName: 'QA Reviewer',
              action: 'SPECIFICATION_UPDATED',
              workspaceVersion: ws.version,
              occurredAt: ts,
              details: { before, after },
            });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(after));
            return;
          }
        }

        if (
          subParts.length === 2 &&
          subParts[0] === 'specification' &&
          subParts[1] === 'history' &&
          req.method === 'GET'
        ) {
          const ws = checkAccessible(true);
          if (!ws) return;
          const pg = parsePagination();
          if (!pg) return;
          const specEvents = sortHistoryEvents(
            (eventsStore.get(rawId) ?? []).filter(
              (e) => e.action === 'SPECIFICATION_CREATED' || e.action === 'SPECIFICATION_UPDATED'
            )
          );
          const totalElements = specEvents.length;
          const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / pg.size);
          const items = specEvents.slice(pg.page * pg.size, pg.page * pg.size + pg.size);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ items, page: pg.page, size: pg.size, totalElements, totalPages }));
          return;
        }
      }

      sendNotFound(res, parsedUrl.pathname);
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    receivedRequests,
    revokeAssignment(workspaceId, staffId) {
      activeAssignments.delete(`${workspaceId}:${staffId}`);
    },
    queueForcedResponse(spec) {
      nextForcedResponses.push(spec);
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
    if (node.type === React.Fragment) {
      return resolveElementTree(node.props?.children, pathKey);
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
        if (suffix.endsWith('/specification/history')) {
          const workspaceId = decodeURIComponent(
            suffix.slice(0, -'/specification/history'.length)
          );
          result = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
            method,
            workspaceId,
            requestUrl: fullUrl,
            headers,
            env,
          });
        } else if (suffix.endsWith('/specification')) {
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
          } else if (method === 'PUT') {
            result = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
              method: 'PUT',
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
        } else if (suffix.endsWith('/history')) {
          const workspaceId = decodeURIComponent(suffix.slice(0, -'/history'.length));
          result = await workspacesService.handleWorkspaceHistoryBridgeRequest({
            method,
            workspaceId,
            requestUrl: fullUrl,
            headers,
            env,
          });
        } else {
          const workspaceId = decodeURIComponent(suffix);
          result = await workspacesService.handleWorkspaceDetailBridgeRequest({
            method,
            workspaceId,
            requestUrl: fullUrl,
            headers,
            env,
          });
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

  return { fetchImpl, flush, bffCalls };
}

test('1. BFF GET /api/workspaces/[id]/specification/history xác thực phiên, kiểm tra UUID/phân trang, gọi trực tiếp endpoint lịch sử đặc tả và giữ nguyên thứ tự sự kiện của BE', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffId = crypto.randomUUID();
  const operatorId = crypto.randomUUID();
  const wsId = crypto.randomUUID();

  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec + 900);
  const expiredToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec - 60);
  const operatorToken = makeUnsignedTestJwt(operatorId, crypto.randomUUID(), nowSec + 900);

  const sameInstant = '2026-11-30T10:00:00Z';
  const upstream = await startContractSpecHistoryUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'spec-hist-bff',
        enterpriseName: 'Spec History BFF Enterprise',
        contactName: 'Liên hệ BFF',
        contactEmail: 'bff@hist.vn',
        contactPhone: null,
        version: 4,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-30T09:00:00Z',
      },
    ],
    eventsByWorkspaceId: {
      [wsId]: [
        {
          id: '00000001-0000-4000-8000-000000000001',
          actorId: staffId,
          action: 'STAFF_ASSIGNED',
          workspaceVersion: 1,
          occurredAt: '2026-11-30T09:00:00Z',
          details: { staffId },
        },
        {
          id: '00000002-0000-4000-8000-000000000002',
          actorId: staffId,
          action: 'SPECIFICATION_CREATED',
          workspaceVersion: 1,
          occurredAt: sameInstant,
          details: {
            workspaceId: wsId,
            businessSpecification: 'Bản tạo đầu tiên',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
            version: 0,
            updatedAt: sameInstant,
          },
        },
        {
          id: '00000009-0000-4000-8000-000000000009',
          actorId: staffId,
          action: 'SPECIFICATION_UPDATED',
          workspaceVersion: 1,
          occurredAt: sameInstant,
          details: {
            before: {
              workspaceId: wsId,
              businessSpecification: 'Bản tạo đầu tiên',
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: 0,
              updatedAt: sameInstant,
            },
            after: {
              workspaceId: wsId,
              businessSpecification: 'Bản cập nhật cùng phút',
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: 1,
              updatedAt: sameInstant,
            },
          },
        },
      ],
    },
    initialAssignments: [{ workspaceId: wsId, staffId }],
    accounts: [
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      {
        token: expiredToken,
        accountId: staffId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
        expired: true,
      },
      { token: operatorToken, accountId: operatorId, role: 'OPERATOR', workspaceId: wsId },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const makeHeaders = (token) =>
    new Headers(token ? { cookie: `fg_access_token=${encodeURIComponent(token)}` } : {});

  try {
    // Reject non-GET (405)
    const badMethod = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification/history`,
      headers: makeHeaders(staffToken),
      env,
    });
    assert.equal(badMethod.status, 405);

    // Reject missing cookie (401 UNAUTHENTICATED)
    const unauth = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
      method: 'GET',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification/history`,
      headers: makeHeaders(null),
      env,
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.errorCode, 'UNAUTHENTICATED');

    // Reject expired session (401 SESSION_EXPIRED + Max-Age=0)
    const expired = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
      method: 'GET',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification/history`,
      headers: makeHeaders(expiredToken),
      env,
    });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.errorCode, 'SESSION_EXPIRED');
    assert.match(expired.setCookie, /Max-Age=0/);

    // Reject invalid UUID and out-of-range pagination before calling upstream
    const beforeValidationCount = upstream.receivedRequests.length;
    for (const badReq of [
      { id: 'bad-id', qs: '' },
      { id: wsId, qs: '?page=-1&size=20' },
      { id: wsId, qs: '?page=0&size=0' },
      { id: wsId, qs: '?page=0&size=101' },
      { id: wsId, qs: '?page=2147483647&size=20' },
    ]) {
      const res = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
        method: 'GET',
        workspaceId: badReq.id,
        requestUrl: `http://localhost:3000/api/workspaces/${badReq.id}/specification/history${badReq.qs}`,
        headers: makeHeaders(staffToken),
        env,
      });
      assert.equal(res.status, 400);
    }
    assert.equal(upstream.receivedRequests.length, beforeValidationCount);

    // Disallowed role -> 403 FORBIDDEN
    const forbidden = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
      method: 'GET',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification/history?page=0&size=20`,
      headers: makeHeaders(operatorToken),
      env,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.errorCode, 'FORBIDDEN');

    // Valid call -> hits /api/v1/workspaces/{id}/specification/history (NOT /history), excludes STAFF_ASSIGNED, preserves id DESC tie-breaker on identical occurredAt
    const okRes = await workspacesService.handleWorkspaceSpecificationHistoryBridgeRequest({
      method: 'GET',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification/history?page=0&size=10`,
      headers: makeHeaders(staffToken),
      env,
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.totalElements, 2);
    assert.deepEqual(
      okRes.body.items.map((i) => i.id),
      ['00000009-0000-4000-8000-000000000009', '00000002-0000-4000-8000-000000000002']
    );
    const lastUpstream = upstream.receivedRequests.at(-1);
    assert.equal(lastUpstream.method, 'GET');
    assert.equal(lastUpstream.pathname, `/api/v1/workspaces/${wsId}/specification/history`);
    assert.equal(lastUpstream.search, '?page=0&size=10');
    assert.equal(
      upstream.receivedRequests.filter((r) => r.pathname.endsWith('/history') && !r.pathname.endsWith('/specification/history')).length,
      0
    );
  } finally {
    await upstream.close();
  }
});

test('2. Nghiệm thu #1 & #2: Mở đặc tả chưa gọi lịch sử; tạo đặc tả 21h (Actor 1) -> sửa 22h & xóa trường tùy chọn (Actor 2) -> bảng 3 cột đúng actorId UUID, đúng thứ tự, đúng diff xuống dòng/trường xóa/version từ details và tải mới sau khi Staff lưu thêm', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const { translations } = load('src/config/translations.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffCreatorId = '11111111-1111-4111-8111-111111111111';
  const staffUpdaterId = '22222222-2222-4222-8222-222222222222';
  const adminId = '99999999-9999-4999-8999-999999999999';
  const wsId = crypto.randomUUID();

  const staff1Token = makeUnsignedTestJwt(staffCreatorId, crypto.randomUUID(), nowSec + 900);
  const staff2Token = makeUnsignedTestJwt(staffUpdaterId, crypto.randomUUID(), nowSec + 900);
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), nowSec + 900);

  const upstream = await startContractSpecHistoryUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'power-audit-sme',
        enterpriseName: 'Điện lực Nam Bộ SME',
        contactName: 'Phạm Hữu Nam',
        contactEmail: 'nam@power.vn',
        contactPhone: '0909123456',
        version: 7,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-30T08:00:00Z',
      },
    ],
    initialAssignments: [
      { workspaceId: wsId, staffId: staffCreatorId },
      { workspaceId: wsId, staffId: staffUpdaterId },
    ],
    accounts: [
      { token: staff1Token, accountId: staffCreatorId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: staff2Token, accountId: staffUpdaterId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  let activeToken = staff1Token;
  const bridge = createBffBridgeFetch({
    env,
    cookieToken: () => activeToken,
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
          saveSpecification: (id, payload, opts) =>
            workspacesService.updateWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          loadSpecificationHistory: (id, q, opts) =>
            workspacesService.fetchWorkspaceSpecificationHistory(id, q, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    // Step A: Staff 1 creates initial specification (21h + multiline + optional fields) via POST, then Staff 2 updates to 22h & clears knownAnomalyConditions via PUT
    await workspacesService.createWorkspaceSpecification(
      wsId,
      {
        businessSpecification: 'Đối chiếu điện năng sau giờ đóng cửa là 21h.\nKiểm tra công tơ phụ.',
        fieldDescriptions: 'Mã công tơ, thời điểm ghi nhận và số kWh.',
        knownAnomalyConditions: 'Tăng đột biến ban đêm.',
      },
      { fetchImpl: bridge.fetchImpl }
    );
    activeToken = staff2Token;
    await workspacesService.updateWorkspaceSpecification(
      wsId,
      {
        version: 0,
        specification: {
          businessSpecification:
            'Đối chiếu điện năng sau giờ đóng cửa là 22h.\nKiểm tra công tơ phụ.',
          fieldDescriptions: 'Mã công tơ, thời điểm ghi nhận và số kWh.',
          knownAnomalyConditions: null,
        },
      },
      { fetchImpl: bridge.fetchImpl }
    );

    // Sign in as Staff 1 (so Staff 2's update event has actorId !== signed-in Staff 1!)
    activeToken = staff1Token;
    let tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Open Enterprise A -> open Đặc tả nghiệp vụ -> verify ZERO history requests fired yet!
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Điện lực Nam Bộ SME'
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

    assert.equal(
      upstream.receivedRequests.filter((r) => r.pathname.includes('/history')).length,
      0,
      'Must NOT fetch specification history before Staff clicks Lịch sử đặc tả'
    );

    // Click "Lịch sử đặc tả" -> verifies GET /api/v1/workspaces/{id}/specification/history?page=0&size=20
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    const specHistReqs = upstream.receivedRequests.filter(
      (r) => r.pathname === `/api/v1/workspaces/${wsId}/specification/history`
    );
    assert.equal(specHistReqs.length, 1);
    assert.equal(specHistReqs[0].method, 'GET');
    assert.equal(specHistReqs[0].search, '?page=0&size=20');
    assert.equal(
      upstream.receivedRequests.filter((r) => r.pathname === `/api/v1/workspaces/${wsId}/history`)
        .length,
      0,
      'Must call /specification/history directly, NEVER general /history'
    );

    // Verify 4-column table headers: STT | Sự kiện | Thực hiện bởi | Ngày/giờ
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const thTexts = findNodes(dialog, (n) => n.type === 'th').map(flattenText);
    assert.deepEqual(thTexts, ['STT', 'Sự kiện', 'Thực hiện bởi', 'Ngày/giờ']);

    // Verify Update event is above Create event, and each row shows its exact event.actorId UUID (Staff 2 on row 0, Staff 1 on row 1)
    const mainRows = findNodes(
      dialog,
      (n) => n.type === 'tr' && !n.props.className?.includes('workspaceSpecHistoryDetailRow')
    ).slice(1); // skip header tr
    assert.equal(mainRows.length, 2);
    assert.equal(flattenText(mainRows[0]).includes('Cập nhật đặc tả'), true);
    assert.equal(flattenText(mainRows[0]).includes('QA Reviewer'), true);
    assert.equal(flattenText(mainRows[0]).includes(staffCreatorId), false);
    assert.equal(flattenText(mainRows[1]).includes('Tạo đặc tả'), true);
    assert.equal(flattenText(mainRows[1]).includes(staffCreatorId), true);

    // Expand both rows via accessible toggle buttons (keyboard/mouse button with aria-expanded)
    const toggleBtns = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceHistoryToggleBtn'
    );
    assert.equal(toggleBtns.length, 2);
    assert.equal(toggleBtns[0].props['aria-expanded'], false);
    toggleBtns[0].props.onClick();
    toggleBtns[1].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];

    const detailRows = findNodes(
      dialog,
      (n) => n.type === 'tr' && n.props.className === 'workspaceSpecHistoryDetailRow'
    );
    assert.equal(detailRows.length, 2);

    // Expanded Row 0 (SPECIFICATION_UPDATED): shows version 0 -> 1 (from details, NOT workspaceVersion 7!), 21h -> 22h with \n preserved, and deleted optional field ("Tăng đột biến ban đêm." -> "Trống (đã xóa)")
    const updatedDetailHtml = renderNodeHtml(detailRows[0]);
    assert.equal(updatedDetailHtml.includes('0 → 1'), true);
    assert.equal(updatedDetailHtml.includes('7 →'), false);
    assert.equal(updatedDetailHtml.includes('Trước thay đổi'), true);
    assert.equal(updatedDetailHtml.includes('Sau thay đổi'), true);
    assert.equal(updatedDetailHtml.includes('Tăng đột biến ban đêm.'), true);
    assert.equal(updatedDetailHtml.includes('Trống (đã xóa)'), true);
    const updatedSpecTexts = findNodes(
      detailRows[0],
      (n) => n.type === 'p' && n.props.className?.includes('workspaceHistorySpecText')
    ).map((n) => n.props.children);
    assert.deepEqual(updatedSpecTexts, [
      'Đối chiếu điện năng sau giờ đóng cửa là 21h.\nKiểm tra công tơ phụ.',
      'Đối chiếu điện năng sau giờ đóng cửa là 22h.\nKiểm tra công tơ phụ.',
      'Tăng đột biến ban đêm.',
      'Trống (đã xóa)',
    ]);

    // Expanded Row 1 (SPECIFICATION_CREATED): renders all 3 fields of initial specification + version 0
    const createdSpecTexts = findNodes(
      detailRows[1],
      (n) => n.type === 'p' && n.props.className?.includes('workspaceHistorySpecText')
    ).map((n) => n.props.children);
    assert.deepEqual(createdSpecTexts, [
      'Đối chiếu điện năng sau giờ đóng cửa là 21h.\nKiểm tra công tơ phụ.',
      'Mã công tơ, thời điểm ghi nhận và số kWh.',
      'Tăng đột biến ban đêm.',
    ]);

    // Back button returns Staff to Đặc tả nghiệp vụ of Enterprise A; Staff edits to 23h & saves -> reopens Lịch sử đặc tả -> reads the new 3rd event from BE!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Điện lực Nam Bộ SME'), true);

    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({
      target: { value: 'Đối chiếu điện năng sau giờ đóng cửa là 23h.\nKiểm tra công tơ phụ.' },
    });
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    {
      const cDialog = findNodes(
        tree,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (cDialog) {
        findNodes(cDialog, (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi')[0].props.onClick();
        tree = renderStaff();
      }
    }
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('3 sự kiện'), true);
  } finally {
    harness.unmount();
    await upstream.close();
  }
});

test('3. Nghiệm thu #3: Lịch sử rỗng (VI/EN), chuyển trang, hai sự kiện cùng thời điểm, lỗi mạng rồi Thử lại, mất quyền (404/403/401) xóa cả dòng cũ lẫn phần trước/sau đang mở, và chuyển nhanh A sang B không rò rỉ dữ liệu + kiểm toán tĩnh', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const { translations } = load('src/config/translations.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffId = crypto.randomUUID();
  const wsEmptyId = crypto.randomUUID();
  const wsPagedId = crypto.randomUUID();

  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec + 900);

  // Create 12 specification events on wsPagedId (including 2 at the exact same timestamp) to test page=0 -> page=1 with size=10
  const sharedTime = '2026-11-30T11:00:00Z';
  const pagedEvents = Array.from({ length: 12 }, (_, idx) => {
    const ver = idx;
    const pad = String(idx + 1).padStart(2, '0');
    const isCreated = idx === 0;
    const occurredAt =
      idx >= 10 ? sharedTime : `2026-11-30T10:${String(10 + idx).padStart(2, '0')}:00Z`;
    return {
      id: `f0000000-0000-4000-8000-0000000000${pad}`,
      actorId: staffId,
      action: isCreated ? 'SPECIFICATION_CREATED' : 'SPECIFICATION_UPDATED',
      workspaceVersion: 2,
      occurredAt,
      details: isCreated
        ? {
            workspaceId: wsPagedId,
            businessSpecification: 'Khởi tạo trang lịch sử 0',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
            version: 0,
            updatedAt: occurredAt,
          }
        : {
            before: {
              workspaceId: wsPagedId,
              businessSpecification: `Nội dung mốc ${ver - 1}`,
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: ver - 1,
              updatedAt: occurredAt,
            },
            after: {
              workspaceId: wsPagedId,
              businessSpecification: `Nội dung mốc ${ver}`,
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: ver,
              updatedAt: occurredAt,
            },
          },
    };
  });

  const upstream = await startContractSpecHistoryUpstream({
    workspaces: [
      {
        id: wsEmptyId,
        workspaceKey: 'alpha-empty-hist',
        enterpriseName: 'Alpha Empty History',
        contactName: 'Liên hệ Alpha',
        contactEmail: 'alpha@hist.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-30T08:00:00Z',
      },
      {
        id: wsPagedId,
        workspaceKey: 'beta-paged-hist',
        enterpriseName: 'Beta Paged History',
        contactName: 'Liên hệ Beta',
        contactEmail: 'beta@hist.vn',
        contactPhone: null,
        version: 2,
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-11-30T08:30:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsPagedId]: {
        workspaceId: wsPagedId,
        businessSpecification: 'Nội dung mốc 11',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 11,
        updatedAt: sharedTime,
      },
    },
    eventsByWorkspaceId: {
      [wsEmptyId]: [],
      [wsPagedId]: pagedEvents,
    },
    initialAssignments: [
      { workspaceId: wsEmptyId, staffId },
      { workspaceId: wsPagedId, staffId },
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

  let currentLang = 'en';
  let expiredTriggered = 0;
  const harness = makeStatefulHarness();

  try {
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
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderStaff = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          onSessionExpired: () => {
            expiredTriggered += 1;
          },
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: bridge.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridge.fetchImpl }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          loadSpecificationHistory: (id, q, opts) =>
            workspacesService.fetchWorkspaceSpecificationHistory(id, q, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // 3A: Empty specification history in English (EN)
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Alpha Empty History'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Business specification')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Specification history')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('No specification history yet'), true);

    // Switch to Vietnamese (VI) and open Beta Paged History -> test network drop + Thử lại -> pagination -> revoked access while detail is open!
    currentLang = 'vi';
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Beta Paged History'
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

    upstream.queueForcedResponse({
      method: 'GET',
      pathname: `/api/v1/workspaces/${wsPagedId}/specification/history`,
      dropSocket: true,
    });
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Không thể tải lịch sử đặc tả'), true);

    // Click Thử lại -> succeeds and loads events
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Thử lại')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Change page size to 10 -> verify first two rows share sharedTime and keep exact id DESC order (...12 above ...11), then go to page 2 (page=1&size=10)
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'select' && n.props['aria-label'] === 'Số sự kiện mỗi trang'
    )[0].props.onChange({ target: { value: '10' } });
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    let toggleBtns = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceHistoryToggleBtn'
    );
    assert.equal(toggleBtns.length, 10);
    // Expand first two same-timestamp events (...12 and ...11) to confirm ...12 (Nội dung mốc 11) is above ...11 (Nội dung mốc 10)
    toggleBtns[0].props.onClick();
    toggleBtns[1].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const expandedSameTime = findNodes(
      dialog,
      (n) => n.type === 'tr' && n.props.className === 'workspaceSpecHistoryDetailRow'
    );
    assert.equal(renderNodeHtml(expandedSameTime[0]).includes('Nội dung mốc 11'), true);
    assert.equal(renderNodeHtml(expandedSameTime[1]).includes('Nội dung mốc 10'), true);

    // Navigate to page 2 -> verifies ?page=1&size=10 and closes expanded rows from page 1
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n) === 'Trang sau'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    assert.equal(
      upstream.receivedRequests.at(-1).search,
      '?page=1&size=10'
    );
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'tr' && n.props.className === 'workspaceSpecHistoryDetailRow'
      ).length,
      0
    );

    // Expand an event on page 2 (so before/after diff is open!), then revoke Staff's assignment -> click Refresh -> 404 wipes BOTH old rows AND open before/after diff!
    toggleBtns = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceHistoryToggleBtn'
    );
    assert.equal(toggleBtns.length, 2);
    toggleBtns[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Nội dung mốc 1'), true);

    upstream.revokeAssignment(wsPagedId, staffId);
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới lịch sử đặc tả'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const afterRevokeHtml = renderNodeHtml(dialog);
    assert.equal(afterRevokeHtml.includes('Không tìm thấy lịch sử đặc tả'), true);
    assert.equal(afterRevokeHtml.includes('Nội dung mốc 1'), false);
    assert.equal(findNodes(dialog, (n) => n.type === 'table').length, 0);

    // Clicking back to specification also must NOT leak stale specification text "Nội dung mốc 11"!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Nội dung mốc 11'), false);

    // Test 401 session expired on Alpha Empty History
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Alpha Empty History'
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

    upstream.queueForcedResponse({
      method: 'GET',
      pathname: `/api/v1/workspaces/${wsEmptyId}/specification/history`,
      status: 401,
    });
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();
    assert.equal(expiredTriggered, 1);
  } finally {
    harness.unmount();
    await upstream.close();
  }

  // 3B: Workspace A -> B switch while A's specification history request is still pending -> late response of A never appears in B!
  const idA = 'aaaa3333-1111-4111-8111-000000000001';
  const idB = 'bbbb4444-2222-4222-8222-000000000002';
  const rowA = {
    id: idA,
    workspaceKey: 'race-hist-a',
    enterpriseName: 'Alpha History Race',
    contactName: 'Liên hệ A',
    contactEmail: 'a@race.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-30T08:00:00Z',
  };
  const rowB = {
    id: idB,
    workspaceKey: 'race-hist-b',
    enterpriseName: 'Beta History Target',
    contactName: 'Liên hệ B',
    contactEmail: 'b@race.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-02T00:00:00Z',
    updatedAt: '2026-11-30T08:10:00Z',
  };

  let resolveHistoryA;
  const raceHarness = makeStatefulHarness();
  try {
    const { PlatformWorkspaceListView: RaceView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: raceHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderRace = () =>
      raceHarness.render(() =>
        RaceView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({
            items: [rowA, rowB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === idA ? rowA : rowB),
          loadSpecification: async (id) => ({
            workspaceId: id,
            businessSpecification: id === idA ? 'Spec Alpha' : 'Spec Beta',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
            version: 0,
            updatedAt: '2026-11-30T09:00:00Z',
          }),
          loadSpecificationHistory: (id) => {
            if (id === idA) {
              return new Promise((resolve) => {
                resolveHistoryA = resolve;
              });
            }
            return Promise.resolve({
              items: [
                {
                  id: 'b0000001-0000-4000-8000-000000000001',
                  actorId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
                  action: 'SPECIFICATION_CREATED',
                  workspaceVersion: 1,
                  occurredAt: '2026-11-30T09:00:00Z',
                  details: {
                    workspaceId: idB,
                    businessSpecification: 'Sự kiện chuẩn của Beta',
                    fieldDescriptions: null,
                    knownAnomalyConditions: null,
                    version: 0,
                    updatedAt: '2026-11-30T09:00:00Z',
                  },
                },
              ],
              page: 0,
              size: 20,
              totalElements: 1,
              totalPages: 1,
            });
          },
          searchDebounceMs: 0,
        })
      );

    let tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    const triggers = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    triggers[0].props.onClick();
    tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderRace();

    // Switch immediately to B while A's history request is in flight!
    triggers[1].props.onClick();
    tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Lịch sử đặc tả')
    )[0].props.onClick();
    tree = renderRace();
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    // Late response of A resolves now -> must NEVER appear in B!
    resolveHistoryA({
      items: [
        {
          id: 'a0000001-0000-4000-8000-000000000001',
          actorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          action: 'SPECIFICATION_UPDATED',
          workspaceVersion: 1,
          occurredAt: '2026-11-30T09:05:00Z',
          details: {},
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    await new Promise((r) => setImmediate(r));
    tree = renderRace();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const raceBHtml = renderNodeHtml(dialog);
    assert.equal(raceBHtml.includes('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), true);
    assert.equal(raceBHtml.includes('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), false);
  } finally {
    raceHarness.unmount();
  }

  // Static audit: zero em dashes, zero demo imports, GET-only specification history route
  for (const rel of [
    'src/app/api/workspaces/[id]/specification/history/route.ts',
    'src/services/workspaces.ts',
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
    'src/components/fraudguard-dashboard/SecurityDashboard.module.css',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(src.includes('\u2014'), false, `Unexpected em dash in ${rel}`);
    if (!rel.endsWith('.css')) {
      assert.equal(
        /@\/data\/|useOnboardingWorkflow|workspace-storage|OnboardingEnterpriseListScreen/.test(src),
        false,
        `Demo import leaked into ${rel}`
      );
    }
  }
  const specHistoryRouteSrc = fs.readFileSync(
    path.join(ROOT, 'src/app/api/workspaces/[id]/specification/history/route.ts'),
    'utf8'
  );
  assert.equal(/export\s+async\s+function\s+GET/.test(specHistoryRouteSrc), true);
  assert.equal(
    /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)/.test(specHistoryRouteSrc),
    false
  );
  for (const lang of ['vi', 'en']) {
    const jsonStr = JSON.stringify(translations[lang].platformWorkspaces.detail.specification.history);
    assert.equal(jsonStr.includes('\u2014'), false);
  }
});


test('4. Lịch sử đặc tả: fieldDescriptions chỉ khác dấu xuống dòng cuối ("kWh\\n" -> "kWh") vẫn hiện trong chi tiết cập nhật với nguyên văn trước/sau', async () => {
  const { translations } = load('src/config/translations.ts');
  const wsId = 'c0000000-0000-4000-8000-000000000001';
  const row = {
    id: wsId,
    workspaceKey: 'kwh-sme',
    enterpriseName: 'Điện năng kWh SME',
    contactName: 'Lê Văn K',
    contactEmail: 'k@kwh.vn',
    contactPhone: null,
    version: 2,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-30T09:00:00Z',
  };
  const snapshot = (fieldDescriptions, version) => ({
    workspaceId: wsId,
    businessSpecification: 'Đối chiếu điện năng sau giờ đóng cửa là 21h.',
    fieldDescriptions,
    knownAnomalyConditions: 'Tăng đột biến ban đêm.',
    version,
    updatedAt: '2026-11-30T09:00:00Z',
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

    const renderView = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({ items: [row], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
          loadDetail: async () => row,
          loadSpecification: async () => snapshot('kWh', 1),
          loadSpecificationHistory: async () => ({
            items: [
              {
                id: 'c1000000-0000-4000-8000-000000000001',
                actorId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
                action: 'SPECIFICATION_UPDATED',
                workspaceVersion: 2,
                occurredAt: '2026-11-30T09:00:00Z',
                details: { before: snapshot('kWh\n', 0), after: snapshot('kWh', 1) },
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
          searchDebounceMs: 0,
        })
      );

    const settle = async () => {
      for (let i = 0; i < 6; i += 1) {
        await new Promise((r) => setImmediate(r));
        renderView();
      }
      return renderView();
    };
    const clickInDialog = (tree, label) => {
      const dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
      findNodes(dialog, (n) => n.type === 'button' && flattenText(n).includes(label))[0].props.onClick();
    };

    let tree = renderView();
    tree = await settle();
    findNodes(tree, (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger')[0].props.onClick();
    renderView();
    tree = await settle();
    clickInDialog(tree, 'Đặc tả nghiệp vụ');
    renderView();
    tree = await settle();
    clickInDialog(tree, 'Lịch sử đặc tả');
    renderView();
    tree = await settle();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceHistoryToggleBtn'
    )[0].props.onClick();
    tree = renderView();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];

    const detailRow = findNodes(
      dialog,
      (n) => n.type === 'tr' && n.props.className === 'workspaceSpecHistoryDetailRow'
    )[0];
    assert.ok(detailRow, 'Update event detail row must render');
    const specLabels = findNodes(
      detailRow,
      (n) => n.type === 'strong' && n.props.className === 'workspaceHistorySpecLabel'
    ).map(flattenText);
    assert.deepEqual(specLabels, [
      translations.vi.platformWorkspaces.detail.history.specFields.fieldDescriptions,
    ]);
    const specTexts = findNodes(
      detailRow,
      (n) => n.type === 'p' && n.props.className?.includes('workspaceHistorySpecText')
    ).map((n) => n.props.children);
    assert.equal(specTexts.length, 2);
    assert.equal(specTexts[0], 'kWh\n');
    assert.equal(specTexts[1], 'kWh');
  } finally {
    harness.unmount();
  }
});
