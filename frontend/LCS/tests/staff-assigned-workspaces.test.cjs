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
 * WorkspaceController / WorkspaceServiceImpl for PLATFORM_ADMIN and IMPLEMENTATION_STAFF:
 * - GET /api/v1/workspaces returns all workspaces for PLATFORM_ADMIN and only active
 *   StaffAssignment workspaces for IMPLEMENTATION_STAFF (keyed off JWT actor.accountId).
 * - GET /api/v1/workspaces/{id} and GET /api/v1/workspaces/{id}/specification return 404
 *   when an IMPLEMENTATION_STAFF is not actively assigned to {id}.
 * - Admin-only endpoints (/eligible-staff, POST/DELETE /staff-assignments) return 403 for Staff.
 */
async function startContractStaffWorkspaceUpstream({
  workspaces = [],
  specificationsByWorkspaceId = {},
  initialAssignments = [],
  accounts = [],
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

  const sendSpringNotFound = (res, pathname) => {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        timestamp: '2026-11-29T10:00:00.000+00:00',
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
        const matchIdx = nextForcedResponses.findIndex(
          (entry) => !entry.pathname || entry.pathname === parsedUrl.pathname
        );
        if (matchIdx !== -1) {
          const [forced] = nextForcedResponses.splice(matchIdx, 1);
          if (forced.dropSocket) {
            req.socket.destroy();
            return;
          }
          res.writeHead(forced.status, {
            'Content-Type': forced.contentType ?? 'application/json',
          });
          res.end(
            forced.rawBody !== undefined
              ? forced.rawBody
              : JSON.stringify({ status: forced.status, detail: forced.detail })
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

      const isAllowedDirectoryRole =
        (actor.role === 'PLATFORM_ADMIN' || actor.role === 'IMPLEMENTATION_STAFF') &&
        actor.workspaceId === null;

      if (req.method === 'GET' && parsedUrl.pathname === '/api/v1/workspaces') {
        if (!isAllowedDirectoryRole) {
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

        if (subParts.length === 1 && subParts[0] === 'eligible-staff') {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'staff-assignments' && req.method === 'POST') {
          if (actor.role !== 'PLATFORM_ADMIN' || actor.workspaceId !== null) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
            return;
          }
          const ws = store.get(rawId);
          if (!ws) {
            sendSpringNotFound(res, parsedUrl.pathname);
            return;
          }
          const staffId = parsedBody?.staffId;
          const key = `${rawId}:${staffId}`;
          if (!activeAssignments.has(key)) {
            activeAssignments.add(key);
            ws.version += 1;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              workspaceId: rawId,
              staffId,
              assigned: true,
              workspaceVersion: ws.version,
            })
          );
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
            sendSpringNotFound(res, parsedUrl.pathname);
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

        if (!isAllowedDirectoryRole) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 403, error: 'Forbidden' }));
          return;
        }

        const ws = store.get(rawId);
        const canStaffAccess =
          actor.role === 'PLATFORM_ADMIN' ||
          activeAssignments.has(`${rawId}:${actor.accountId}`);

        if (!ws || !canStaffAccess) {
          sendSpringNotFound(res, parsedUrl.pathname);
          return;
        }

        if (subParts.length === 0 && req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(ws));
          return;
        }

        if (subParts.length === 1 && subParts[0] === 'specification' && req.method === 'GET') {
          const spec = specStore.get(rawId);
          if (!spec) {
            sendSpringNotFound(res, parsedUrl.pathname);
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(spec));
          return;
        }
      }

      sendSpringNotFound(res, parsedUrl.pathname);
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    receivedRequests,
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
      if (!Object.is(prev[i], next[i])) return false === true ? true : true;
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

