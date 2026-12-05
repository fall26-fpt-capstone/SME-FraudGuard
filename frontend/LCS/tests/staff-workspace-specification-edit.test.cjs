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
 * WorkspaceController / UpdateSpecificationRequest / SpecificationRequest /
 * WorkspaceServiceImpl.updateSpecification.
 */
async function startContractSpecificationEditUpstream({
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
  const ALLOWED_SPEC_INNER_KEYS = new Set([
    'businessSpecification',
    'fieldDescriptions',
    'knownAnomalyConditions',
  ]);
  const ALLOWED_SPEC_UPDATE_OUTER_KEYS = new Set(['version', 'specification']);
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
        timestamp: '2026-11-30T09:00:00.000+00:00',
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
            updatedAt: '2026-11-30T10:30:00Z',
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
          if (!ws) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          if (
            actor.role === 'IMPLEMENTATION_STAFF' &&
            !activeAssignments.has(`${rawId}:${actor.accountId}`)
          ) {
            sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(ws));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'specification') {
          if (req.method === 'GET') {
            if (!isPlatformReader) {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
              return;
            }
            const ws = store.get(rawId);
            if (!ws) {
              sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
              return;
            }
            if (
              actor.role === 'IMPLEMENTATION_STAFF' &&
              !activeAssignments.has(`${rawId}:${actor.accountId}`)
            ) {
              sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
              return;
            }
            const spec = specStore.get(rawId);
            if (!spec) {
              sendNotFound(res, parsedUrl.pathname, 'Specification not submitted');
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(spec));
            return;
          }

          if (req.method === 'PUT') {
            const canWriteSpec =
              (actor.role === 'IMPLEMENTATION_STAFF' && actor.workspaceId === null) ||
              (actor.role === 'SME_ADMIN' && actor.workspaceId === rawId);
            if (!canWriteSpec) {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
              return;
            }
            const ws = store.get(rawId);
            if (!ws) {
              sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
              return;
            }
            if (
              actor.role === 'IMPLEMENTATION_STAFF' &&
              !activeAssignments.has(`${rawId}:${actor.accountId}`)
            ) {
              sendNotFound(res, parsedUrl.pathname, 'Workspace not found');
              return;
            }
            if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Invalid body' }));
              return;
            }
            for (const key of Object.keys(parsedBody)) {
              if (!ALLOWED_SPEC_UPDATE_OUTER_KEYS.has(key)) {
                res.writeHead(400, { 'Content-Type': 'application/problem+json' });
                res.end(
                  JSON.stringify({ status: 400, detail: `Unknown property: ${key}` })
                );
                return;
              }
            }
            if (!Number.isInteger(parsedBody.version) || parsedBody.version < 0) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Invalid version' }));
              return;
            }
            const inner = parsedBody.specification;
            if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Missing specification' }));
              return;
            }
            for (const key of Object.keys(inner)) {
              if (!ALLOWED_SPEC_INNER_KEYS.has(key)) {
                res.writeHead(400, { 'Content-Type': 'application/problem+json' });
                res.end(
                  JSON.stringify({ status: 400, detail: `Unknown specification property: ${key}` })
                );
                return;
              }
            }
            const biz = inner.businessSpecification;
            const fields = inner.fieldDescriptions;
            const anomalies = inner.knownAnomalyConditions;
            if (typeof biz !== 'string' || biz.trim().length === 0 || biz.length > 10000) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Invalid businessSpecification' }));
              return;
            }
            if (fields !== null && fields !== undefined) {
              if (typeof fields !== 'string' || fields.length > 10000) {
                res.writeHead(400, { 'Content-Type': 'application/problem+json' });
                res.end(JSON.stringify({ status: 400, detail: 'Invalid fieldDescriptions' }));
                return;
              }
            }
            if (anomalies !== null && anomalies !== undefined) {
              if (typeof anomalies !== 'string' || anomalies.length > 10000) {
                res.writeHead(400, { 'Content-Type': 'application/problem+json' });
                res.end(JSON.stringify({ status: 400, detail: 'Invalid knownAnomalyConditions' }));
                return;
              }
            }

            const existingSpec = specStore.get(rawId);
            if (!existingSpec) {
              sendNotFound(res, parsedUrl.pathname, 'Specification not submitted');
              return;
            }
            if (existingSpec.version !== parsedBody.version) {
              res.writeHead(409, { 'Content-Type': 'application/problem+json' });
              res.end(
                JSON.stringify({
                  status: 409,
                  title: 'Conflict',
                  detail: 'Record changed; reload before saving',
                })
              );
              return;
            }

            const normalizeOpt = (v) =>
              v === null || v === undefined || v.trim().length === 0 ? null : v.trim();
            const updatedSpec = {
              workspaceId: rawId,
              businessSpecification: biz.trim(),
              fieldDescriptions: normalizeOpt(fields),
              knownAnomalyConditions: normalizeOpt(anomalies),
              version: existingSpec.version + 1,
              updatedAt: `2026-11-30T09:15:0${existingSpec.version + 1}Z`,
            };
            specStore.set(rawId, updatedSpec);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(updatedSpec));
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
    getSpecification(workspaceId) {
      return specStore.get(workspaceId) ?? null;
    },
    putSeedSpecification(workspaceId, spec) {
      specStore.set(workspaceId, { ...spec });
    },
    deleteSeedSpecification(workspaceId) {
      specStore.delete(workspaceId);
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

  return { fetchImpl, flush, bffCalls };
}

