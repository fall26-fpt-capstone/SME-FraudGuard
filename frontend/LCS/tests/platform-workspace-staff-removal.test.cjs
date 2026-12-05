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
 * Contract-accurate local HTTP test double matching WorkspaceController,
 * WorkspaceServiceImpl (including remove), and AuthServiceImpl:
 * - GET /api/v1/workspaces
 * - GET /api/v1/workspaces/{id}
 * - PUT /api/v1/workspaces/{id}
 * - GET /api/v1/workspaces/{id}/history
 * - GET /api/v1/workspaces/{id}/eligible-staff
 * - GET /api/v1/workspaces/{id}/staff-assignments
 * - POST /api/v1/workspaces/{id}/staff-assignments
 * - DELETE /api/v1/workspaces/{id}/staff-assignments/{staffId}?version=N
 */
async function startContractWorkspaceStaffRemovalUpstream({
  workspaces = [],
  staffAccounts = [],
  initialAssignmentsByWorkspaceId = {},
  accounts = [],
} = {}) {
  const store = new Map(workspaces.map((w) => [w.id, { ...w }]));
  const staffDirectory = new Map(staffAccounts.map((s) => [s.id, { ...s }]));
  const assignmentsStore = new Map();
  const historyStore = new Map();

  for (const w of workspaces) {
    const initList = (initialAssignmentsByWorkspaceId[w.id] ?? []).map((a) => ({
      staffId: a.staffId,
      assignedAt: a.assignedAt,
      active: a.active !== false,
    }));
    assignmentsStore.set(w.id, initList);
    historyStore.set(w.id, []);
  }

  const accountMap = new Map(accounts.map((a) => [a.token, a]));
  const receivedRequests = [];
  let nextForcedDelete = null;

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ALLOWED_METADATA_KEYS = new Set([
    'version',
    'enterpriseName',
    'contactName',
    'contactEmail',
    'contactPhone',
  ]);
  const ALLOWED_ASSIGN_KEYS = new Set(['staffId', 'version']);

  const hasActiveAssignment = (wsId, staffId) =>
    (assignmentsStore.get(wsId) ?? []).some((a) => a.staffId === staffId && a.active);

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

      if (actor.mustChangePassword || actor.workspaceId !== null) {
        res.writeHead(403, { 'Content-Type': 'application/problem+json' });
        res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
        return;
      }

      if (req.method === 'GET' && parsedUrl.pathname === '/api/v1/workspaces') {
        if (actor.role !== 'PLATFORM_ADMIN' && actor.role !== 'IMPLEMENTATION_STAFF') {
          res.writeHead(403, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
          return;
        }
        const page = Number(parsedUrl.searchParams.get('page') ?? '0');
        const size = Number(parsedUrl.searchParams.get('size') ?? '20');
        const needle = (parsedUrl.searchParams.get('search') ?? '').trim().toLowerCase();
        const sorted = Array.from(store.values())
          .filter(
            (w) =>
              actor.role === 'PLATFORM_ADMIN' || hasActiveAssignment(w.id, actor.accountId)
          )
          .sort((a, b) => {
            if (a.enterpriseName !== b.enterpriseName) {
              return a.enterpriseName < b.enterpriseName ? -1 : 1;
            }
            return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
          });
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
        const segments = suffix.split('/').map((s) => decodeURIComponent(s));

        // Match /api/v1/workspaces/{id}/staff-assignments/{staffId}
        if (segments.length === 3 && segments[1] === 'staff-assignments') {
          const rawId = segments[0];
          const rawStaffId = segments[2];
          if (!UUID_RE.test(rawId) || !UUID_RE.test(rawStaffId)) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'Invalid UUID' }));
            return;
          }
          if (req.method !== 'DELETE') {
            res.writeHead(405, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 405, detail: 'Method not allowed' }));
            return;
          }
          if (actor.role !== 'PLATFORM_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
            return;
          }
          if (nextForcedDelete) {
            const forced = nextForcedDelete;
            nextForcedDelete = null;
            if (forced.dropSocket) {
              req.socket.destroy();
              return;
            }
            res.writeHead(forced.status, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: forced.status, detail: forced.detail }));
            return;
          }

          const rawVersion = parsedUrl.searchParams.get('version');
          if (rawVersion === null || !/^\d+$/.test(rawVersion)) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'version must be at least 0' }));
            return;
          }
          const version = Number(rawVersion);

          const existing = store.get(rawId);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          if (existing.version !== version) {
            res.writeHead(409, { 'Content-Type': 'application/problem+json' });
            res.end(
              JSON.stringify({ status: 409, detail: 'Record changed; reload before saving' })
            );
            return;
          }

          const wsAssignments = assignmentsStore.get(rawId) ?? [];
          const found = wsAssignments.find((a) => a.staffId === rawStaffId);
          if (!found || !found.active) {
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(
              JSON.stringify({
                workspaceId: rawId,
                staffId: rawStaffId,
                assigned: false,
                workspaceVersion: existing.version,
              })
            );
            return;
          }

          found.active = false;
          assignmentsStore.set(rawId, wsAssignments);

          const nowIso = new Date(Date.parse(existing.updatedAt) + 60_000).toISOString();
          const updatedWs = {
            ...existing,
            version: existing.version + 1,
            updatedAt: nowIso,
          };
          store.set(rawId, updatedWs);

          const events = historyStore.get(rawId) ?? [];
          events.push({
            id: crypto.randomUUID(),
            actorId: actor.accountId,
            action: 'STAFF_REMOVED',
            workspaceVersion: updatedWs.version,
            occurredAt: nowIso,
            details: { staffId: rawStaffId },
          });
          historyStore.set(rawId, events);

          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(
            JSON.stringify({
              workspaceId: rawId,
              staffId: rawStaffId,
              assigned: false,
              workspaceVersion: updatedWs.version,
            })
          );
          return;
        }

        let rawId = suffix;
        let subRoute = '';
        for (const candidate of ['/history', '/eligible-staff', '/staff-assignments']) {
          if (suffix.endsWith(candidate)) {
            rawId = suffix.slice(0, -candidate.length);
            subRoute = candidate;
            break;
          }
        }
        rawId = decodeURIComponent(rawId);

        if (!UUID_RE.test(rawId)) {
          res.writeHead(400, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ status: 400, detail: 'Invalid UUID' }));
          return;
        }

        if (subRoute === '/eligible-staff' && req.method === 'GET') {
          if (actor.role !== 'PLATFORM_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
            return;
          }
          if (!store.has(rawId)) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          const page = Number(parsedUrl.searchParams.get('page') ?? '0');
          const size = Number(parsedUrl.searchParams.get('size') ?? '20');
          const needle = (parsedUrl.searchParams.get('search') ?? '').trim().toLowerCase();
          const eligibleAll = Array.from(staffDirectory.values())
            .filter(
              (s) =>
                s.role === 'IMPLEMENTATION_STAFF' &&
                s.workspaceId === null &&
                s.enabled === true &&
                (!needle || s.loginName.toLowerCase().includes(needle))
            )
            .sort((a, b) => (a.loginName < b.loginName ? -1 : a.loginName > b.loginName ? 1 : 0))
            .map((s) => ({ id: s.id, loginName: s.loginName }));
          const totalElements = eligibleAll.length;
          const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
          const items = eligibleAll.slice(page * size, page * size + size);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ items, page, size, totalElements, totalPages }));
          return;
        }

        if (subRoute === '/staff-assignments' && req.method === 'GET') {
          if (actor.role !== 'PLATFORM_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
            return;
          }
          const existing = store.get(rawId);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          const page = Number(parsedUrl.searchParams.get('page') ?? '0');
          const size = Number(parsedUrl.searchParams.get('size') ?? '20');
          const activeList = (assignmentsStore.get(rawId) ?? [])
            .filter((a) => a.active)
            .sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt))
            .map((a) => ({ staffId: a.staffId, assignedAt: a.assignedAt }));
          const totalElements = activeList.length;
          const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
          const items = activeList.slice(page * size, page * size + size);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(
            JSON.stringify({
              items,
              workspaceVersion: existing.version,
              page,
              size,
              totalElements,
              totalPages,
            })
          );
          return;
        }

        if (subRoute === '/staff-assignments' && req.method === 'POST') {
          if (actor.role !== 'PLATFORM_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
            return;
          }
          for (const k of Object.keys(parsedBody ?? {})) {
            if (!ALLOWED_ASSIGN_KEYS.has(k)) {
              res.writeHead(400, { 'Content-Type': 'application/problem+json' });
              res.end(JSON.stringify({ status: 400, detail: 'Unknown property' }));
              return;
            }
          }
          const staffId = parsedBody?.staffId;
          const version = parsedBody?.version;
          if (
            typeof staffId !== 'string' ||
            !UUID_RE.test(staffId) ||
            typeof version !== 'number' ||
            !Number.isInteger(version) ||
            version < 0
          ) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'Validation failed' }));
            return;
          }
          const existing = store.get(rawId);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          if (existing.version !== version) {
            res.writeHead(409, { 'Content-Type': 'application/problem+json' });
            res.end(
              JSON.stringify({ status: 409, detail: 'Record changed; reload before saving' })
            );
            return;
          }
          const candidate = staffDirectory.get(staffId);
          if (
            !candidate ||
            candidate.role !== 'IMPLEMENTATION_STAFF' ||
            candidate.workspaceId !== null ||
            candidate.enabled !== true
          ) {
            res.writeHead(400, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 400, detail: 'Staff account is not eligible' }));
            return;
          }

          const wsAssignments = assignmentsStore.get(rawId) ?? [];
          const found = wsAssignments.find((a) => a.staffId === staffId);
          if (found && found.active) {
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(
              JSON.stringify({
                workspaceId: rawId,
                staffId,
                assigned: true,
                workspaceVersion: existing.version,
              })
            );
            return;
          }

          const nowIso = new Date(Date.parse(existing.updatedAt) + 60_000).toISOString();
          if (found) {
            found.active = true;
            found.assignedAt = nowIso;
          } else {
            wsAssignments.push({ staffId, assignedAt: nowIso, active: true });
          }
          assignmentsStore.set(rawId, wsAssignments);

          const updatedWs = {
            ...existing,
            version: existing.version + 1,
            updatedAt: nowIso,
          };
          store.set(rawId, updatedWs);

          const events = historyStore.get(rawId) ?? [];
          events.push({
            id: crypto.randomUUID(),
            actorId: actor.accountId,
            action: 'STAFF_ASSIGNED',
            workspaceVersion: updatedWs.version,
            occurredAt: nowIso,
            details: { staffId },
          });
          historyStore.set(rawId, events);

          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(
            JSON.stringify({
              workspaceId: rawId,
              staffId,
              assigned: true,
              workspaceVersion: updatedWs.version,
            })
          );
          return;
        }

        if (subRoute === '/history' && req.method === 'GET') {
          const existing = store.get(rawId);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          const page = Number(parsedUrl.searchParams.get('page') ?? '0');
          const size = Number(parsedUrl.searchParams.get('size') ?? '20');
          const events = [...(historyStore.get(rawId) ?? [])].sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
          );
          const totalElements = events.length;
          const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
          const items = events.slice(page * size, page * size + size);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ items, page, size, totalElements, totalPages }));
          return;
        }

        if (!subRoute && req.method === 'GET') {
          const existing = store.get(rawId);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(existing));
          return;
        }

        if (!subRoute && req.method === 'PUT') {
          if (actor.role !== 'PLATFORM_ADMIN') {
            res.writeHead(403, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 403, detail: 'Access denied' }));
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
            res.writeHead(404, { 'Content-Type': 'application/problem+json' });
            res.end(JSON.stringify({ status: 404, detail: 'Workspace not found' }));
            return;
          }
          if (existing.version !== parsedBody.version) {
            res.writeHead(409, { 'Content-Type': 'application/problem+json' });
            res.end(
              JSON.stringify({ status: 409, detail: 'Record changed; reload before saving' })
            );
            return;
          }
          const before = { ...existing };
          const nowIso = new Date(Date.parse(existing.updatedAt) + 60_000).toISOString();
          const updated = {
            ...existing,
            enterpriseName: parsedBody.enterpriseName.trim(),
            contactName: parsedBody.contactName.trim(),
            contactEmail: parsedBody.contactEmail.trim(),
            contactPhone:
              parsedBody.contactPhone == null ? null : parsedBody.contactPhone.trim(),
            version: existing.version + 1,
            updatedAt: nowIso,
          };
          store.set(rawId, updated);
          const events = historyStore.get(rawId) ?? [];
          events.push({
            id: crypto.randomUUID(),
            actorId: actor.accountId,
            action: 'METADATA_UPDATED',
            workspaceVersion: updated.version,
            occurredAt: nowIso,
            details: { before, after: { ...updated } },
          });
          historyStore.set(rawId, events);
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(updated));
          return;
        }
      }

      res.writeHead(405, { 'Content-Type': 'application/problem+json' });
      res.end(JSON.stringify({ status: 405, detail: 'Method not allowed' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    store,
    staffDirectory,
    assignmentsStore,
    historyStore,
    receivedRequests,
    forceNextDelete(opts) {
      nextForcedDelete = opts;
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

function renderNodeHtml(node) {
  if (!node || typeof node !== 'object') return String(node ?? '');
  return renderToStaticMarkup(node)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

test('BFF DELETE /api/workspaces/[id]/staff-assignments/[staffId]: validates UUIDs, version=0, CSRF, Origin, auth, status codes, headers, and zero token leakage', async () => {
  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = '99999999-1111-4111-8111-111111111111';
  const staffActorId = '88888888-1111-4111-8111-111111111111';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const staffActorToken = makeUnsignedTestJwt(staffActorId, crypto.randomUUID(), expSec);
  const expiredToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);

  const wsId = '11111111-1111-4111-8111-111111111111';
  const missingWsId = '11111111-1111-4111-8111-999999999999';
  const assignedStaffId = '22222222-2222-4222-8222-222222222222';
  const unassignedStaffId = '33333333-3333-4333-8333-333333333333';

  const upstream = await startContractWorkspaceStaffRemovalUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'alpha-co',
        enterpriseName: 'Alpha Enterprise',
        contactName: 'Liên hệ Alpha',
        contactEmail: 'alpha@example.vn',
        contactPhone: '0900000001',
        version: 0,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T07:00:00Z',
      },
    ],
    initialAssignmentsByWorkspaceId: {
      [wsId]: [
        {
          staffId: assignedStaffId,
          assignedAt: '2026-11-28T07:00:00Z',
          active: true,
        },
      ],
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
        token: staffActorToken,
        accountId: staffActorId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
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
      validateWorkspaceVersionParam,
      buildWorkspaceStaffRemoveUpstreamPath,
      handleWorkspaceStaffRemoveBridgeRequest,
    } = load('src/services/workspaces.ts');

    // Unit check on version=0 and invalid versions
    assert.deepEqual(validateWorkspaceVersionParam('0'), { ok: true, version: 0 });
    assert.deepEqual(validateWorkspaceVersionParam('12'), { ok: true, version: 12 });
    assert.equal(validateWorkspaceVersionParam(null).ok, false);
    assert.equal(validateWorkspaceVersionParam('').ok, false);
    assert.equal(validateWorkspaceVersionParam('-1').ok, false);
    assert.equal(validateWorkspaceVersionParam('1.5').ok, false);
    assert.equal(validateWorkspaceVersionParam('abc').ok, false);

    assert.equal(
      buildWorkspaceStaffRemoveUpstreamPath(wsId, assignedStaffId, 0),
      `/api/v1/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`
    );

    const env = { FRAUDGUARD_BACKEND_URL: upstream.baseUrl, NODE_ENV: 'development' };
    const makeDeleteHeaders = (overrides = {}) =>
      new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-fraudguard-csrf': '1',
        'sec-fetch-site': 'same-origin',
        cookie: `fg_access_token=${encodeURIComponent(adminToken)}`,
        ...overrides,
      });

    // Reject non-DELETE method
    const wrongMethod = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'POST',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders(),
      env,
    });
    assert.equal(wrongMethod.status, 405);

    // Reject missing CSRF header or cross-site origin before hitting upstream
    const missingCsrf = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `fg_access_token=${encodeURIComponent(adminToken)}`,
      }),
      env,
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(missingCsrf.body.errorCode, 'CSRF_REJECTED');

    const badOrigin = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders({ origin: 'https://evil.example' }),
      env,
    });
    assert.equal(badOrigin.status, 403);
    assert.equal(badOrigin.body.errorCode, 'CSRF_REJECTED');

    // Reject invalid workspaceId, invalid staffId, or missing/negative version before upstream
    for (const [badWs, badStaff, verQuery] of [
      ['not-a-uuid', assignedStaffId, '?version=0'],
      [wsId, 'not-a-staff-uuid', '?version=0'],
      [wsId, assignedStaffId, ''],
      [wsId, assignedStaffId, '?version=-1'],
    ]) {
      const badReq = await handleWorkspaceStaffRemoveBridgeRequest({
        method: 'DELETE',
        workspaceId: badWs,
        staffId: badStaff,
        requestUrl: `http://localhost:3000/api/workspaces/${badWs}/staff-assignments/${badStaff}${verQuery}`,
        headers: makeDeleteHeaders(),
        env,
      });
      assert.equal(badReq.status, 400);
      assert.equal(badReq.body.errorCode, 'VALIDATION_ERROR');
    }
    assert.equal(upstream.receivedRequests.length, 0);

    // 401 without cookie
    const unauth = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-fraudguard-csrf': '1',
      }),
      env,
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.body.errorCode, 'UNAUTHENTICATED');

    // 403 for IMPLEMENTATION_STAFF
    const forbidden = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders({
        cookie: `fg_access_token=${encodeURIComponent(staffActorToken)}`,
      }),
      env,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.errorCode, 'FORBIDDEN');

    // 404 for unknown workspace
    const notFound = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: missingWsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${missingWsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders(),
      env,
    });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.errorCode, 'NOT_FOUND');

    // Idempotent no-op when staff is not currently assigned at version=0
    const noopRes = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: unassignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${unassignedStaffId}?version=0`,
      headers: makeDeleteHeaders(),
      env,
    });
    assert.equal(noopRes.status, 200);
    assert.deepEqual(noopRes.body, {
      workspaceId: wsId,
      staffId: unassignedStaffId,
      assigned: false,
      workspaceVersion: 0,
    });

    // Active removal at version=0 -> returns assigned: false, workspaceVersion: 1
    const removeOk = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders(),
      env,
    });
    assert.equal(removeOk.status, 200);
    assert.deepEqual(removeOk.body, {
      workspaceId: wsId,
      staffId: assignedStaffId,
      assigned: false,
      workspaceVersion: 1,
    });
    assert.equal(JSON.stringify(removeOk.body).includes(adminToken), false);

    const lastUpstreamReq = upstream.receivedRequests.at(-1);
    assert.equal(lastUpstreamReq.method, 'DELETE');
    assert.equal(
      lastUpstreamReq.pathname,
      `/api/v1/workspaces/${wsId}/staff-assignments/${assignedStaffId}`
    );
    assert.equal(lastUpstreamReq.search, '?version=0');
    assert.equal(lastUpstreamReq.authHeader, `Bearer ${adminToken}`);

    // Stale version=0 now returns 409 CONFLICT
    const staleRemove = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=0`,
      headers: makeDeleteHeaders(),
      env,
    });
    assert.equal(staleRemove.status, 409);
    assert.equal(staleRemove.body.errorCode, 'CONFLICT');

    // Expired token -> 401 SESSION_EXPIRED + clears cookie
    const expiredRemove = await handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsId,
      staffId: assignedStaffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=1`,
      headers: makeDeleteHeaders({
        cookie: `fg_access_token=${encodeURIComponent(expiredToken)}`,
      }),
      env,
    });
    assert.equal(expiredRemove.status, 401);
    assert.equal(expiredRemove.body.errorCode, 'SESSION_EXPIRED');
    assert.match(expiredRemove.setCookie, /Max-Age=0/);

    // Verify Next.js route wrapper sets Cache-Control: no-store and Vary: Cookie
    const prevBase = process.env.FRAUDGUARD_BACKEND_URL;
    process.env.FRAUDGUARD_BACKEND_URL = upstream.baseUrl;
    try {
      const routeMod = load(
        'src/app/api/workspaces/[id]/staff-assignments/[staffId]/route.ts'
      );
      const routeRes = await routeMod.DELETE(
        new Request(
          `http://localhost:3000/api/workspaces/${wsId}/staff-assignments/${assignedStaffId}?version=1`,
          {
            method: 'DELETE',
            headers: makeDeleteHeaders(),
          }
        ),
        { params: Promise.resolve({ id: wsId, staffId: assignedStaffId }) }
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