function createBffFetchRouter({
  env,
  cookieHeader,
  handleWorkspaceListBridgeRequest,
  handleWorkspaceDetailBridgeRequest,
  handleWorkspaceSpecificationBridgeRequest,
  handleWorkspaceEligibleStaffBridgeRequest,
}) {
  const bffRequests = [];
  const pendingPromises = [];

  const fetchImpl = (url, init = {}) => {
    const u = String(url);
    const method = (init.method ?? 'GET').toUpperCase();
    bffRequests.push({ method, url: u });

    const p = (async () => {
      const parsed = new URL(u, 'http://localhost:3000');
      const headers = new Headers({
        host: 'localhost:3000',
        cookie: cookieHeader(),
        'sec-fetch-site': 'same-origin',
      });

      if (parsed.pathname === '/api/workspaces') {
        const res = await handleWorkspaceListBridgeRequest({
          method,
          requestUrl: parsed.toString(),
          headers,
          env,
        });
        return new Response(JSON.stringify(res.body), {
          status: res.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const prefix = '/api/workspaces/';
      if (parsed.pathname.startsWith(prefix)) {
        const suffix = parsed.pathname.slice(prefix.length);
        if (suffix.endsWith('/specification')) {
          const workspaceId = decodeURIComponent(suffix.slice(0, -'/specification'.length));
          const res = await handleWorkspaceSpecificationBridgeRequest({
            method,
            workspaceId,
            requestUrl: parsed.toString(),
            headers,
            env,
          });
          return new Response(JSON.stringify(res.body), {
            status: res.status,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (suffix.endsWith('/eligible-staff')) {
          const workspaceId = decodeURIComponent(suffix.slice(0, -'/eligible-staff'.length));
          const res = await handleWorkspaceEligibleStaffBridgeRequest({
            method,
            workspaceId,
            requestUrl: parsed.toString(),
            headers,
            env,
          });
          return new Response(JSON.stringify(res.body), {
            status: res.status,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const workspaceId = decodeURIComponent(suffix);
        const res = await handleWorkspaceDetailBridgeRequest({
          method,
          workspaceId,
          requestUrl: parsed.toString(),
          headers,
          env,
        });
        return new Response(JSON.stringify(res.body), {
          status: res.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected BFF URL in Staff test: ${method} ${u}`);
    })();

    pendingPromises.push(p);
    return p;
  };

  async function flush() {
    while (pendingPromises.length > 0) {
      const batch = pendingPromises.splice(0, pendingPromises.length);
      await Promise.allSettled(batch);
      await new Promise((r) => setImmediate(r));
    }
  }

  return { fetchImpl, bffRequests, flush };
}

test('1. Phân tách theo vai trò & điều hướng: Staff chỉ thấy doanh nghiệp được phân công (A, không thấy B), ẩn nút quản trị, không gọi eligible-staff; SME Admin & Platform Admin giữ nguyên bố cục', async () => {
  const { translations } = load('src/config/translations.ts');
  const { getSectionsForRole } = load('src/routes/navigation.ts');

  // Verify navigation labels per role in VI and EN
  const staffNavVi = getSectionsForRole('Implementation Staff', translations.vi)[0].items;
  const staffNavEn = getSectionsForRole('Implementation Staff', translations.en)[0].items;
  assert.equal(
    staffNavVi.find((i) => i.id === 'projects')?.label,
    'Doanh nghiệp được phân công'
  );
  assert.equal(
    staffNavEn.find((i) => i.id === 'projects')?.label,
    'Assigned enterprises'
  );

  // SME Admin uses "Tài liệu doanh nghiệp" / "Enterprise documents" on id="projects"
  const smeConfigVi = getSectionsForRole('SME Admin', translations.vi)
    .flatMap((s) => s.items)
    .find((i) => i.id === 'projects');
  const smeConfigEn = getSectionsForRole('SME Admin', translations.en)
    .flatMap((s) => s.items)
    .find((i) => i.id === 'projects');
  assert.equal(smeConfigVi?.label, 'Tài liệu doanh nghiệp');
  assert.equal(smeConfigEn?.label, 'Enterprise documents');

  // Platform Admin keeps "Thiết lập Doanh nghiệp" on id="onboarding"
  const adminNavVi = getSectionsForRole('Platform Admin', translations.vi)[0].items;
  assert.equal(
    adminNavVi.find((i) => i.id === 'onboarding')?.label,
    'Thiết lập Doanh nghiệp'
  );

  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';
  const staffId = 'bbbbbbbb-0000-4000-8000-000000000002';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);

  const wsAId = '11111111-1111-4111-8111-111111111111';
  const wsBId = '22222222-2222-4222-8222-222222222222';

  const upstream = await startContractStaffWorkspaceUpstream({
    workspaces: [
      {
        id: wsAId,
        workspaceKey: 'alpha-assigned-ws',
        enterpriseName: 'Công ty Cổ phần Alpha Được Phân Công',
        contactName: 'Nguyễn Minh Alpha',
        contactEmail: 'alpha@enterprise.vn',
        contactPhone: '+84 901 111 222',
        version: 2,
        createdAt: '2026-10-01T08:00:00Z',
        updatedAt: '2026-11-28T09:00:00Z',
      },
      {
        id: wsBId,
        workspaceKey: 'beta-unassigned-ws',
        enterpriseName: 'Tập đoàn Beta Không Phân Công',
        contactName: 'Trần Thị Beta',
        contactEmail: 'beta@enterprise.vn',
        contactPhone: '+84 902 333 444',
        version: 1,
        createdAt: '2026-10-05T08:00:00Z',
        updatedAt: '2026-11-28T10:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsAId]: {
        workspaceId: wsAId,
        businessSpecification: 'Đặc tả giao dịch Alpha dòng 1.\nDòng 2 kiểm soát hạn mức.',
        fieldDescriptions: 'amount: VND\nchannel: QR',
        knownAnomalyConditions: null,
        version: 0,
        updatedAt: '2026-11-29T02:00:00Z',
      },
    },
    initialAssignments: [{ workspaceId: wsAId, staffId }],
    accounts: [
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const workspacesService = load('src/services/workspaces.ts');

  const staffRouter = createBffFetchRouter({
    env,
    cookieHeader: () => `fg_access_token=${encodeURIComponent(staffToken)}`,
    ...workspacesService,
  });

  let pathname = '/fraud';
  const staffHarness = makeStatefulHarness();
  const adminHarness = makeStatefulHarness();

  try {
    // Wire AuthenticatedWorkspaceContent for IMPLEMENTATION_STAFF
    const { AuthenticatedWorkspaceContent } = load(
      'src/components/auth/AuthenticatedWorkspace.tsx',
      {
        react: staffHarness.mockReact,
        'next/navigation': { useRouter: () => ({ push: (url) => { pathname = url; }, replace() {} }) },
        '@/context/LanguageContext': {
          LanguageProvider: ({ children }) => children,
          useLanguage: () => ({
            language: 'vi',
            t: translations.vi,
            toggleLanguage() {},
            setLanguage() {},
          }),
        },
        '@/context/ToastProvider': {
          ToastProvider: ({ children }) => children,
          useToast: () => ({ toast() {} }),
        },
        '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
        '@/components/fraudguard-dashboard/UserProfileMenu': { UserProfileMenu: () => null },
        '@/services/auth': {
          AuthServiceError: class extends Error {},
          fetchCurrentSession: async () => ({}),
          logoutCurrentSession: async () => ({
            localCleared: true,
            serverRevoked: true,
            reason: 'REVOKED',
          }),
          submitInitialPassword: async () => ({}),
          changeCurrentPassword: async () => ({}),
        },
        '@/services/workspaces': {
          ...workspacesService,
          fetchWorkspacePage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: staffRouter.fetchImpl }),
          fetchWorkspaceDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, {
              ...opts,
              fetchImpl: staffRouter.fetchImpl,
            }),
          fetchWorkspaceSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: staffRouter.fetchImpl,
            }),
          fetchWorkspaceEligibleStaff: (id, q, opts) =>
            workspacesService.fetchWorkspaceEligibleStaff(id, q, {
              ...opts,
              fetchImpl: staffRouter.fetchImpl,
            }),
        },
      }
    );

    const staffInitialState = {
      status: 'authenticated',
      session: {
        account: {
          accountId: staffId,
          loginName: 'staff.impl01',
          role: 'IMPLEMENTATION_STAFF',
          workspaceId: null,
          workspaceKey: null,
          mustChangePassword: false,
        },
        displayRole: 'Implementation Staff',
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
      },
    };

    const renderStaffApp = () =>
      staffHarness.render(() =>
        AuthenticatedWorkspaceContent({ initialState: staffInitialState, pathname })
      );

    // Home view for Staff is now assigned workspaces (projects); loads workspace list immediately
    let staffTree = renderStaffApp();
    assert.equal(staffRouter.bffRequests.length, 1);

    // Click "Doanh nghiệp được phân công" in Staff sidebar
    const assignedNavBtn = findNodes(
      staffTree,
      (n) => n.type === 'button' && n.props?.['aria-label'] === 'Doanh nghiệp được phân công'
    )[0];
    assert.ok(assignedNavBtn, 'Expected "Doanh nghiệp được phân công" sidebar button for Staff');
    assignedNavBtn.props.onClick();
    assert.equal(pathname, '/fraud/assigned-workspaces');

    staffTree = renderStaffApp();
    await staffRouter.flush();
    staffTree = renderStaffApp();

    // Verify GET /api/workspaces?page=0&size=20 -> GET /api/v1/workspaces?page=0&size=20 with Bearer staffToken and NO staffId param
    assert.equal(staffRouter.bffRequests.length, 1);
    assert.equal(staffRouter.bffRequests[0].url, '/api/workspaces?page=0&size=20');
    assert.equal(upstream.receivedRequests.length, 1);
    assert.equal(upstream.receivedRequests[0].pathname, '/api/v1/workspaces');
    assert.equal(upstream.receivedRequests[0].search, '?page=0&size=20');
    assert.equal(upstream.receivedRequests[0].search.includes('staffId'), false);
    assert.equal(upstream.receivedRequests[0].authHeader, `Bearer ${staffToken}`);

    // Staff sees Enterprise A only, never Enterprise B
    const listHtml = renderNodeHtml(staffTree);
    assert.equal(listHtml.includes('Doanh nghiệp được phân công'), true);
    assert.equal(listHtml.includes('Công ty Cổ phần Alpha Được Phân Công'), true);
    assert.equal(listHtml.includes('alpha-assigned-ws'), true);
    assert.equal(listHtml.includes('Tập đoàn Beta Không Phân Công'), false);
    assert.equal(listHtml.includes('beta-unassigned-ws'), false);

    // Click Enterprise A -> GET /api/workspaces/{wsAId} only (no specification, no eligible-staff)
    const rowButtons = findNodes(
      staffTree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    assert.equal(rowButtons.length, 1);
    rowButtons[0].props.onClick();
    staffTree = renderStaffApp();
    await staffRouter.flush();
    staffTree = renderStaffApp();

    assert.equal(staffRouter.bffRequests.length, 2);
    assert.equal(staffRouter.bffRequests[1].url, `/api/workspaces/${wsAId}`);
    assert.equal(
      upstream.receivedRequests.some((r) => r.pathname.includes('/eligible-staff')),
      false
    );
    assert.equal(
      upstream.receivedRequests.some((r) => r.pathname.includes('/specification')),
      false
    );

    const staffDialog = findNodes(
      staffTree,
      (n) => n.props?.role === 'dialog' && n.props?.['aria-modal'] === 'true'
    )[0];
    assert.ok(staffDialog, 'Expected Staff enterprise detail dialog');
    const staffDialogHtml = renderNodeHtml(staffDialog);

    // Verify Enterprise A general/admin detail fields ONLY on Assigned Enterprises page
    assert.equal(staffDialogHtml.includes('Nguyễn Minh Alpha'), true);
    assert.equal(staffDialogHtml.includes('alpha@enterprise.vn'), true);
    assert.equal(staffDialogHtml.includes('Đặc tả nghiệp vụ'), false);
    assert.equal(staffDialogHtml.includes('Tài liệu đính kèm'), false);
    assert.equal(staffDialogHtml.includes('Cấu hình dữ liệu &amp; quy tắc'), false);
    assert.equal(staffDialogHtml.includes('Kết nối WooCommerce'), false);
    assert.equal(staffDialogHtml.includes('Đóng'), true);

    // Admin-only actions MUST NOT appear in Staff view
    assert.equal(staffDialogHtml.includes('Chỉnh sửa'), false);
    assert.equal(staffDialogHtml.includes('Nhân sự phụ trách'), false);
    assert.equal(staffDialogHtml.includes('Phân công'), false);
    assert.equal(staffDialogHtml.includes('Gỡ phân công'), false);
    assert.equal(staffDialogHtml.includes('Lịch sử'), false);

    // Now verify Platform Admin still sees BOTH A and B and retains full admin actions
    const adminRouter = createBffFetchRouter({
      env,
      cookieHeader: () => `fg_access_token=${encodeURIComponent(adminToken)}`,
      ...workspacesService,
    });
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
    const renderAdminView = () =>
      adminHarness.render(() =>
        AdminView({
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: adminRouter.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, {
              ...opts,
              fetchImpl: adminRouter.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    let adminTree = renderAdminView();
    await adminRouter.flush();
    adminTree = renderAdminView();

    const adminListHtml = renderNodeHtml(adminTree);
    assert.equal(adminListHtml.includes('Công ty Cổ phần Alpha Được Phân Công'), true);
    assert.equal(adminListHtml.includes('Tập đoàn Beta Không Phân Công'), true);

    const adminRowBtns = findNodes(
      adminTree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    assert.equal(adminRowBtns.length, 2);
    adminRowBtns[0].props.onClick();
    adminTree = renderAdminView();
    await adminRouter.flush();
    adminTree = renderAdminView();

    const adminModalHtml = renderNodeHtml(
      findNodes(adminTree, (n) => n.props?.role === 'dialog')[0]
    );
    assert.equal(adminModalHtml.includes('Đặc tả nghiệp vụ'), true);
    assert.equal(adminModalHtml.includes('Nhân sự phụ trách'), true);
    assert.equal(adminModalHtml.includes('Lịch sử'), true);
    assert.equal(adminModalHtml.includes('Chỉnh sửa'), true);
  } finally {
    staffHarness.unmount();
    adminHarness.unmount();
    await upstream.close();
  }
});

test('2. Luồng đọc của Staff: tải đặc tả theo nhu cầu, quay lại thông tin doanh nghiệp, đặc tả 404, danh sách phân công rỗng (VI/EN), tìm kiếm không khớp và thử lại khi lỗi mạng', async () => {
  const { translations } = load('src/config/translations.ts');
  const workspacesService = load('src/services/workspaces.ts');

  const expSec = Math.floor(Date.now() / 1000) + 900;
  const staffAssignedId = 'cccccccc-0000-4000-8000-000000000003';
  const staffEmptyId = 'dddddddd-0000-4000-8000-000000000004';
  const staffAssignedToken = makeUnsignedTestJwt(staffAssignedId, crypto.randomUUID(), expSec);
  const staffEmptyToken = makeUnsignedTestJwt(staffEmptyId, crypto.randomUUID(), expSec);

  const wsWithSpecId = '33333333-3333-4333-8333-333333333333';
  const wsWithoutSpecId = '44444444-4444-4444-8444-444444444444';

  const upstream = await startContractStaffWorkspaceUpstream({
    workspaces: [
      {
        id: wsWithSpecId,
        workspaceKey: 'dong-a-payments',
        enterpriseName: 'Công ty Thanh Toán Đông Á',
        contactName: 'Lê Hoàng Đông',
        contactEmail: 'dong@donga-pay.vn',
        contactPhone: '+84 912 000 111',
        version: 1,
        createdAt: '2026-10-10T08:00:00Z',
        updatedAt: '2026-11-28T11:00:00Z',
      },
      {
        id: wsWithoutSpecId,
        workspaceKey: 'nam-viet-retail',
        enterpriseName: 'Công ty Bán Lẻ Nam Việt',
        contactName: 'Phạm Thu Nam',
        contactEmail: 'nam@namviet.vn',
        contactPhone: null,
        version: 0,
        createdAt: '2026-10-12T08:00:00Z',
        updatedAt: '2026-11-28T12:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsWithSpecId]: {
        workspaceId: wsWithSpecId,
        businessSpecification:
          'Luồng đối soát ví điện tử theo ca.\nCảnh báo giao dịch vượt 100.000.000 VND trong 5 phút.',
        fieldDescriptions: null,
        knownAnomalyConditions: 'Nhiều thiết bị lạ đăng nhập cùng tài khoản.',
        version: 1,
        updatedAt: '2026-11-29T04:15:00Z',
      },
    },
    initialAssignments: [
      { workspaceId: wsWithSpecId, staffId: staffAssignedId },
      { workspaceId: wsWithoutSpecId, staffId: staffAssignedId },
    ],
    accounts: [
      {
        token: staffAssignedToken,
        accountId: staffAssignedId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
      },
      {
        token: staffEmptyToken,
        accountId: staffEmptyId,
        role: 'IMPLEMENTATION_STAFF',
        workspaceId: null,
      },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  let activeCookieToken = staffAssignedToken;
  let currentLang = 'vi';

  const router = createBffFetchRouter({
    env,
    cookieHeader: () => `fg_access_token=${encodeURIComponent(activeCookieToken)}`,
    ...workspacesService,
  });

  const harness = makeStatefulHarness();
  const emptyHarness = makeStatefulHarness();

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

    const renderView = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: router.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, { ...opts, fetchImpl: router.fetchImpl }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: router.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    // Simulate initial network disconnect on list -> Retry succeeds
    upstream.queueForcedResponse({ pathname: '/api/v1/workspaces', dropSocket: true });
    let tree = renderView();
    await router.flush();
    tree = renderView();

    assert.equal(renderNodeHtml(tree).includes('Không thể tải danh sách doanh nghiệp'), true);
    const listRetryBtn = findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Thử lại')
    )[0];
    assert.ok(listRetryBtn);
    listRetryBtn.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    // Open "Công ty Thanh Toán Đông Á" (index 1 alphabetically after Nam Việt) -> test detail error + Retry first
    upstream.queueForcedResponse({
      pathname: `/api/v1/workspaces/${wsWithSpecId}`,
      status: 503,
      detail: 'Service unavailable',
    });
    const triggers = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameEnterpriseTrigger'
    );
    const dongATrigger = triggers.find((b) => flattenText(b) === 'Công ty Thanh Toán Đông Á');
    assert.ok(dongATrigger);
    dongATrigger.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Không thể tải hồ sơ doanh nghiệp'), true);

    const detailRetryBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Thử lại')
    )[0];
    detailRetryBtn.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Lê Hoàng Đông'), true);
    assert.equal(
      upstream.receivedRequests.filter((r) => r.pathname.endsWith('/specification')).length,
      0
    );

    // Click "Đặc tả nghiệp vụ" -> test network error + Retry -> renders specification cleanly
    upstream.queueForcedResponse({
      pathname: `/api/v1/workspaces/${wsWithSpecId}/specification`,
      dropSocket: true,
    });
    const openSpecBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0];
    assert.ok(openSpecBtn);
    openSpecBtn.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Không thể tải đặc tả nghiệp vụ'), true);

    const specRetryBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Thử lại')
    )[0];
    specRetryBtn.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const specHtml = renderNodeHtml(dialog);
    assert.equal(
      specHtml.includes('Cảnh báo giao dịch vượt 100.000.000 VND trong 5 phút.'),
      true
    );
    assert.equal(specHtml.includes('>-<'), true); // fieldDescriptions === null renders "-"
    assert.equal(specHtml.includes('Nhiều thiết bị lạ đăng nhập cùng tài khoản.'), true);
    assert.equal(specHtml.includes('Chỉnh sửa'), true);

    // Click "Quay lại thông tin doanh nghiệp" after 200 OK -> returns to detail info with 0 extra network requests (and no enterprise metadata Chỉnh sửa button)
    const reqCountBeforeBack = upstream.receivedRequests.length;
    const backBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại thông tin doanh nghiệp')
    )[0];
    assert.ok(backBtn);
    backBtn.props.onClick();
    tree = renderView();
    assert.equal(upstream.receivedRequests.length, reqCountBeforeBack);
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const backDetailHtml = renderNodeHtml(dialog);
    assert.equal(backDetailHtml.includes('Lê Hoàng Đông'), true);
    assert.equal(backDetailHtml.includes('Chỉnh sửa'), false);

    // Close modal -> open "Công ty Bán Lẻ Nam Việt" (assigned, but has NO specification -> 404)
    findNodes(dialog, (n) => n.type === 'button' && n.props.children === 'Đóng')[0].props.onClick();
    tree = renderView();

    const namVietTrigger = findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n) === 'Công ty Bán Lẻ Nam Việt'
    )[0];
    namVietTrigger.props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      renderNodeHtml(dialog).includes(
        'Không tìm thấy đặc tả hoặc doanh nghiệp hiện không còn khả dụng.'
      ),
      true
    );

    // Returning to enterprise info after 404 re-verifies detail (200 OK since Nam Việt is still assigned)
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderView();
    await router.flush();
    tree = renderView();
    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Phạm Thu Nam'), true);

    // Close modal & search unmatched keyword -> shows "Không tìm thấy doanh nghiệp phù hợp", NOT empty assignment copy
    findNodes(dialog, (n) => n.type === 'button' && n.props.children === 'Đóng')[0].props.onClick();
    tree = renderView();

    const searchInput = findNodes(
      tree,
      (n) => n.type === 'input' && n.props.name === 'workspaceSearch'
    )[0];
    searchInput.props.onChange({ target: { value: 'khong-khop-xyz' } });
    tree = renderView();
    await router.flush();
    tree = renderView();

    const noMatchHtml = renderNodeHtml(tree);
    assert.equal(noMatchHtml.includes('Không tìm thấy doanh nghiệp phù hợp'), true);
    assert.equal(
      noMatchHtml.includes('Bạn chưa được phân công phụ trách doanh nghiệp nào.'),
      false
    );

    // Verify Staff with 0 assigned enterprises displays exact unassigned copy in VI and EN
    activeCookieToken = staffEmptyToken;
    const { PlatformWorkspaceListView: EmptyStaffView } = load(
      'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
      {
        react: emptyHarness.mockReact,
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
    const renderEmptyStaff = () =>
      emptyHarness.render(() =>
        EmptyStaffView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: router.fetchImpl }),
          searchDebounceMs: 0,
        })
      );

    let emptyTree = renderEmptyStaff();
    await router.flush();
    for (let attempt = 0; attempt < 50; attempt += 1) {
      emptyTree = renderEmptyStaff();
      const html = renderNodeHtml(emptyTree);
      if (!html.includes('Đang tải danh sách doanh nghiệp')) {
        break;
      }
      await router.flush();
      await new Promise((r) => setImmediate(r));
    }
    assert.equal(
      renderNodeHtml(emptyTree).includes('Bạn chưa được phân công phụ trách doanh nghiệp nào.'),
      true
    );

    currentLang = 'en';
    emptyTree = renderEmptyStaff();
    assert.equal(
      renderNodeHtml(emptyTree).includes('You have not been assigned to any enterprises yet.'),
      true
    );
  } finally {
    harness.unmount();
    emptyHarness.unmount();
    await upstream.close();
  }
});

test('3. Quyền thay đổi động hai phiên (Admin phân công -> Staff mở A -> Admin gỡ phân công -> xóa dữ liệu cũ khi gặp 404/403) và xử lý 401 hết phiên', async () => {
  const { translations } = load('src/config/translations.ts');
  const workspacesService = load('src/services/workspaces.ts');

  const expSec = Math.floor(Date.now() / 1000) + 900;
  const adminId = 'eeeeeeee-0000-4000-8000-000000000005';
  const staffId = 'ffffffff-0000-4000-8000-000000000006';
  const adminToken = makeUnsignedTestJwt(adminId, crypto.randomUUID(), expSec);
  const staffToken = makeUnsignedTestJwt(staffId, crypto.randomUUID(), expSec);

  const wsAId = '55555555-5555-4555-8555-555555555555';

  const upstream = await startContractStaffWorkspaceUpstream({
    workspaces: [
      {
        id: wsAId,
        workspaceKey: 'phu-gia-logistics',
        enterpriseName: 'Công ty Tiếp Vận Phú Gia',
        contactName: 'Hoàng Phú Gia',
        contactEmail: 'contact@phugia.vn',
        contactPhone: '+84 933 888 999',
        version: 4,
        createdAt: '2026-09-15T08:00:00Z',
        updatedAt: '2026-11-28T15:00:00Z',
      },
    ],
    specificationsByWorkspaceId: {
      [wsAId]: {
        workspaceId: wsAId,
        businessSpecification: 'Đặc tả nội bộ Phú Gia chỉ hiển thị khi còn phân công.',
        fieldDescriptions: 'orderId: mã vận đơn',
        knownAnomalyConditions: 'Đổi kho nhận liên tục trong 10 phút.',
        version: 0,
        updatedAt: '2026-11-29T05:00:00Z',
      },
    },
    initialAssignments: [], // Initially unassigned
    accounts: [
      { token: adminToken, accountId: adminId, role: 'PLATFORM_ADMIN', workspaceId: null },
      { token: staffToken, accountId: staffId, role: 'IMPLEMENTATION_STAFF', workspaceId: null },
    ],
  });

  const env = { NODE_ENV: 'development', FRAUDGUARD_BACKEND_URL: upstream.baseUrl };
  const staffRouter = createBffFetchRouter({
    env,
    cookieHeader: () => `fg_access_token=${encodeURIComponent(staffToken)}`,
    ...workspacesService,
  });

  let sessionExpiredCalls = 0;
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
          onSessionExpired: () => {
            sessionExpiredCalls += 1;
          },
          loadPage: (q, opts) =>
            workspacesService.fetchWorkspacePage(q, { ...opts, fetchImpl: staffRouter.fetchImpl }),
          loadDetail: (id, opts) =>
            workspacesService.fetchWorkspaceDetail(id, {
              ...opts,
              fetchImpl: staffRouter.fetchImpl,
            }),
          loadSpecification: (id, opts) =>
            workspacesService.fetchWorkspaceSpecification(id, {
              ...opts,
              fetchImpl: staffRouter.fetchImpl,
            }),
          searchDebounceMs: 0,
        })
      );

    // Step 1: Staff initially sees unassigned empty state
    let tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();
    assert.equal(
      renderNodeHtml(tree).includes('Bạn chưa được phân công phụ trách doanh nghiệp nào.'),
      true
    );

    // Step 2: Platform Admin assigns Enterprise A to Staff via BFF bridge
    const assignRes = await workspacesService.handleWorkspaceStaffAssignBridgeRequest({
      method: 'POST',
      workspaceId: wsAId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsAId}/staff-assignments`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-fraudguard-csrf': '1',
        cookie: `fg_access_token=${encodeURIComponent(adminToken)}`,
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
      }),
      readBodyText: async () => JSON.stringify({ staffId, version: 4 }),
      env,
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.assigned, true);

    // Step 3: Staff refreshes list -> sees Enterprise A -> opens detail -> opens specification
    const refreshListBtn = findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Làm mới')
    )[0];
    refreshListBtn.props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();
    assert.equal(renderNodeHtml(tree).includes('Công ty Tiếp Vận Phú Gia'), true);

    findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    )[0].props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();

    let dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(renderNodeHtml(dialog).includes('Hoàng Phú Gia'), true);

    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0].props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    assert.equal(
      renderNodeHtml(dialog).includes('Đặc tả nội bộ Phú Gia chỉ hiển thị khi còn phân công.'),
      true
    );

    // Step 4: While Staff has modal open on Enterprise A, Platform Admin removes Staff's assignment!
    const removeRes = await workspacesService.handleWorkspaceStaffRemoveBridgeRequest({
      method: 'DELETE',
      workspaceId: wsAId,
      staffId,
      requestUrl: `http://localhost:3000/api/workspaces/${wsAId}/staff-assignments/${staffId}?version=5`,
      headers: new Headers({
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-fraudguard-csrf': '1',
        cookie: `fg_access_token=${encodeURIComponent(adminToken)}`,
        'sec-fetch-site': 'same-origin',
      }),
      env,
    });
    assert.equal(removeRes.status, 200);
    assert.equal(removeRes.body.assigned, false);

    // Step 5: Staff clicks "Làm mới đặc tả" in open modal -> BE returns 404 -> stale spec cleared immediately!
    const refreshSpecBtn = findNodes(
      dialog,
      (n) => n.type === 'button' && n.props?.['aria-label'] === 'Làm mới đặc tả'
    )[0];
    assert.ok(refreshSpecBtn);
    refreshSpecBtn.props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const revokedSpecHtml = renderNodeHtml(dialog);
    assert.equal(
      revokedSpecHtml.includes('Đặc tả nội bộ Phú Gia chỉ hiển thị khi còn phân công.'),
      false
    );
    assert.equal(
      revokedSpecHtml.includes('Không tìm thấy đặc tả hoặc doanh nghiệp hiện không còn khả dụng.'),
      true
    );

    // Step 6: Staff clicks "Quay lại thông tin doanh nghiệp" -> re-verifies GET /workspaces/{wsAId} -> 404 clears stale detail!
    findNodes(
      dialog,
      (n) => n.type === 'button' && flattenText(n).includes('Quay lại thông tin doanh nghiệp')
    )[0].props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();

    dialog = findNodes(tree, (n) => n.props?.role === 'dialog')[0];
    const revokedDetailHtml = renderNodeHtml(dialog);
    assert.equal(revokedDetailHtml.includes('Hoàng Phú Gia'), false);
    assert.equal(revokedDetailHtml.includes('contact@phugia.vn'), false);
    assert.equal(revokedDetailHtml.includes('Không tìm thấy doanh nghiệp'), true);

    // Step 7: Staff closes modal -> refreshes list -> Enterprise A disappears cleanly
    findNodes(dialog, (n) => n.type === 'button' && n.props.children === 'Đóng')[0].props.onClick();
    tree = renderStaff();

    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Làm mới')
    )[0].props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();

    const afterRevokeListHtml = renderNodeHtml(tree);
    assert.equal(afterRevokeListHtml.includes('Công ty Tiếp Vận Phú Gia'), false);
    assert.equal(
      afterRevokeListHtml.includes('Bạn chưa được phân công phụ trách doanh nghiệp nào.'),
      true
    );

    // Step 8: Also verify 403 FORBIDDEN on next load clears stale data, and 401 triggers onSessionExpired
    upstream.setAccountRole(staffToken, 'SME_ADMIN');
    findNodes(
      tree,
      (n) => n.type === 'button' && flattenText(n).includes('Làm mới')
    )[0].props.onClick();
    tree = renderStaff();
    await staffRouter.flush();
    tree = renderStaff();
    assert.equal(renderNodeHtml(tree).includes('Không có quyền xem danh sách doanh nghiệp'), true);

    upstream.setAccountRole(staffToken, 'IMPLEMENTATION_STAFF');
    upstream.expireAccount(staffToken);
    // Remount to verify 401 SESSION_EXPIRED invokes onSessionExpired
    harness.unmount();
    renderStaff();
    await staffRouter.flush();
    assert.equal(sessionExpiredCalls, 1);
  } finally {
    harness.unmount();
    await upstream.close();
  }
});

test('4. Đổi nhanh doanh nghiệp A sang B khi request của A chưa về không làm dữ liệu A hiện vào B + kiểm toán tĩnh không có em dash / import demo', async () => {
  const { translations } = load('src/config/translations.ts');

  const idA = 'aaaa1111-1111-4111-8111-111111111111';
  const idB = 'bbbb2222-2222-4222-8222-222222222222';
  const rowA = {
    id: idA,
    workspaceKey: 'alpha-fast',
    enterpriseName: 'Doanh nghiệp Alpha Chậm',
    contactName: 'Liên hệ Alpha Cũ',
    contactEmail: 'alpha@fast.vn',
    contactPhone: null,
    version: 1,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-11-28T00:00:00Z',
  };
  const rowB = {
    id: idB,
    workspaceKey: 'beta-fast',
    enterpriseName: 'Doanh nghiệp Beta Nhanh',
    contactName: 'Liên hệ Beta Mới',
    contactEmail: 'beta@fast.vn',
    contactPhone: '+84 977 123 456',
    version: 1,
    createdAt: '2026-10-02T00:00:00Z',
    updatedAt: '2026-11-28T01:00:00Z',
  };

  let resolveDetailA;
  let resolveSpecA;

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

    let phase = 'detail_race';
    const renderStaff = () =>
      harness.render(() =>
        PlatformWorkspaceListView({
          viewerRole: 'IMPLEMENTATION_STAFF',
          loadPage: async () => ({
            items: [rowA, rowB],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 1,
          }),
          loadDetail: (workspaceId) => {
            if (workspaceId === idA && phase === 'detail_race') {
              return new Promise((resolve) => {
                resolveDetailA = resolve;
              });
            }
            return Promise.resolve(workspaceId === idA ? rowA : rowB);
          },
          loadSpecification: (workspaceId) => {
            if (workspaceId === idA) {
              return new Promise((resolve) => {
                resolveSpecA = resolve;
              });
            }
            return Promise.resolve({
              workspaceId: idB,
              businessSpecification: 'Đặc tả chính xác của Beta.',
              fieldDescriptions: null,
              knownAnomalyConditions: null,
              updatedAt: '2026-11-29T06:00:00Z',
            });
          },
          searchDebounceMs: 0,
        })
      );

    let tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    // 4a) Detail race: click A (stays pending) -> close & immediately click B -> B resolves -> late A resolves -> B stays intact
    const triggers = findNodes(
      tree,
      (n) => n.type === 'button' && n.props.className === 'workspaceNameTrigger'
    );
    triggers[0].props.onClick(); // Open A
    tree = renderStaff();

    triggers[1].props.onClick(); // Switch immediately to B while A is still pending
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    // Now late response from A arrives
    resolveDetailA({
      ...rowA,
      contactName: 'DỮ LIỆU TRỄ CỦA ALPHA KHÔNG ĐƯỢC LỌT VÀO BETA',
    });
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    let dialogHtml = renderNodeHtml(findNodes(tree, (n) => n.props?.role === 'dialog')[0]);
    assert.equal(dialogHtml.includes('Liên hệ Beta Mới'), true);
    assert.equal(dialogHtml.includes('DỮ LIỆU TRỄ CỦA ALPHA'), false);

    // 4b) Specification race: open A -> click Đặc tả nghiệp vụ (stays pending) -> switch to B & open B's spec -> late spec A arrives -> B stays intact
    phase = 'spec_race';
    triggers[0].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    const specBtnA = findNodes(
      findNodes(tree, (n) => n.props?.role === 'dialog')[0],
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0];
    specBtnA.props.onClick();
    tree = renderStaff();

    // Switch immediately to B while A's spec request is in flight
    triggers[1].props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    const specBtnB = findNodes(
      findNodes(tree, (n) => n.props?.role === 'dialog')[0],
      (n) => n.type === 'button' && flattenText(n).includes('Đặc tả nghiệp vụ')
    )[0];
    specBtnB.props.onClick();
    tree = renderStaff();
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    // Late spec A resolves now
    resolveSpecA({
      workspaceId: idA,
      businessSpecification: 'ĐẶC TẢ TRỄ CỦA ALPHA KHÔNG ĐƯỢC HIỆN Ở BETA',
      fieldDescriptions: null,
      knownAnomalyConditions: null,
      updatedAt: '2026-11-29T06:05:00Z',
    });
    await new Promise((r) => setImmediate(r));
    tree = renderStaff();

    dialogHtml = renderNodeHtml(findNodes(tree, (n) => n.props?.role === 'dialog')[0]);
    assert.equal(dialogHtml.includes('Đặc tả chính xác của Beta.'), true);
    assert.equal(dialogHtml.includes('ĐẶC TẢ TRỄ CỦA ALPHA'), false);
  } finally {
    harness.unmount();
  }

  // Static audit: zero em dashes (\u2014) and zero demo imports in modified files
  for (const rel of [
    'src/routes/navigation.ts',
    'src/components/auth/AuthenticatedWorkspace.tsx',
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
    const navStr = JSON.stringify(translations[lang].nav.items.assignedWorkspaces);
    const wsStr = JSON.stringify({
      staffTitle: translations[lang].platformWorkspaces.staffTitle,
      staffSubtitle: translations[lang].platformWorkspaces.staffSubtitle,
      staffEmptyTitle: translations[lang].platformWorkspaces.states.staffEmptyTitle,
      staffEmptyDesc: translations[lang].platformWorkspaces.states.staffEmptyDesc,
    });
    assert.equal(navStr.includes('\u2014'), false);
    assert.equal(wsStr.includes('\u2014'), false);
  }
});