test('1. BFF PUT /api/workspaces/[id]/specification thực thi phiên, CSRF, UUID, version, cấu trúc nested specification, từ chối trường lạ và kiểm tra khớp workspaceId', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const wsId = crypto.randomUUID();

  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec + 900);
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), nowSec + 900);
  const expiredToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec - 60);

  const upstream = await startContractSpecificationEditUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'spec-edit-bff-ws',
        enterpriseName: 'BFF Spec Edit Enterprise',
        contactName: 'Nguyễn Minh An',
        contactEmail: 'an@specedit.vn',
        contactPhone: '0901234567',
        version: 5,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsId]: {
        workspaceId: wsId,
        businessSpecification: 'Đặc tả ban đầu ở version 3.',
        fieldDescriptions: 'amount, txId',
        knownAnomalyConditions: 'Vượt ngưỡng 50tr',
        version: 3,
        updatedAt: '2026-11-29T08:00:00Z',
      },
    },
    initialAssignments: [{ workspaceId: wsId, staffId }],
    accounts: [
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
      {
        token: expiredToken,
        accountId: staffId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
        expired: true,
      },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const makeHeaders = (token, extra = {}) =>
    new Headers({
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      'x-fraudguard-csrf': '1',
      ...(token ? { cookie: `fg_access_token=${encodeURIComponent(token)}` } : {}),
      ...extra,
    });

  try {
    // Method guard
    const badMethod = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () => '{}',
      env,
    });
    assert.equal(badMethod.status, 405);

    // CSRF guard
    const missingCsrf = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        cookie: `fg_access_token=${encodeURIComponent(staffToken)}`,
      }),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: { businessSpecification: 'Test' },
        }),
      env,
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(missingCsrf.body.errorCode, 'CSRF_REJECTED');

    // Missing cookie -> 401 UNAUTHENTICATED
    const unauth = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(null),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: { businessSpecification: 'Test' },
        }),
      env,
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.errorCode, 'UNAUTHENTICATED');

    // Expired JWT -> 401 SESSION_EXPIRED + Max-Age=0
    const expiredRes = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(expiredToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: { businessSpecification: 'Test' },
        }),
      env,
    });
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.errorCode, 'SESSION_EXPIRED');
    assert.match(expiredRes.setCookie, /Max-Age=0/);

    // Invalid UUID -> 400
    const badUuid = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: 'not-a-uuid',
      requestUrl: 'http://localhost:3000/api/workspaces/not-a-uuid/specification',
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: { businessSpecification: 'Test' },
        }),
      env,
    });
    assert.equal(badUuid.status, 400);
    assert.equal(badUuid.body.detail, 'INVALID_WORKSPACE_ID');

    // Rejects flat (un-nested) payload, negative version, unknown outer/inner keys, and >10,000 chars before hitting upstream
    const upstreamCountBeforeValidation = upstream.receivedRequests.length;

    const flatPayload = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          businessSpecification: 'Thiếu lớp specification lồng bên trong',
        }),
      env,
    });
    assert.equal(flatPayload.status, 400);
    assert.equal(flatPayload.body.detail, 'UNKNOWN_SPECIFICATION_UPDATE_PROPERTY');

    const negativeVersion = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: -1,
          specification: { businessSpecification: 'Hợp lệ' },
        }),
      env,
    });
    assert.equal(negativeVersion.status, 400);
    assert.equal(negativeVersion.body.detail, 'INVALID_VERSION');

    const unknownInner = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: {
            businessSpecification: 'Hợp lệ',
            version: 3,
          },
        }),
      env,
    });
    assert.equal(unknownInner.status, 400);
    assert.equal(unknownInner.body.detail, 'UNKNOWN_SPECIFICATION_PROPERTY');

    const tooLong = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: {
            businessSpecification: 'x'.repeat(10001),
          },
        }),
      env,
    });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.body.detail, 'BUSINESS_SPECIFICATION_TOO_LONG');
    assert.equal(upstream.receivedRequests.length, upstreamCountBeforeValidation);

    // PLATFORM_ADMIN attempting PUT -> upstream returns 403 FORBIDDEN
    const adminPut = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(adminToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: {
            businessSpecification: 'Admin không được phép ghi đặc tả',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
          },
        }),
      env,
    });
    assert.equal(adminPut.status, 403);
    assert.equal(adminPut.body.errorCode, 'FORBIDDEN');

    // Upstream workspaceId mismatch -> 502 UPSTREAM_ERROR
    upstream.queueForcedResponse({
      method: 'PUT',
      pathname: `/api/v1/workspaces/${wsId}/specification`,
      status: 200,
      contentType: 'application/json',
      jsonBody: {
        workspaceId: crypto.randomUUID(),
        businessSpecification: 'Sai workspaceId',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 4,
        updatedAt: '2026-11-30T09:10:00Z',
      },
    });
    const mismatchRes = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: {
            businessSpecification: 'Kiểm tra mismatch',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
          },
        }),
      env,
    });
    assert.equal(mismatchRes.status, 502);
    assert.equal(mismatchRes.body.errorCode, 'UPSTREAM_ERROR');

    // Exact 10,000-character specification succeeds with 200 OK and increments spec version 3 -> 4 while workspace version stays 5
    const exact10k = 'Đ'.repeat(10000);
    const okRes = await workspacesService.handleWorkspaceSpecificationUpdateBridgeRequest({
      method: 'PUT',
      workspaceId: wsId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/specification`,
      headers: makeHeaders(staffToken),
      readBodyText: async () =>
        JSON.stringify({
          version: 3,
          specification: {
            businessSpecification: exact10k,
            fieldDescriptions: '   ',
            knownAnomalyConditions: null,
          },
        }),
      env,
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.workspaceId, wsId);
    assert.equal(okRes.body.businessSpecification.length, 10000);
    assert.equal(okRes.body.fieldDescriptions, null);
    assert.equal(okRes.body.knownAnomalyConditions, null);
    assert.equal(okRes.body.version, 4);

    const lastUpstreamPut = upstream.receivedRequests.at(-1);
    assert.equal(lastUpstreamPut.method, 'PUT');
    assert.deepEqual(lastUpstreamPut.body, {
      version: 3,
      specification: {
        businessSpecification: exact10k,
        fieldDescriptions: null,
        knownAnomalyConditions: null,
      },
    });
  } finally {
    await upstream.close();
  }
});

test('2. Luồng chỉnh sửa đặc tả thành công (21h -> 22h, giữ xuống dòng, xóa trường tùy chọn, sửa lần 2 liên tiếp với version mới, mở lại modal và Platform Admin đọc bản mới độc lập với version của workspace)', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const { translations } = load('src/config/translations.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const wsId = crypto.randomUUID();

  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), nowSec + 900);
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), nowSec + 900);

  const initialBiz = 'Đối chiếu điện năng sau giờ đóng cửa là 21h.\nKiểm tra công tơ phụ.';
  const initialFields = 'Mã công tơ, thời điểm ghi nhận và số kWh.';
  const initialAnomalies = 'Tăng đột biến ban đêm.';

  const upstream = await startContractSpecificationEditUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'power-grid-sme',
        enterpriseName: 'Điện lực Miền Trung SME',
        contactName: 'Trần Quốc Bảo',
        contactEmail: 'bao@power-sme.vn',
        contactPhone: '0912345678',
        version: 7,
        createdAt: '2026-10-10T00:00:00Z',
        updatedAt: '2026-11-28T08:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsId]: {
        workspaceId: wsId,
        businessSpecification: initialBiz,
        fieldDescriptions: initialFields,
        knownAnomalyConditions: initialAnomalies,
        version: 3,
        updatedAt: '2026-11-29T07:30:00Z',
      },
    },
    initialAssignments: [{ workspaceId: wsId, staffId }],
    accounts: [
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  let activeToken = staffToken;
  const bridge = createBffBridgeFetch({
    env,
    cookieToken: () => activeToken,
    workspacesService,
  });

  const staffHarness = makeStatefulHarness();
  const adminHarness = makeStatefulHarness();

  try {
    const { PlatformWorkspaceListView: StaffView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: staffHarness.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderStaff = () =>
      staffHarness.render(() =>
        StaffView({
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
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    // Staff opens enterprise detail -> opens Đặc tả nghiệp vụ
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Điện lực Miền Trung SME'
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
    const initialReadHtml = renderNodeHtml(dialog);
    assert.equal(initialReadHtml.includes('Phiên bản đặc tả'), true);
    assert.equal(initialReadHtml.includes('>3<'), true);

    // Staff clicks Chỉnh sửa -> form opens pre-filled with exact 3 fields and baseVersion = 3
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Phiên bản đang chỉnh sửa'), true);
    assert.equal(renderNodeHtml(dialog).includes('>3<'), true);
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      initialBiz
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
      )[0].props.value,
      initialFields
    );
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      initialAnomalies
    );

    // Edit 21h -> 22h (preserving \n) and clear knownAnomalyConditions -> double-submit Lưu
    const updatedBiz = 'Đối chiếu điện năng sau giờ đóng cửa là 22h.\nKiểm tra công tơ phụ.';
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: updatedBiz } });
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: '   ' } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const formNode = findNodes(dialog, (n) => n.type === 'form')[0];
    formNode.props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    const specConfirm1 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    assert.ok(specConfirm1, 'Spec edit submit must open confirmation dialog');
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, 0);
    const specConfirmBtn1 = findNodes(
      specConfirm1,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0];
    // Immediate double-click on confirm while in-flight must be ignored (duplicate submit lock)
    specConfirmBtn1.props.onClick();
    specConfirmBtn1.props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    const specPutRequests1 = upstream.receivedRequests.filter(
      (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsId}/specification`
    );
    assert.equal(specPutRequests1.length, 1, 'Duplicate submit lock must allow only 1 PUT');
    assert.deepEqual(specPutRequests1[0].body, {
      version: 3,
      specification: {
        businessSpecification: updatedBiz,
        fieldDescriptions: initialFields,
        knownAnomalyConditions: null,
      },
    });
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'POST').length,
      0,
      'Edit must NEVER call POST'
    );

    // Read view now displays version 4, updated multiline text, and cleared optional field (-)
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const afterFirstEditHtml = renderNodeHtml(dialog);
    assert.equal(afterFirstEditHtml.includes('Đã cập nhật đặc tả nghiệp vụ.'), true);
    assert.equal(afterFirstEditHtml.includes('>4<'), true);
    assert.equal(afterFirstEditHtml.includes(initialAnomalies), false);
    const paraAfterFirst = findNodes(
      dialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    ).map((n) => n.props.children);
    assert.deepEqual(paraAfterFirst, [updatedBiz, initialFields]);

    // Consecutive second edit MUST use newly returned version 4 -> produces version 5!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('>4<'), true);
    const updatedFields2 = 'Mã công tơ, thời điểm ghi nhận, số kWh và mã trạm biến áp.';
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0].props.onChange({ target: { value: updatedFields2 } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    const specConfirm2 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    findNodes(
      specConfirm2,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0].props.onClick();
    tree = renderStaff();
    await bridge.flush();
    tree = renderStaff();

    const specPutRequests2 = upstream.receivedRequests.filter(
      (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsId}/specification`
    );
    assert.equal(specPutRequests2.length, 2);
    assert.equal(specPutRequests2[1].body.version, 4);

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('>5<'), true);

    // Close modal -> re-open enterprise -> Đặc tả nghiệp vụ -> persisted version 5, multiline text, cleared optional field
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n) === 'Đóng'
    )[0].props.onClick();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);

    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Điện lực Miền Trung SME'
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
    const reopenedPara = findNodes(
      dialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    ).map((n) => n.props.children);
    assert.deepEqual(reopenedPara, [updatedBiz, updatedFields2]);
    assert.equal(renderNodeHtml(dialog).includes('>5<'), true);

    // Platform Admin opens same enterprise -> reads exact updated spec (read-only) -> edits workspace metadata using workspace version 7!
    activeToken = adminToken;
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
          viewerRole: 'PLATFORM_ADMIN',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: bridge.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridge.fetchImpl }),
          saveMetadata: (id, payload, opts) =>
            workspacesService.updateWorkspaceMetadata(id, payload, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: bridge.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let adminTree = renderAdmin();
    await bridge.flush();
    adminTree = renderAdmin();

    findNodes(
      adminTree,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Xem chi tiết doanh nghiệp Điện lực Miền Trung SME'
    )[0].props.onClick();
    adminTree = renderAdmin();
    await bridge.flush();
    adminTree = renderAdmin();

    let adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      adminDialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    adminTree = renderAdmin();
    await bridge.flush();
    adminTree = renderAdmin();

    adminDialog = findNodes(adminTree, (n) => n.props?.role === 'dialog')[0];
    const adminSpecParas = findNodes(
      adminDialog,
      (n) => n.type === 'p' && n.props.className === 'workspaceSpecContent'
    ).map((n) => n.props.children);
    assert.deepEqual(adminSpecParas, [updatedBiz, updatedFields2]);
    assert.equal(renderNodeHtml(adminDialog).includes('>5<'), true);

    // Platform Admin remains strictly read-only inside Đặc tả nghiệp vụ
    assert.equal(
      findNodes(
        adminDialog,
        (n) =>
          n.type === 'button' &&
          (flattenText(n).includes('Chỉnh sửa') || flattenText(n).includes('Tạo đặc tả'))
      ).length,
      0
    );

    // Admin goes back to Thông tin doanh nghiệp -> Chỉnh sửa -> Lưu metadata -> uses workspace version 7 (unaffected by spec version 5)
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
    )[0].props.onChange({ target: { value: '0988776655' } });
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
    await bridge.flush();
    adminTree = renderAdmin();

    const metadataPut = upstream.receivedRequests.find(
      (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsId}`
    );
    assert.ok(metadataPut, 'Expected metadata PUT');
    assert.equal(
      metadataPut.body.version,
      7,
      'Workspace metadata PUT must use workspace version 7, independent of specification version 5'
    );
  } finally {
    staffHarness.unmount();
    adminHarness.unmount();
    await upstream.close();
  }
});