test('Scenarios 1, 2, 3, 4 & 5a: remove Staff A while keeping Staff B, Cancel (0 requests), double-click guard (1 DELETE), 409 conflict reload without auto-DELETE, re-assign Staff A + History events, and Edit metadata after removal', async () => {
  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminAccountId = '99999999-0000-4000-8000-999999999999';
  const adminToken = makeUnsignedTestJwt(adminAccountId, crypto.randomUUID(), expSec);
  const adminCookie = `fg_access_token=${encodeURIComponent(adminToken)}`;

  const wsId = 'aaaaaaaa-1111-4111-8111-111111111111';
  const staffAId = '22222222-1111-4111-8111-000000000001';
  const staffBId = '22222222-1111-4111-8111-000000000002';

  const upstream = await startContractWorkspaceStaffRemovalUpstream({
    workspaces: [
      {
        id: wsId,
        workspaceKey: 'acme-commerce',
        enterpriseName: 'Acme Commerce VN',
        contactName: 'Liên hệ A',
        contactEmail: 'contact@acme.vn',
        contactPhone: '+84 909 000 111',
        version: 0,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-28T07:00:00Z',
      },
    ],
    staffAccounts: [
      {
        id: staffAId,
        loginName: 'impl.staff.an',
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
        enabled: true,
      },
      {
        id: staffBId,
        loginName: 'impl.staff.binh',
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
        enabled: true,
      },
    ],
    initialAssignmentsByWorkspaceId: {
      [wsId]: [
        {
          staffId: staffAId,
          assignedAt: '2026-11-28T06:55:00Z',
          active: true,
        },
        {
          staffId: staffBId,
          assignedAt: '2026-11-28T06:50:00Z',
          active: true,
        },
      ],
    },
    accounts: [
      {
        token: adminToken,
        accountId: adminAccountId,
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
      handleWorkspaceHistoryBridgeRequest,
      handleWorkspaceStaffAssignmentsBridgeRequest,
      handleWorkspaceEligibleStaffBridgeRequest,
      handleWorkspaceStaffAssignBridgeRequest,
      handleWorkspaceStaffRemoveBridgeRequest,
      handleWorkspaceUpdateBridgeRequest,
      fetchWorkspacePage,
      fetchWorkspaceDetail,
      fetchWorkspaceHistory,
      fetchWorkspaceStaffAssignments,
      fetchWorkspaceEligibleStaff,
      assignWorkspaceStaff,
      removeWorkspaceStaff,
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
          const segments = suffix.split('/').map((s) => decodeURIComponent(s));
          if (segments.length === 3 && segments[1] === 'staff-assignments') {
            result = await handleWorkspaceStaffRemoveBridgeRequest({
              method,
              workspaceId: segments[0],
              staffId: segments[2],
              requestUrl: fullUrl,
              headers,
              env,
            });
          } else if (suffix.endsWith('/history')) {
            result = await handleWorkspaceHistoryBridgeRequest({
              method,
              workspaceId: decodeURIComponent(suffix.slice(0, -'/history'.length)),
              requestUrl: fullUrl,
              headers,
              env,
            });
          } else if (suffix.endsWith('/eligible-staff')) {
            result = await handleWorkspaceEligibleStaffBridgeRequest({
              method,
              workspaceId: decodeURIComponent(suffix.slice(0, -'/eligible-staff'.length)),
              requestUrl: fullUrl,
              headers,
              env,
            });
          } else if (suffix.endsWith('/staff-assignments')) {
            const wsUuid = decodeURIComponent(suffix.slice(0, -'/staff-assignments'.length));
            if (method === 'POST') {
              result = await handleWorkspaceStaffAssignBridgeRequest({
                method: 'POST',
                workspaceId: wsUuid,
                requestUrl: fullUrl,
                headers,
                readBodyText: async () => String(init.body ?? ''),
                env,
              });
            } else {
              result = await handleWorkspaceStaffAssignmentsBridgeRequest({
                method: 'GET',
                workspaceId: wsUuid,
                requestUrl: fullUrl,
                headers,
                env,
              });
            }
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
          loadPage: (q, opts) => fetchWorkspacePage(q, { ...opts, fetchImpl: bridgeFetch }),
          loadDetail: (id, opts) => fetchWorkspaceDetail(id, { ...opts, fetchImpl: bridgeFetch }),
          loadHistory: (id, q, opts) =>
            fetchWorkspaceHistory(id, q, { ...opts, fetchImpl: bridgeFetch }),
          loadStaffAssignments: (id, q, opts) =>
            fetchWorkspaceStaffAssignments(id, q, { ...opts, fetchImpl: bridgeFetch }),
          loadEligibleStaff: (id, q, opts) =>
            fetchWorkspaceEligibleStaff(id, q, { ...opts, fetchImpl: bridgeFetch }),
          assignStaff: (id, payload, opts) =>
            assignWorkspaceStaff(id, payload, { ...opts, fetchImpl: bridgeFetch }),
          removeStaff: (id, payload, opts) =>
            removeWorkspaceStaff(id, payload, { ...opts, fetchImpl: bridgeFetch }),
          saveMetadata: (id, payload, opts) =>
            updateWorkspaceMetadata(id, payload, { ...opts, fetchImpl: bridgeFetch }),
          searchDebounceMs: 0,
        })
      );

    // 1) Initial workspace list load -> open Enterprise detail -> open Staff assignments
    let tree = renderView();
    await flushAll();
    tree = renderView();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    let dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 1);

    findNodes(
      dialogs[0],
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Nhân sự phụ trách')
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const staffPanelHtmlInitial = renderNodeHtml(dialogs[0]);
    assert.equal(staffPanelHtmlInitial.includes('impl.staff.an'), true);
    assert.equal(staffPanelHtmlInitial.includes('impl.staff.binh'), true);
    assert.equal(staffPanelHtmlInitial.includes('2 nhân sự'), true);

    // Both A and B initially show "Đang phụ trách" in eligible candidates
    const countBadges = (html, text) => html.split(text).length - 1;
    assert.equal(countBadges(staffPanelHtmlInitial, 'Đang phụ trách'), 2);

    // Scenario 2a: Click "Gỡ phân công" on Staff A -> confirmation dialog opens -> Click "Hủy" -> 0 DELETE requests!
    const removeButtonsInitial = findNodes(
      dialogs[0],
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    );
    assert.equal(removeButtonsInitial.length, 2);
    assert.match(removeButtonsInitial[0].props['aria-label'], /impl\.staff\.an/);
    assert.match(removeButtonsInitial[0].props['aria-label'], new RegExp(staffAId));

    removeButtonsInitial[0].props.onClick();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 2, 'Stacked confirmation dialog must open');
    const confirmHtml = renderNodeHtml(dialogs[1]);
    assert.equal(confirmHtml.includes(`impl.staff.an (${staffAId})`), true);
    assert.equal(confirmHtml.includes('Acme Commerce VN'), true);

    const cancelConfirmBtn = findNodes(
      dialogs[1],
      (n) => n.type === 'button' && n.props.children === 'Hủy'
    )[0];
    cancelConfirmBtn.props.onClick();
    tree = renderView();

    assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 1);
    assert.equal(
      upstream.receivedRequests.filter((r) => r.method === 'DELETE').length,
      0,
      'Clicking Cancel must send 0 DELETE requests'
    );

    // Scenario 1 & 2b: Open confirmation for Staff A again -> rapid double-click confirm -> only 1 DELETE sent!
    const removeBtnA = findNodes(
      findNodes(tree, (n) => n.props?.role === 'dialog')[0],
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    )[0];
    removeBtnA.props.onClick();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const dangerConfirmBtn = findNodes(
      dialogs[1],
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0];

    // Rapid double-click!
    dangerConfirmBtn.props.onClick();
    dangerConfirmBtn.props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();
    await flushAll();
    tree = renderView();

    const deleteReqsAfterRemoveA = upstream.receivedRequests.filter((r) => r.method === 'DELETE');
    assert.equal(deleteReqsAfterRemoveA.length, 1, 'Double-click must only send 1 DELETE');
    assert.equal(
      deleteReqsAfterRemoveA[0].pathname,
      `/api/v1/workspaces/${wsId}/staff-assignments/${staffAId}`
    );
    assert.equal(deleteReqsAfterRemoveA[0].search, '?version=0');

    // Verify reloaded list keeps Staff B assigned, removes Staff A, and clears "Đang phụ trách" badge on Staff A!
    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 1, 'Confirmation modal closed after 200 OK');
    const afterRemoveAHtml = renderNodeHtml(dialogs[0]);
    assert.equal(afterRemoveAHtml.includes('1 nhân sự'), true);
    assert.equal(afterRemoveAHtml.includes('Đã gỡ phân công nhân sự khỏi doanh nghiệp.'), true);

    const remainingRemoveBtns = findNodes(
      dialogs[0],
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    );
    assert.equal(remainingRemoveBtns.length, 1);
    assert.match(remainingRemoveBtns[0].props['aria-label'], new RegExp(staffBId));
    assert.equal(countBadges(afterRemoveAHtml, 'Đang phụ trách'), 1);

    // Scenario 3: Concurrent update while confirmation is open -> bound version is preserved -> 409 reloads list without auto-DELETE!
    // Currently workspaceVersion = 1. Open confirmation on Staff B (boundVersion = 1).
    remainingRemoveBtns[0].props.onClick();
    tree = renderView();
    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 2);

    // Simulate another Platform Admin modifying workspace metadata concurrently (version 1 -> 2)
    const concurrentWs = upstream.store.get(wsId);
    upstream.store.set(wsId, {
      ...concurrentWs,
      contactPhone: '+84 909 222 333',
      version: 2,
      updatedAt: '2026-11-28T07:05:00Z',
    });

    // Even if a background assignments refresh happened while confirm was open, boundVersion stays 1!
    findNodes(
      dialogs[0],
      (n) => n.type === 'button' && n.props['aria-label'] === 'Làm mới danh sách phụ trách'
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 2);
    findNodes(
      dialogs[1],
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();
    await flushAll();
    tree = renderView();

    const allDeletesAfterConflict = upstream.receivedRequests.filter((r) => r.method === 'DELETE');
    assert.equal(
      allDeletesAfterConflict.length,
      2,
      'Must send only the single 409 DELETE and 0 automatic retry DELETEs'
    );
    assert.equal(
      allDeletesAfterConflict[1].search,
      '?version=1',
      'Must send boundVersion=1 from when confirmation opened, never swapping in version=2 silently'
    );

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    assert.equal(dialogs.length, 1, 'Confirmation closed on 409 so user reviews fresh list');
    const conflictHtml = renderNodeHtml(dialogs[0]);
    assert.equal(
      conflictHtml.includes('Hệ thống đã tải lại trạng thái hiện tại; hãy kiểm tra lại danh sách'),
      true
    );
    // Staff B is still assigned on the reloaded list
    assert.equal(
      findNodes(
        dialogs[0],
        (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
      ).length,
      1
    );

    // Scenario 4: Re-assign Staff A (who was removed earlier) -> succeeds -> History shows STAFF_ASSIGNED and STAFF_REMOVED!
    const radioInputs = findNodes(
      dialogs[0],
      (n) => n.type === 'input' && n.props.type === 'radio'
    );
    const staffARadio = radioInputs.find((r) => r.props.value === staffAId);
    assert.ok(staffARadio, 'Removed Staff A must still appear in eligible-staff and be selectable');
    assert.equal(staffARadio.props.disabled, false);

    staffARadio.props.onChange();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const assignBtn = findNodes(
      dialogs[0],
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('"Phân công"') &&
        n.props.className === 'btnPrimary'
    )[0];
    assert.equal(assignBtn.props.disabled, false);
    assignBtn.props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const afterReassignHtml = renderNodeHtml(dialogs[0]);
    assert.equal(afterReassignHtml.includes('2 nhân sự'), true);
    assert.equal(afterReassignHtml.includes('Đã phân công nhân sự phụ trách doanh nghiệp.'), true);

    // Open History right inside the same modal!
    findNodes(
      dialogs[0],
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Lịch sử')
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    // Expand both history rows to inspect target staffId vs actorId
    const expandBtns = findNodes(
      dialogs[0],
      (n) => n.type === 'button' && n.props.className === 'workspaceHistoryToggleBtn'
    );
    assert.equal(expandBtns.length, 2);
    expandBtns[0].props.onClick();
    expandBtns[1].props.onClick();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const historyHtml = renderNodeHtml(dialogs[0]);
    assert.equal(historyHtml.includes('Phân công nhân sự'), true);
    assert.equal(historyHtml.includes('Gỡ phân công'), true);
    assert.equal(historyHtml.includes(staffAId), true);
    assert.equal(historyHtml.includes(adminAccountId), true);
    assert.ok(
      historyHtml.indexOf('Phân công nhân sự') < historyHtml.indexOf('Gỡ phân công'),
      'Newest event (re-assignment) must appear before earlier removal event'
    );

    // Scenario 5a: Return to enterprise info, remove Staff B (v3 -> v4), then open Edit metadata -> uses matching v4!
    findNodes(
      dialogs[0],
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    findNodes(
      dialogs[0],
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Nhân sự phụ trách')
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const removeBBtn = findNodes(
      dialogs[0],
      (n) =>
        n.type === 'button' &&
        n.props.className === 'workspaceStaffRemoveBtn' &&
        n.props['aria-label'].includes(staffBId)
    )[0];
    removeBBtn.props.onClick();
    tree = renderView();
    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    findNodes(
      dialogs[1],
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();
    await flushAll();
    tree = renderView();

    // Go back to enterprise info -> click Chỉnh sửa -> save updated contactName -> PUT uses version 4!
    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    findNodes(
      dialogs[0],
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    findNodes(
      dialogs[0],
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    const phoneInput = findNodes(
      dialogs[0],
      (n) => n.type === 'input' && n.props.name === 'contactPhone'
    )[0];
    // Must reflect the refreshed phone '+84 909 222 333' from version 2+, NOT stale '+84 909 000 111'!
    assert.equal(phoneInput.props.value, '+84 909 222 333');

    phoneInput.props.onChange({ target: { value: '+84 909 888 999' } });
    tree = renderView();

    dialogs = findNodes(tree, (n) => n.props?.role === 'dialog');
    findNodes(dialogs[0], (n) => n.type === 'form')[0].props.onSubmit({
      preventDefault() {},
    });
    tree = renderView();
    const editConfirm1 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title'
    )[0];
    assert.ok(editConfirm1, 'Edit submit must open confirmation dialog');
    findNodes(editConfirm1, (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Lưu thay đổi'))[0].props.onClick();
    tree = renderView();
    await flushAll();
    tree = renderView();

    const putReqs = upstream.receivedRequests.filter((r) => r.method === 'PUT');
    assert.equal(putReqs.length, 1);
    assert.equal(putReqs[0].body.version, 4);
    assert.equal(putReqs[0].body.contactPhone, '+84 909 888 999');
  } finally {
    harness.unmount();
    await upstream.close();
  }
});

test('Scenario 5b (PR #17 An -> Bình regression with Staff removal): removing Staff never stamps new workspaceVersion onto stale contactName "An"', async () => {
  const { translations } = load('src/config/translations.ts');
  const harness = makeStatefulHarness();

  const wsId = 'aaaaaaaa-5555-4555-8555-555555555555';
  const staffId = '22222222-5555-4555-8555-555555555555';

  let serverRecord = {
    id: wsId,
    workspaceKey: 'sao-viet',
    enterpriseName: 'Công ty Sao Việt',
    contactName: 'An',
    contactEmail: 'contact@saoviet.vn',
    contactPhone: '0901111111',
    version: 3,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };
  let staffActive = true;
  const putPayloads = [];

  // Delay background detail refresh slightly so we ALSO test clicking Chỉnh sửa while detail sync is still in-flight!
  let holdNextDetailRefresh = false;
  let resolveHeldDetailRefresh = null;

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
          loadPage: async () => ({
            items: [{ ...serverRecord }],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
          loadDetail: () => {
            if (holdNextDetailRefresh) {
              holdNextDetailRefresh = false;
              return new Promise((resolve) => {
                resolveHeldDetailRefresh = () => resolve({ ...serverRecord });
              });
            }
            return Promise.resolve({ ...serverRecord });
          },
          loadStaffAssignments: async () => ({
            items: staffActive
              ? [{ staffId, assignedAt: '2026-11-28T07:30:00Z' }]
              : [],
            workspaceVersion: serverRecord.version,
            page: 0,
            size: 20,
            totalElements: staffActive ? 1 : 0,
            totalPages: staffActive ? 1 : 0,
          }),
          loadEligibleStaff: async () => ({
            items: [{ id: staffId, loginName: 'staff.saoviet' }],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
          removeStaff: async (_id, payload) => {
            assert.equal(payload.version, serverRecord.version);
            staffActive = false;
            serverRecord = {
              ...serverRecord,
              version: serverRecord.version + 1,
              updatedAt: '2026-11-28T08:10:00Z',
            };
            return {
              workspaceId: wsId,
              staffId,
              assigned: false,
              workspaceVersion: serverRecord.version,
            };
          },
          saveMetadata: async (_id, payload) => {
            putPayloads.push({ ...payload });
            assert.equal(payload.version, serverRecord.version);
            serverRecord = {
              ...serverRecord,
              ...payload,
              version: serverRecord.version + 1,
            };
            return { ...serverRecord };
          },
          searchDebounceMs: 0,
        })
      );

    // 1. Admin A opens detail at version=3, contactName="An"
    let tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // 2. Admin B updates contactName to "Bình" -> version=4 on BE
    serverRecord = {
      ...serverRecord,
      contactName: 'Bình',
      version: 4,
      updatedAt: '2026-11-28T08:05:00Z',
    };

    // 3. Admin A opens Nhân sự phụ trách (loads workspaceVersion=4) and removes Staff (bumps to workspaceVersion=5),
    // while holding the detail refresh so we verify Chỉnh sửa waits for complete detail at v5!
    holdNextDetailRefresh = true;
    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Nhân sự phụ trách')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Release first refresh (for v4) and hold the v5 refresh triggered by removeStaff!
    resolveHeldDetailRefresh?.();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    holdNextDetailRefresh = true;
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    )[0].props.onClick();
    tree = renderView();

    const confirmDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[1];
    findNodes(
      confirmDialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // 4. Admin A immediately returns to Thông tin doanh nghiệp and clicks Chỉnh sửa BEFORE v5 detail refresh finishes
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Chỉnh sửa')
    )[0].props.onClick();
    tree = renderView();

    // Form must NOT open with stale v4; wait for v5 detail refresh to complete
    resolveHeldDetailRefresh?.();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const contactNameInput = findNodes(
      dialog,
      (n) => n.type === 'input' && n.props.name === 'contactName'
    )[0];
    assert.equal(contactNameInput.props.value, 'Bình');

    const contactPhoneInput = findNodes(
      dialog,
      (n) => n.type === 'input' && n.props.name === 'contactPhone'
    )[0];
    contactPhoneInput.props.onChange({ target: { value: '0909999999' } });
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    tree = renderView();
    const editConfirm2 = findNodes(
      tree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-labelledby'] === 'platform-workspace-edit-confirm-title'
    )[0];
    assert.ok(editConfirm2, 'Edit submit must open confirmation dialog');
    findNodes(editConfirm2, (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Lưu thay đổi'))[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    assert.equal(putPayloads.length, 1);
    assert.equal(putPayloads[0].contactName, 'Bình', 'Must NEVER overwrite Bình with stale An');
    assert.equal(putPayloads[0].contactPhone, '0909999999');
    assert.equal(putPayloads[0].version, 5);
  } finally {
    harness.unmount();
  }
});

test('Scenario 6: clamps pagination when removing last row on Page 2, handles disconnect reload honestly without auto-DELETE, handles staff absent from eligible-staff, isolates Workspace A -> B switch, and passes static antislop audit', async () => {
  const { translations } = load('src/config/translations.ts');
  const { WorkspaceServiceError } = load('src/services/workspaces.ts');
  const harness = makeStatefulHarness();

  const wsAId = 'aaaaaaaa-6666-4666-8666-000000000001';
  const wsBId = 'aaaaaaaa-6666-4666-8666-000000000002';

  const wsADetail = {
    id: wsAId,
    workspaceKey: 'ws-a',
    enterpriseName: 'Workspace Alpha',
    contactName: 'Liên hệ Alpha',
    contactEmail: 'alpha@example.vn',
    contactPhone: null,
    version: 10,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };
  const wsBDetail = {
    id: wsBId,
    workspaceKey: 'ws-b',
    enterpriseName: 'Workspace Beta',
    contactName: 'Liên hệ Beta',
    contactEmail: 'beta@example.vn',
    contactPhone: null,
    version: 2,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
  };

  // 11 assigned staff on Workspace A so size=10 has Page 1 (10 rows) and Page 2 (1 row: disabledStaff11)
  const elevenStaff = Array.from({ length: 11 }, (_, idx) => ({
    staffId: `44444444-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
    assignedAt: new Date(Date.parse('2026-11-28T07:00:00Z') - idx * 60_000).toISOString(),
  }));
  const lastRowStaffId = elevenStaff[10].staffId; // Not in eligible-staff (e.g. disabled account)!

  let activeWsAStaff = [...elevenStaff];
  let wsAVersion = 10;
  const deleteCalls = [];
  const assignmentsQueries = [];
  let removeImpl = null;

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
          loadPage: async () => ({
            items: [{ ...wsADetail, version: wsAVersion }, { ...wsBDetail }],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: async (id) =>
            id === wsAId ? { ...wsADetail, version: wsAVersion } : { ...wsBDetail },
          loadStaffAssignments: async (id, query) => {
            assignmentsQueries.push({ id, ...query });
            if (id === wsBId) {
              return {
                items: [],
                workspaceVersion: wsBDetail.version,
                page: 0,
                size: query.size ?? 10,
                totalElements: 0,
                totalPages: 0,
              };
            }
            const size = query.size ?? 10;
            const page = query.page ?? 0;
            const totalElements = activeWsAStaff.length;
            const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
            const items = activeWsAStaff.slice(page * size, page * size + size);
            return {
              items,
              workspaceVersion: wsAVersion,
              page,
              size,
              totalElements,
              totalPages,
            };
          },
          loadEligibleStaff: async () => ({
            items: [{ id: elevenStaff[0].staffId, loginName: 'staff.one' }],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
          removeStaff: (id, payload, opts) => {
            deleteCalls.push({ id, ...payload });
            return removeImpl(id, payload, opts);
          },
          searchDebounceMs: 0,
        })
      );

    let tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Open Workspace A -> Nhân sự phụ trách -> switch page size to 10 -> navigate to Page 2 (page=1)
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
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Nhân sự phụ trách')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const assignedSizeSelect = findNodes(
      dialog,
      (n) => n.type === 'select' && n.props['aria-label'] === 'Số nhân sự phụ trách mỗi trang'
    )[0];
    assignedSizeSelect.props.onChange({ target: { value: '10' } });
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const page2Btn = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Chuyển tới trang 2'
    )[0];
    page2Btn.props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Page 2 shows the single 11th staff (not in eligible-staff -> displays UUID only, no invented name!)
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const removeLastRowBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    )[0];
    assert.equal(removeLastRowBtn.props['aria-label'], `Gỡ phân công nhân sự ${lastRowStaffId}`);

    // 6a) Disconnect (503) during DELETE -> shows reload button, 0 auto-DELETE
    removeImpl = async () => {
      throw new WorkspaceServiceError('UPSTREAM_UNAVAILABLE', 503);
    };
    removeLastRowBtn.props.onClick();
    tree = renderView();
    let confirmDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[1];
    assert.equal(
      renderNodeHtml(confirmDialog).includes(
        `Gỡ phân công nhân sự ${lastRowStaffId} khỏi doanh nghiệp Workspace Alpha?`
      ),
      true
    );
    findNodes(
      confirmDialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    assert.equal(deleteCalls.length, 1);
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const reloadAfterDisconnectBtn = findNodes(
      dialog,
      (n) =>
        n.type === 'button' &&
        JSON.stringify(n.props.children).includes('Tải lại trạng thái hiện tại')
    )[0];
    assert.ok(reloadAfterDisconnectBtn);
    reloadAfterDisconnectBtn.props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();
    assert.equal(deleteCalls.length, 1, 'Reloading status after disconnect must send 0 DELETEs');

    // 6b) Go back to Page 2 and remove the sole row on Page 2 -> clamps back to Page 1 (page=0)!
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props['aria-label'] === 'Chuyển tới trang 2'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    removeImpl = async () => {
      activeWsAStaff = activeWsAStaff.filter((s) => s.staffId !== lastRowStaffId);
      wsAVersion += 1;
      return {
        workspaceId: wsAId,
        staffId: lastRowStaffId,
        assigned: false,
        workspaceVersion: wsAVersion,
      };
    };

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    )[0].props.onClick();
    tree = renderView();
    confirmDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[1];
    findNodes(
      confirmDialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const clampedHtml = renderNodeHtml(dialog);
    assert.equal(
      clampedHtml.includes('Hiển thị 1-10 trên tổng số 10 nhân sự phụ trách · Trang 1/1'),
      true,
      'Removing the last row of Page 2 must clamp pagination cleanly back to Page 1'
    );

    // 6c) Switch Workspace A -> Workspace B while a slow DELETE on Workspace A is in-flight -> late result discarded!
    let resolveSlowDeleteA = null;
    removeImpl = () =>
      new Promise((resolve) => {
        resolveSlowDeleteA = resolve;
      });

    findNodes(
      dialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
    )[0].props.onClick();
    tree = renderView();
    confirmDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[1];
    findNodes(
      confirmDialog,
      (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
    )[0].props.onClick();
    tree = renderView();

    // Close Workspace A modal and open Workspace B modal + Staff panel
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(dialog, (n) => n.type === 'button' && n.props.children === 'Đóng')[0].props.onClick();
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
      (n) => n.type === 'button' && JSON.stringify(n.props.children).includes('Nhân sự phụ trách')
    )[0].props.onClick();
    tree = renderView();
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    // Resolve slow DELETE from Workspace A late!
    resolveSlowDeleteA({
      workspaceId: wsAId,
      staffId: elevenStaff[0].staffId,
      assigned: false,
      workspaceVersion: 99,
    });
    await new Promise((r) => setImmediate(r));
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const wsBHtml = renderNodeHtml(dialog);
    assert.equal(wsBHtml.includes('Workspace Beta'), true);
    assert.equal(
      wsBHtml.includes('Đã gỡ phân công nhân sự khỏi doanh nghiệp.'),
      false,
      'Workspace A removal result must never leak into Workspace B'
    );
    assert.equal(wsBHtml.includes('Chưa có nhân sự phụ trách'), true);
  } finally {
    harness.unmount();
  }

  // Static audit: zero em dashes (\u2014) and zero demo imports across all touched files
  for (const rel of [
    'src/types/workspace.ts',
    'src/services/workspaces.ts',
    'src/app/api/workspaces/[id]/staff-assignments/[staffId]/route.ts',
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
});

test('Regression: 403 FORBIDDEN when reloading status after DELETE disconnect clears stale assigned rows, hides network banner, shows view-permission state, leaves removal outcome open, and keeps DELETE count = 1', async () => {
  const { translations } = load('src/config/translations.ts');
  const { WorkspaceServiceError } = load('src/services/workspaces.ts');

  for (const lang of ['vi', 'en']) {
    const harness = makeStatefulHarness();
    const t = translations[lang];
    const staffCopy = t.platformWorkspaces.detail.staff;

    const wsId = 'aaaaaaaa-7777-4777-8777-777777777777';
    const staffAId = '22222222-7777-4777-8777-000000000001';
    const wsDetail = {
      id: wsId,
      workspaceKey: 'minh-phat',
      enterpriseName: 'Công ty Minh Phát',
      contactName: 'Liên hệ Minh Phát',
      contactEmail: 'contact@minhphat.vn',
      contactPhone: '0907777777',
      version: 2,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-28T09:00:00Z',
    };

    let shouldForbidAssignmentsGet = false;
    const deleteCalls = [];

    try {
      const { PlatformWorkspaceListView } = load(
        'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
        {
          react: harness.mockReact,
          '@/context/LanguageContext': {
            useLanguage: () => ({ language: lang, t, toggleLanguage() {} }),
          },
          '@/hooks/useDialogFocus': {
            useDialogFocus: () => ({ current: null }),
          },
        }
      );

      const renderView = () =>
        harness.render(() =>
          PlatformWorkspaceListView({
            loadPage: async () => ({
              items: [{ ...wsDetail }],
              page: 0,
              size: 20,
              totalElements: 1,
              totalPages: 1,
            }),
            loadDetail: async () => ({ ...wsDetail }),
            loadStaffAssignments: async () => {
              if (shouldForbidAssignmentsGet) {
                throw new WorkspaceServiceError('FORBIDDEN', 403, 'Access denied');
              }
              return {
                items: [
                  {
                    staffId: staffAId,
                    assignedAt: '2026-11-28T08:30:00Z',
                  },
                ],
                workspaceVersion: wsDetail.version,
                page: 0,
                size: 20,
                totalElements: 1,
                totalPages: 1,
              };
            },
            loadEligibleStaff: async () => ({
              items: [{ id: staffAId, loginName: 'impl.staff.alpha' }],
              page: 0,
              size: 20,
              totalElements: 1,
              totalPages: 1,
            }),
            removeStaff: async (id, payload) => {
              deleteCalls.push({ id, ...payload });
              throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
            },
            searchDebounceMs: 0,
          })
        );

      // 1. Open workspace detail -> Nhân sự phụ trách with Staff A assigned, then confirm removing Staff A
      let tree = renderView();
      await new Promise((r) => setImmediate(r));
      tree = renderView();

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
          JSON.stringify(n.props.children).includes(staffCopy.openBtn)
      )[0].props.onClick();
      tree = renderView();
      await new Promise((r) => setImmediate(r));
      tree = renderView();

      dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
      const beforeHtml = renderNodeHtml(dialog);
      assert.equal(beforeHtml.includes(staffAId), true);
      assert.equal(
        findNodes(
          dialog,
          (n) => n.type === 'li' && n.props.className === 'workspaceStaffAssignedRow'
        ).length,
        1
      );

      findNodes(
        dialog,
        (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
      )[0].props.onClick();
      tree = renderView();

      const confirmDialog = findNodes(tree, (n) => n.props?.role === 'dialog')[1];
      findNodes(
        confirmDialog,
        (n) => n.type === 'button' && n.props.className === 'workspaceConfirmDangerBtn'
      )[0].props.onClick();
      tree = renderView();
      await new Promise((r) => setImmediate(r));
      tree = renderView();

      // 2. Disconnect occurred after sending DELETE -> verify disconnect message + reload button
      assert.equal(deleteCalls.length, 1);
      dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
      const disconnectedHtml = renderNodeHtml(dialog);
      assert.equal(
        disconnectedHtml.includes(staffCopy.remove.errors.removeUnavailable),
        true
      );

      const reloadBtn = findNodes(
        dialog,
        (n) =>
          n.type === 'button' &&
          JSON.stringify(n.props.children).includes(
            staffCopy.assign.reloadCurrentStatusBtn
          )
      )[0];
      assert.ok(reloadBtn);

      // 3. Make subsequent GET /staff-assignments return 403 FORBIDDEN and click "Tải lại trạng thái hiện tại"
      shouldForbidAssignmentsGet = true;
      reloadBtn.props.onClick();
      tree = renderView();
      await new Promise((r) => setImmediate(r));
      tree = renderView();

      dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
      const forbiddenHtml = renderNodeHtml(dialog);

      // View-permission forbidden state is shown
      assert.equal(
        forbiddenHtml.includes(staffCopy.assigned.states.forbiddenTitle),
        true,
        `Expected forbiddenTitle in ${lang}`
      );
      assert.equal(
        forbiddenHtml.includes(staffCopy.assigned.states.forbiddenDesc),
        true,
        `Expected forbiddenDesc in ${lang}`
      );

      // Old assigned row of Staff A and its Remove button are hidden
      assert.equal(
        findNodes(
          dialog,
          (n) => n.type === 'li' && n.props.className === 'workspaceStaffAssignedRow'
        ).length,
        0,
        'Stale assigned row of Staff A must be hidden when GET returns 403'
      );
      assert.equal(
        findNodes(
          dialog,
          (n) => n.type === 'button' && n.props.className === 'workspaceStaffRemoveBtn'
        ).length,
        0
      );

      // Disconnect message and reload-status button have disappeared
      assert.equal(
        forbiddenHtml.includes(staffCopy.remove.errors.removeUnavailable),
        false,
        'Network disconnect message must disappear after 403 reload'
      );
      assert.equal(
        findNodes(
          dialog,
          (n) =>
            n.type === 'button' &&
            JSON.stringify(n.props.children).includes(
              staffCopy.assign.reloadCurrentStatusBtn
            )
        ).length,
        0
      );

      // Outcome of the prior DELETE is left open (neither confirmed removed, confirmed still assigned, nor claimed forbidden to remove)
      assert.equal(
        forbiddenHtml.includes(staffCopy.remove.notices.removedSuccess),
        false
      );
      assert.equal(
        forbiddenHtml.includes(staffCopy.remove.notices.reconnectedRemoved),
        false
      );
      assert.equal(
        forbiddenHtml.includes(staffCopy.remove.notices.reconnectedStillAssigned),
        false
      );
      assert.equal(
        forbiddenHtml.includes(staffCopy.remove.errors.forbiddenRemove),
        false
      );
      assert.equal(
        findNodes(
          dialog,
          (n) => n.props?.className === 'workspaceStaffStatusBadge'
        ).length,
        0
      );

      // 4. Total DELETE call count remains strictly 1
      assert.equal(deleteCalls.length, 1);
    } finally {
      harness.unmount();
    }
  }
});