test('3. Hai người cùng chỉnh sửa (409 không ghi đè, không tự gắn version mới cho nháp cũ), mất kết nối giữ bản nháp đối chiếu trung tính, Hủy/validation 10.001, mất phân công 403/404 và generic 404 không tự chuyển sang tạo mới', async () => {
  const workspacesService = load('src/services/workspaces.ts');
  const { translations } = load('src/config/translations.ts');
  const nowSec = Math.floor(Date.now() / 1000);
  const staffAId = crypto.randomUUID();
  const staffBId = crypto.randomUUID();
  const wsConflictId = crypto.randomUUID();
  const wsDisconnectId = crypto.randomUUID();
  const wsRevokeId = crypto.randomUUID();
  const wsAmbiguous404Id = crypto.randomUUID();

  const staffAToken = makeUnsignedTestJwt(staffAId, crypto.randomUUID(), nowSec + 900);
  const staffBToken = makeUnsignedTestJwt(staffBId, crypto.randomUUID(), nowSec + 900);

  const upstream = await startContractSpecificationEditUpstream({
    workspaces: [
      {
        id: wsConflictId,
        workspaceKey: 'alpha-edit-conflict',
        enterpriseName: 'Alpha Concurrent Edit',
        contactName: 'Liên hệ Alpha',
        contactEmail: 'alpha@edit.vn',
        contactPhone: null,
        version: 2,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
      {
        id: wsDisconnectId,
        workspaceKey: 'beta-edit-disconnect',
        enterpriseName: 'Beta Disconnect Edit',
        contactName: 'Liên hệ Beta',
        contactEmail: 'beta@edit.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-11-28T09:30:00Z',
      },
      {
        id: wsRevokeId,
        workspaceKey: 'gamma-edit-revoke',
        enterpriseName: 'Gamma Revoke During Edit',
        contactName: 'Liên hệ Gamma',
        contactEmail: 'gamma@edit.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-03T00:00:00Z',
        updatedAt: '2026-11-28T10:00:00Z',
      },
      {
        id: wsAmbiguous404Id,
        workspaceKey: 'delta-edit-ambiguous404',
        enterpriseName: 'Delta Ambiguous 404 Edit',
        contactName: 'Liên hệ Delta',
        contactEmail: 'delta@edit.vn',
        contactPhone: null,
        version: 1,
        createdAt: '2026-10-04T00:00:00Z',
        updatedAt: '2026-11-28T10:30:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsConflictId]: {
        workspaceId: wsConflictId,
        businessSpecification: 'Đặc tả gốc version 3 của Alpha.',
        fieldDescriptions: 'field gốc',
        knownAnomalyConditions: 'anomaly gốc',
        version: 3,
        updatedAt: '2026-11-29T08:00:00Z',
      },
      [wsDisconnectId]: {
        workspaceId: wsDisconnectId,
        businessSpecification: 'Đặc tả gốc Beta trước khi rớt mạng.',
        fieldDescriptions: 'merchantId',
        knownAnomalyConditions: null,
        version: 1,
        updatedAt: '2026-11-29T08:10:00Z',
      },
      [wsRevokeId]: {
        workspaceId: wsRevokeId,
        businessSpecification: 'Đặc tả gốc Gamma.',
        fieldDescriptions: null,
        knownAnomalyConditions: null,
        version: 2,
        updatedAt: '2026-11-29T08:20:00Z',
      },
      [wsAmbiguous404Id]: {
        workspaceId: wsAmbiguous404Id,
        businessSpecification:
          'Đối chiếu điện năng sau giờ đóng cửa là 21h.\nKiểm tra công tơ phụ.',
        fieldDescriptions: 'Mã công tơ, thời điểm ghi nhận và số kWh.',
        knownAnomalyConditions: 'Tăng đột biến ban đêm.',
        version: 3,
        updatedAt: '2026-11-29T08:30:00Z',
      },
    },
    initialAssignments: [
      { workspaceId: wsConflictId, staffId: staffAId },
      { workspaceId: wsConflictId, staffId: staffBId },
      { workspaceId: wsDisconnectId, staffId: staffAId },
      { workspaceId: wsRevokeId, staffId: staffAId },
      { workspaceId: wsAmbiguous404Id, staffId: staffAId },
    ],
    accounts: [
      { token: staffAToken, accountId: staffAId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
      { token: staffBToken, accountId: staffBId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const bridgeA = createBffBridgeFetch({
    env,
    cookieToken: () => staffAToken,
    workspacesService,
  });
  const bridgeB = createBffBridgeFetch({
    env,
    cookieToken: () => staffBToken,
    workspacesService,
  });

  const harnessA = makeStatefulHarness();
  const harnessB = makeStatefulHarness();

  try {
    const { PlatformWorkspaceListView: ViewA } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harnessA.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );
    const { PlatformWorkspaceListView: ViewB } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harnessB.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const renderA = () =>
      harnessA.render(() =>
        ViewA({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: bridgeA.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridgeA.fetchImpl }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: bridgeA.fetchImpl,
            }),
          createSpecification: (id, payload, opts) =>
            workspacesService.createWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: bridgeA.fetchImpl,
            }),
          saveSpecification: (id, payload, opts) =>
            workspacesService.updateWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: bridgeA.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    const renderB = () =>
      harnessB.render(() =>
        ViewB({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: bridgeB.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridgeB.fetchImpl }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: bridgeB.fetchImpl,
            }),
          saveSpecification: (id, payload, opts) =>
            workspacesService.updateWorkspaceSpecification(id, payload, {
              ...opts,
              fetchImpl: bridgeB.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let treeA = renderA();
    let treeB = renderB();
    await Promise.all([bridgeA.flush(), bridgeB.flush()]);
    treeA = renderA();
    treeB = renderB();

    // --- Scenario 3A: Both Staff A and Staff B open Alpha Concurrent Edit at version 3 and click Chỉnh sửa ---
    findNodes(
      treeA,
      (n) => n.type === 'button' && flattenText(n) === 'Alpha Concurrent Edit'
    )[0].props.onClick();
    findNodes(
      treeB,
      (n) => n.type === 'button' && flattenText(n) === 'Alpha Concurrent Edit'
    )[0].props.onClick();
    treeA = renderA();
    treeB = renderB();
    await Promise.all([bridgeA.flush(), bridgeB.flush()]);
    treeA = renderA();
    treeB = renderB();

    let dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    let dialogB = findNodes(treeB, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    findNodes(
      dialogB,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    treeA = renderA();
    treeB = renderB();
    await Promise.all([bridgeA.flush(), bridgeB.flush()]);
    treeA = renderA();
    treeB = renderB();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    dialogB = findNodes(treeB, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    findNodes(
      dialogB,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();
    treeB = renderB();

    // Verify Cancel (Hủy) sends 0 PUT requests and returns to read view cleanly, then reopen Chỉnh sửa
    const putCountBeforeCancel = upstream.receivedRequests.filter((r) => r.method === 'PUT').length;
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'button' && flattenText(n) === 'Hủy')[0].props.onClick();
    treeA = renderA();
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, putCountBeforeCancel);
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    assert.equal(findNodes(dialogA, (n) => n.type === 'textarea').length, 0);

    // Reopen Chỉnh sửa on A (still version 3) and verify client-side validation blocks blank & 10,001 chars with 0 PUTs
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: '   \n  ' } });
    treeA = renderA();
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, 0);

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0].props.onChange({ target: { value: 'f'.repeat(10001) } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'Hợp lệ' } });
    treeA = renderA();
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'PUT').length, 0);

    // Now Staff B saves first -> server moves to version 4 with B's content!
    const contentB = 'Bản cập nhật hợp lệ của Staff B ở version 4.\nDòng 2 của B.';
    dialogB = findNodes(treeB, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogB,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: contentB } });
    treeB = renderB();
    dialogB = findNodes(treeB, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogB, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeB = renderB();
    const confirmB = findNodes(
      treeB,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    findNodes(
      confirmB,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0].props.onClick();
    treeB = renderB();
    await bridgeB.flush();
    treeB = renderB();
    assert.equal(upstream.getSpecification(wsConflictId).version, 4);

    // Staff A enters multiline draft across all 3 fields and clicks Lưu -> receives 409 Conflict!
    const draftABiz = 'Nháp riêng của Staff A dòng 1.\nNháp riêng của Staff A dòng 2.';
    const draftAFields = 'accountId: mã tài khoản\namount: số tiền';
    const draftAAnomalies = 'Giao dịch lặp 3 lần trong 10 giây.';
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: draftABiz } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0].props.onChange({ target: { value: draftAFields } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: draftAAnomalies } });
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    // Server STILL holds B's content at version 4 untouched!
    assert.equal(upstream.getSpecification(wsConflictId).businessSpecification, contentB);
    assert.equal(upstream.getSpecification(wsConflictId).version, 4);

    // Staff A sees staleVersionConflict message AND all 3 draft textareas remain intact!
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const conflictHtmlA = renderNodeHtml(dialogA);
    assert.equal(
      conflictHtmlA.includes(
        'Bản đặc tả này vừa được cập nhật ở phiên làm việc khác nên phiên bản bạn đang sửa đã cũ'
      ),
      true
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      draftABiz
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
      )[0].props.value,
      draftAFields
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      draftAAnomalies
    );

    // Staff A clicks "Xem bản hiện có" -> GET only (zero additional PUTs!), shows B (version 4) while keeping A's baseVersion = 3!
    const alphaPutCountBeforeCompare = upstream.receivedRequests.filter(
      (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsConflictId}/specification`
    ).length;
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Xem bản hiện có')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsConflictId}/specification`
      ).length,
      alphaPutCountBeforeCompare,
      'Viewing current server spec must NOT send PUT'
    );

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const compareHtmlA = renderNodeHtml(dialogA);
    assert.equal(compareHtmlA.includes(contentB), true);
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      draftABiz
    );

    // Crucial safety check: if Staff A tries clicking Lưu without starting a fresh edit from version 4, baseVersion MUST still be 3 (never auto-adopted 4 to overwrite B!)
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmStaleA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmStaleA) {
        findNodes(
          confirmStaleA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();
    assert.equal(
      upstream.receivedRequests
        .filter(
          (r) =>
            r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsConflictId}/specification`
        )
        .at(-1).body.version,
      3,
      'FE must NEVER silently attach version 4 to stale draft'
    );
    assert.equal(upstream.getSpecification(wsConflictId).businessSpecification, contentB);

    // Load comparison again -> Staff A clicks "Bỏ bản nháp" -> starts clean edit on version 4 -> merges & saves version 5!
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Xem bản hiện có')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Bỏ bản nháp')
    )[0].props.onClick();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialogA).includes('>4<'), true);
    const mergedContentAB = `${contentB}\nBổ sung điều kiện của Staff A sau đối chiếu.`;
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: mergedContentAB } });
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    assert.equal(upstream.getSpecification(wsConflictId).version, 5);
    assert.equal(upstream.getSpecification(wsConflictId).businessSpecification, mergedContentAB);

    // --- Scenario 3B: Disconnect after clicking Lưu in edit mode preserves all 3 fields of draft X alongside server spec Y with neutral wording ---
    findNodes(
      treeA,
      (n) => n.type === 'button' && flattenText(n) === 'Beta Disconnect Edit'
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();

    const disconnectDraftBiz = 'Nháp Beta dòng 1.\nNháp Beta dòng 2.';
    const disconnectDraftFields = 'terminalId\nbatchNo';
    const disconnectDraftAnomalies = 'Đảo giao dịch ban đêm.';

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: disconnectDraftBiz } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
    )[0].props.onChange({ target: { value: disconnectDraftFields } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: disconnectDraftAnomalies } });
    treeA = renderA();

    upstream.queueForcedResponse({
      method: 'PUT',
      pathname: `/api/v1/workspaces/${wsDisconnectId}/specification`,
      dropSocket: true,
    });
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsDisconnectId}/specification`
      ).length,
      1,
      'Network drop must NOT auto-retry PUT'
    );

    // Server holds different version 2 content when Staff clicks Tải lại trạng thái hiện tại
    const serverBetaContent = 'Bản Beta trên hệ thống do đồng nghiệp vừa lưu.\nDòng 2 hệ thống.';
    upstream.putSeedSpecification(wsDisconnectId, {
      workspaceId: wsDisconnectId,
      businessSpecification: serverBetaContent,
      fieldDescriptions: 'posId',
      knownAnomalyConditions: 'Hoàn tiền liên tục',
      version: 2,
      updatedAt: '2026-11-30T09:20:00Z',
    });

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Tải lại trạng thái hiện tại')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    assert.equal(
      upstream.receivedRequests.filter(
        (r) => r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsDisconnectId}/specification`
      ).length,
      1,
      'Reload current status must call GET only, keeping PUT count at 1'
    );

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const betaReconnectedHtml = renderNodeHtml(dialogA);
    assert.equal(
      betaReconnectedHtml.includes(
        'Đã tìm thấy một bản đặc tả trên hệ thống. Bạn có thể đối chiếu với bản vừa nhập.'
      ),
      true
    );
    assert.equal(betaReconnectedHtml.includes('Đã cập nhật đặc tả nghiệp vụ.'), false);
    assert.equal(betaReconnectedHtml.includes(serverBetaContent), true);
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      disconnectDraftBiz
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
      )[0].props.value,
      disconnectDraftFields
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      disconnectDraftAnomalies
    );

    // --- Scenario 3C: Assignment revoked while edit form is open -> PUT returns generic 404 -> re-verifies detail (404) -> clears stale data & never calls POST ---
    findNodes(
      treeA,
      (n) => n.type === 'button' && flattenText(n) === 'Gamma Revoke During Edit'
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'Nháp Gamma trước khi gỡ phân công' } });
    treeA = renderA();

    upstream.revokeAssignment(wsRevokeId, staffAId);

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const revokedGammaHtml = renderNodeHtml(dialogA);
    assert.equal(revokedGammaHtml.includes('Nháp Gamma trước khi gỡ phân công'), false);
    assert.equal(revokedGammaHtml.includes('gamma-edit-revoke'), false);
    assert.equal(revokedGammaHtml.includes('Không tìm thấy doanh nghiệp'), true);
    assert.equal(findNodes(dialogA, (n) => n.type === 'textarea').length, 0);
    assert.equal(upstream.receivedRequests.filter((r) => r.method === 'POST').length, 0);

    // --- Scenario 3D: Mandatory regression: Chỉnh sửa -> nhập nội dung (21h -> 22h, nhiều dòng, xóa trắng trường tùy chọn) -> Lưu -> PUT 404 -> GET chi tiết 200 ---
    findNodes(
      treeA,
      (n) => n.type === 'button' && flattenText(n) === 'Delta Ambiguous 404 Edit'
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();

    const deltaEditedBiz =
      'Đối chiếu điện năng sau giờ đóng cửa là 22h.\nKiểm tra công tơ phụ.';
    const deltaKeptFields = 'Mã công tơ, thời điểm ghi nhận và số kWh.';

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: deltaEditedBiz } });
    // Staff proactively clears optional knownAnomalyConditions
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: '' } });
    treeA = renderA();

    // Remove specification so PUT returns generic 404 while GET /workspaces/{id} returns 200 OK
    upstream.deleteSeedSpecification(wsAmbiguous404Id);
    const deltaPutBefore = upstream.receivedRequests.filter(
      (r) =>
        r.method === 'PUT' && r.pathname === `/api/v1/workspaces/${wsAmbiguous404Id}/specification`
    ).length;

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    // Total write requests for Delta: 1 PUT, 0 POST!
    assert.equal(
      upstream.receivedRequests.filter(
        (r) =>
          r.method === 'PUT' &&
          r.pathname === `/api/v1/workspaces/${wsAmbiguous404Id}/specification`
      ).length - deltaPutBefore,
      1,
      'Must send exactly 1 PUT and never auto-retry PUT'
    );
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'POST').length,
      0,
      'Must send 0 POST requests'
    );

    // Staff still sees all 3 fields verbatim (multiline, 22h, and cleared optional field ""), exact Vietnamese message, and original version 3!
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const deltaRestoredHtml = renderNodeHtml(dialogA);
    assert.equal(
      deltaRestoredHtml.includes(
        'Chưa lưu được đặc tả. Bạn có thể sao chép nội dung vừa nhập hoặc bỏ bản nháp.'
      ),
      true
    );
    assert.equal(deltaRestoredHtml.includes('Phiên bản đang chỉnh sửa'), true);
    assert.equal(deltaRestoredHtml.includes('>3<'), true);
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      deltaEditedBiz
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'fieldDescriptions'
      )[0].props.value,
      deltaKeptFields
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      ''
    );

    // --- Scenario 3E: PUT 404 -> GET 503 (draft hidden, Lưu locked, Thử lại via GET) -> Retry GET 200 -> Retry again with PUT 404 -> GET 403 Forbidden revokes access ---
    // Re-seed spec on Delta so we can run a fresh Chỉnh sửa -> PUT 404 -> GET 503 -> Retry GET 200 -> PUT 404 -> GET 403
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Bỏ bản nháp')
    )[0].props.onClick();
    treeA = renderA();
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialogA).includes('Không tìm thấy đặc tả nghiệp vụ'), true);

    upstream.putSeedSpecification(wsAmbiguous404Id, {
      workspaceId: wsAmbiguous404Id,
      businessSpecification: 'Đặc tả Delta vòng kiểm tra mạng 503 và 403.',
      fieldDescriptions: 'txCode',
      knownAnomalyConditions: 'Cảnh báo cũ',
      version: 6,
      updatedAt: '2026-11-30T09:30:00Z',
    });

    findNodes(
      dialogA,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới đặc tả'
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    treeA = renderA();

    const hiddenCheckDraft = 'Nháp Delta dòng 1 lúc mạng chập chờn.\nNháp Delta dòng 2 (22h).';
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: hiddenCheckDraft } });
    findNodes(
      dialogA,
      (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
    )[0].props.onChange({ target: { value: '' } });
    treeA = renderA();

    upstream.deleteSeedSpecification(wsAmbiguous404Id);
    upstream.queueForcedResponse({
      method: 'GET',
      pathname: `/api/v1/workspaces/${wsAmbiguous404Id}`,
      status: 503,
      detail: 'Service unavailable',
    });

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirmA = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirmA) {
        findNodes(
          confirmA,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    // While GET failed with 503: draft is hidden (0 textareas, text not in HTML), Lưu is disabled, Thử lại button is shown!
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const checkFailedHtml = renderNodeHtml(dialogA);
    assert.equal(findNodes(dialogA, (n) => n.type === 'textarea').length, 0);
    assert.equal(checkFailedHtml.includes(hiddenCheckDraft), false);
    assert.equal(
      findNodes(dialogA, (n) => n.type === 'button' && n.props.type === 'submit')[0].props.disabled,
      true,
      'Save button must remain locked while draft is hidden'
    );

    const putsBeforeRetryGet = upstream.receivedRequests.filter((r) => r.method === 'PUT').length;
    findNodes(
      dialogA,
      (n) => n.type === 'button' && flattenText(n).includes('Thử lại')
    )[0].props.onClick();
    treeA = renderA();
    await bridgeA.flush();
    treeA = renderA();

    // Retry called GET only (0 additional PUTs, 0 POSTs) and restored all 3 fields + version 6!
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'PUT').length,
      putsBeforeRetryGet
    );
    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      hiddenCheckDraft
    );
    assert.equal(
      findNodes(
        dialogA,
        (n) => n.type === 'textarea' && n.props.name === 'knownAnomalyConditions'
      )[0].props.value,
      ''
    );
    assert.equal(renderNodeHtml(dialogA).includes('>6<'), true);

    // Now test PUT 404 -> GET 403 FORBIDDEN -> revokes access and wipes draft + stale enterprise info!
    upstream.queueForcedResponse({
      method: 'GET',
      pathname: `/api/v1/workspaces/${wsAmbiguous404Id}`,
      status: 403,
      contentType: 'application/json',
      jsonBody: { status: 403, error: 'Forbidden' },
    });
    findNodes(dialogA, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    treeA = renderA();
    {
      const confirm404 = findNodes(
        treeA,
        (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
      )[0];
      if (confirm404) {
        findNodes(
          confirm404,
          (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
        )[0].props.onClick();
        treeA = renderA();
      }
    }
    await bridgeA.flush();
    treeA = renderA();

    dialogA = findNodes(treeA, (n) => n.props?.role === 'dialog')[0];
    const forbiddenAfter404Html = renderNodeHtml(dialogA);
    assert.equal(forbiddenAfter404Html.includes(hiddenCheckDraft), false);
    assert.equal(forbiddenAfter404Html.includes('delta-edit-ambiguous404'), false);
    assert.equal(
      forbiddenAfter404Html.includes('Không có quyền xem hồ sơ doanh nghiệp'),
      true
    );
    assert.equal(findNodes(dialogA, (n) => n.type === 'textarea').length, 0);
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'POST').length,
      0,
      'Must NEVER convert failed PUT into POST'
    );
  } finally {
    harnessA.unmount();
    harnessB.unmount();
    await upstream.close();
  }
});

test('4. Đóng modal hoặc chuyển từ doanh nghiệp A sang B trong lúc đang lưu chỉnh sửa đặc tả không làm rò rỉ bản nháp hay phản hồi muộn của A sang B + kiểm toán tĩnh em dash', async () => {
  const { translations } = load('src/config/translations.ts');
  const idA = 'aaaa1111-1111-4111-8111-000000000001';
  const idB = 'bbbb2222-2222-4222-8222-000000000002';

  const wsA = {
    id: idA,
    workspaceKey: 'edit-race-a',
    enterpriseName: 'Doanh nghiệp Alpha Đang Sửa',
    contactName: 'Liên hệ Alpha',
    contactEmail: 'a@race.vn',
    contactPhone: null,
    version: 2,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T00:00:00Z',
  };
  const wsB = {
    id: idB,
    workspaceKey: 'edit-race-b',
    enterpriseName: 'Doanh nghiệp Beta Đích',
    contactName: 'Liên hệ Beta',
    contactEmail: 'b@race.vn',
    contactPhone: null,
    version: 4,
    createdAt: '2026-10-02T00:00:00Z',
    updatedAt: '2026-11-28T01:00:00Z',
  };

  let resolvePutA;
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
          loadPage: async () => ({
            items: [wsA, wsB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) => (id === idA ? wsA : wsB),
          loadSpecification: async (id) =>
            id === idA
              ? {
                  workspaceId: idA,
                  businessSpecification: 'Đặc tả ban đầu của Alpha',
                  fieldDescriptions: null,
                  knownAnomalyConditions: null,
                  version: 3,
                  updatedAt: '2026-11-29T09:00:00Z',
                }
              : {
                  workspaceId: idB,
                  businessSpecification: 'Đặc tả chuẩn của Beta ở version 8',
                  fieldDescriptions: 'betaField',
                  knownAnomalyConditions: null,
                  version: 8,
                  updatedAt: '2026-11-29T10:00:00Z',
                },
          saveSpecification: (id) => {
            if (id === idA) {
              return new Promise((resolve) => {
                resolvePutA = resolve;
              });
            }
            return Promise.resolve({
              workspaceId: idB,
              businessSpecification: 'Đặc tả chuẩn của Beta ở version 9',
              fieldDescriptions: 'betaField',
              knownAnomalyConditions: null,
              version: 9,
              updatedAt: '2026-11-30T10:00:00Z',
            });
          },
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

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
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'BẢN NHÁP SỬA CỦA ALPHA KHÔNG ĐƯỢC RÒ RỈ' } });
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderStaff();
    const confirmSlowA = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    findNodes(
      confirmSlowA,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0].props.onClick();
    tree = renderStaff();

    // Switch immediately to Enterprise B while A's PUT is still pending!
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

    // Late 200 OK from A arrives now -> must NEVER overwrite B's read state or open draft!
    resolvePutA({
      workspaceId: idA,
      businessSpecification: 'PHẢN HỒI MUỘN CỦA ALPHA KHÔNG ĐƯỢC ĐÈ LÊN BETA',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      version: 4,
      updatedAt: '2026-11-30T10:05:00Z',
    });
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const dialogBHtml = renderNodeHtml(dialog);
    assert.equal(dialogBHtml.includes('Doanh nghiệp Beta Đích'), true);
    assert.equal(dialogBHtml.includes('Đặc tả chuẩn của Beta ở version 8'), true);
    assert.equal(dialogBHtml.includes('BẢN NHÁP SỬA CỦA ALPHA'), false);
    assert.equal(dialogBHtml.includes('PHẢN HỒI MUỘN CỦA ALPHA'), false);

    // Open Chỉnh sửa on B -> must snapshot B's version 8 and B's text, never A's!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('>8<'), true);
    assert.equal(
      findNodes(
        dialog,
        (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
      )[0].props.value,
      'Đặc tả chuẩn của Beta ở version 8'
    );

    // Close modal cleanly
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'drawerCloseBtn'
    )[0].props.onClick();
    tree = renderStaff();
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
  } finally {
    harness.unmount();
  }

  // Sub-case 4B: PUT on A returns generic 404 -> GET detail of A is pending (draft hidden + Save locked) -> Staff switches to B before GET of A resolves -> late GET of A is ignored!
  const { WorkspaceServiceError } = load('src/services/workspaces.ts');
  let resolveAccessCheckA;
  let accessCheckModeForA = false;
  let putCalls4B = 0;
  let postCalls4B = 0;
  const harness4B = makeStatefulHarness();

  try {
    const { PlatformWorkspaceListView: View4B } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness4B.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'vi', t: translations.vi, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );

    const render4B = () =>
      harness4B.render(() =>
        View4B({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({
            items: [wsA, wsB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: (id) => {
            if (id === idA && accessCheckModeForA) {
              return new Promise((resolve) => {
                resolveAccessCheckA = resolve;
              });
            }
            return Promise.resolve(id === idA ? wsA : wsB);
          },
          loadSpecification: async (id) =>
            id === idA
              ? {
                  workspaceId: idA,
                  businessSpecification: 'Đối chiếu điện năng 21h.\nDòng 2 Alpha.',
                  fieldDescriptions: 'meterId',
                  knownAnomalyConditions: 'Cũ',
                  version: 3,
                  updatedAt: '2026-11-29T09:00:00Z',
                }
              : {
                  workspaceId: idB,
                  businessSpecification: 'Đặc tả riêng của Beta không bị đè.',
                  fieldDescriptions: 'betaField',
                  knownAnomalyConditions: null,
                  version: 8,
                  updatedAt: '2026-11-29T10:00:00Z',
                },
          createSpecification: async () => {
            postCalls4B += 1;
            throw new Error('Must never call POST');
          },
          saveSpecification: async (id) => {
            putCalls4B += 1;
            if (id === idA) {
              accessCheckModeForA = true;
              throw new WorkspaceServiceError('NOT_FOUND', 404);
            }
            return {
              workspaceId: idB,
              businessSpecification: 'Beta saved',
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              version: 9,
              updatedAt: '2026-11-30T10:00:00Z',
            };
          },
          searchDebounceMs: 0,
        })
      );

    let tree = render4B();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    const triggers = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    triggers[0].props.onClick();
    tree = render4B();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = render4B();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = render4B();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({
      target: { value: 'NHÁP 22H CỦA ALPHA ĐANG CHỜ KIỂM TRA QUYỀN\nDÒNG 2' },
    });
    tree = render4B();

    // Submit Lưu on A -> confirm -> PUT rejects with generic 404 -> GET detail of A stays pending!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = render4B();
    const confirm4B = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    findNodes(
      confirm4B,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Lưu thay đổi'
    )[0].props.onClick();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    // Verify while GET of A is pending: draft is temporarily hidden and Save button is locked!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(findNodes(dialog, (n) => n.type === 'textarea').length, 0);
    assert.equal(
      renderNodeHtml(dialog).includes('NHÁP 22H CỦA ALPHA ĐANG CHỜ KIỂM TRA QUYỀN'),
      false
    );
    assert.equal(
      findNodes(dialog, (n) => n.type === 'button' && n.props.type === 'submit')[0].props.disabled,
      true
    );

    // Now switch to Enterprise B while GET of A is STILL pending!
    triggers[1].props.onClick();
    tree = render4B();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = render4B();
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    // Now resolve the late GET detail of A -> must be completely ignored!
    resolveAccessCheckA(wsA);
    await new Promise((r) => setImmediate(r));
    tree = render4B();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const htmlB = renderNodeHtml(dialog);
    assert.equal(htmlB.includes('Doanh nghiệp Beta Đích'), true);
    assert.equal(htmlB.includes('Đặc tả riêng của Beta không bị đè.'), true);
    assert.equal(htmlB.includes('NHÁP 22H CỦA ALPHA'), false);
    assert.equal(
      htmlB.includes(
        'Chưa lưu được đặc tả. Bạn có thể sao chép nội dung vừa nhập hoặc bỏ bản nháp.'
      ),
      false
    );
    assert.equal(putCalls4B, 1);
    assert.equal(postCalls4B, 0);
  } finally {
    harness4B.unmount();
  }

  // Sub-case 4C: PUT 404 -> GET detail returns 401 SESSION_EXPIRED -> invokes onSessionExpired cleanly
  let expiredCalled4C = 0;
  const harness4C = makeStatefulHarness();
  try {
    const { PlatformWorkspaceListView: View4C } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: harness4C.mockReact,
        '@/context/LanguageContext': {
          useLanguage: () => ({ language: 'en', t: translations.en, toggleLanguage() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      }
    );
    let failGetWith401 = false;
    const render4C = () =>
      harness4C.render(() =>
        View4C({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({
            items: [wsA],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
          loadDetail: async () => {
            if (failGetWith401) {
              throw new WorkspaceServiceError('SESSION_EXPIRED', 401);
            }
            return wsA;
          },
          loadSpecification: async () => ({
            workspaceId: idA,
            businessSpecification: 'Spec A EN',
            fieldDescriptions: null,
            knownAnomalyConditions: null,
            version: 2,
            updatedAt: '2026-11-29T09:00:00Z',
          }),
          saveSpecification: async () => {
            failGetWith401 = true;
            throw new WorkspaceServiceError('NOT_FOUND', 404);
          },
          onSessionExpired: () => {
            expiredCalled4C += 1;
          },
          searchDebounceMs: 0,
        })
      );

    let tree = render4C();
    await new Promise((r) => setImmediate(r));
    tree = render4C();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = render4C();
    await new Promise((r) => setImmediate(r));
    tree = render4C();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Business specification')
    )[0].props.onClick();
    tree = render4C();
    await new Promise((r) => setImmediate(r));
    tree = render4C();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Edit')
    )[0].props.onClick();
    tree = render4C();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'textarea' && n.props.name === 'businessSpecification'
    )[0].props.onChange({ target: { value: 'Updated spec to trigger 401 save' } });
    tree = render4C();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = render4C();
    const confirm4C = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'workspace-spec-save-confirm-title'
    )[0];
    findNodes(
      confirm4C,
      (n) => n.type === 'button' && flattenText(n).trim() === 'Save changes'
    )[0].props.onClick();
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    tree = render4C();

    assert.equal(expiredCalled4C, 1);
    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
  } finally {
    harness4C.unmount();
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
    const specCopyJson = JSON.stringify(
      translations[lang].platformWorkspaces.detail.specification
    );
    assert.equal(specCopyJson.includes('\u2014'), false);
  }
});
