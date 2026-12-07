const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const member = { id: '7d7d0c67-a2c7-4487-bd31-7270db97269a', loginName: 'operator-a', role: 'OPERATOR', enabled: true, mustChangePassword: false };
const page = { items: [member], page: 0, size: 20, totalElements: 1, totalPages: 1 };
const requests = [];
class WorkspaceServiceError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}
const source = fs.readFileSync(path.join(__dirname, '../src/services/members.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const memberModule = {};
vm.runInNewContext(compiled, {
  exports: memberModule,
  require: (name) => {
    assert.equal(name, '@/services/workspaces');
    return {
      WorkspaceServiceError,
      validateWorkspaceId: (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null,
      executeAuthenticatedWorkspaceUpstreamGet: async (_, pathResolver, parser) => {
        const pathResult = pathResolver(new URL(_.requestUrl));
        if (!pathResult.ok) return { status: 400, body: {} };
        requests.push(pathResult.path);
        return { status: 200, body: parser(pathResult.path.includes('?') ? page : { ...member, secret: 'must not be forwarded' }) };
      },
      fetchWorkspaceBridgeJson: async (url) => { requests.push(url); return url.includes('?') ? page : member; },
    };
  },
  URL,
  URLSearchParams,
}, { filename: 'members.js' });

test('member endpoints use session-scoped paths and preserve backend member fields', async () => {
  const list = await memberModule.handleMemberListBridgeRequest({ method: 'GET', requestUrl: 'http://localhost/api/members?search=operator&page=0&size=20' });
  const detail = await memberModule.handleMemberDetailBridgeRequest({ method: 'GET', requestUrl: 'http://localhost/api/members/' + member.id, memberId: member.id });
  assert.equal(list.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(list.body)), page);
  assert.equal(detail.body.loginName, member.loginName);
  assert.equal(detail.body.secret, undefined);
  assert.deepEqual(requests, ['/api/v1/members?search=operator&page=0&size=20', '/api/v1/members/' + member.id]);
  assert.deepEqual(JSON.parse(JSON.stringify(await memberModule.fetchMemberPage('', 0))), page);
  assert.equal((await memberModule.fetchMemberDetail(member.id)).id, member.id);
});

test('member bridge rejects invalid query and ID before calling backend', async () => {
  const list = await memberModule.handleMemberListBridgeRequest({ method: 'GET', requestUrl: 'http://localhost/api/members?page=-1&size=20' });
  const detail = await memberModule.handleMemberDetailBridgeRequest({ method: 'GET', requestUrl: 'http://localhost/api/members/bad', memberId: 'bad' });
  assert.equal(list.status, 400);
  assert.equal(detail.status, 400);
  await assert.rejects(memberModule.fetchMemberDetail('bad'), { code: 'VALIDATION_ERROR' });
});

function createHookHarness() {
  const states = [];
  const refs = [];
  const effects = [];
  const cleanups = [];
  let sIdx = 0;
  let rIdx = 0;
  let eIdx = 0;

  const reactMock = {
    useState(initial) {
      const i = sIdx++;
      if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
      return [
        states[i],
        (next) => {
          states[i] = typeof next === 'function' ? next(states[i]) : next;
        },
      ];
    },
    useRef(initial) {
      const i = rIdx++;
      if (!(i in refs)) refs[i] = { current: initial };
      return refs[i];
    },
    useCallback(fn, deps) {
      const i = rIdx++;
      const prev = refs[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) refs[i] = { current: fn, deps };
      return refs[i].current;
    },
    useEffect(fn, deps) {
      const i = eIdx++;
      const prev = effects[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        if (typeof cleanups[i] === 'function') cleanups[i]();
        effects[i] = { deps };
        cleanups[i] = fn() || null;
      }
    },
  };

  return {
    reactMock,
    render(fn) {
      sIdx = 0;
      rIdx = 0;
      eIdx = 0;
      return fn();
    },
    unmount() {
      for (const cleanup of cleanups) {
        if (typeof cleanup === 'function') cleanup();
      }
    },
  };
}

function loadEnterpriseMembersView(reactMock, language = 'vi') {
  const React = require('react');
  const viewPath = path.join(__dirname, '../src/components/fraudguard-dashboard/EnterpriseMembersView.tsx');
  const viewSource = fs.readFileSync(viewPath, 'utf8');
  const transpiled = ts.transpileModule(viewSource, {
    fileName: viewPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  const jsxRuntime = require('react/jsx-runtime');
  const localRequire = (spec) => {
    if (spec === 'react') return { ...React, ...reactMock };
    if (spec === 'react/jsx-runtime') return jsxRuntime;
    if (spec === 'lucide-react') return new Proxy({}, { get: () => () => null });
    if (spec.endsWith('.css')) return new Proxy({}, { get: (_, prop) => String(prop) });
    if (spec === '@/context/LanguageContext') return { useLanguage: () => ({ language }) };
    if (spec === '@/hooks/useDialogFocus') return { useDialogFocus: () => ({ current: null }) };
    if (spec === '@/services/members') return memberModule;
    if (spec === '@/services/workspaces') return { WorkspaceServiceError, MAX_CONFIRMATION_REFERENCE_LENGTH: 2000 };
    if (spec === './ActionConfirmDialog') {
      return { ActionConfirmDialog: () => null };
    }
    if (spec === './DetailAction') {
      return {
        DetailAction: ({ ariaLabel, ariaHasPopup, onClick }) =>
          React.createElement(
            'button',
            { type: 'button', 'aria-label': ariaLabel, 'aria-haspopup': ariaHasPopup, onClick },
            language === 'vi' ? 'Chi tiết' : 'Details',
          ),
      };
    }
    throw new Error('Unexpected import in test: ' + spec);
  };
  vm.runInNewContext(transpiled, {
    exports: mod.exports,
    module: mod,
    require: localRequire,
    AbortController,
    URL,
    URLSearchParams,
    console,
  }, { filename: viewPath });
  return mod.exports.EnterpriseMembersView;
}

function collectNodes(node, pred, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const child of node) collectNodes(child, pred, acc);
    return acc;
  }
  if (pred(node)) acc.push(node);
  if (node.props && node.props.children !== undefined) {
    collectNodes(node.props.children, pred, acc);
  }
  return acc;
}

function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object' && node.props) return textOf(node.props.children);
  return '';
}

test('EnterpriseMembersView supports Clear Search, 3 distinct states, server pagination, and disabled/active badges', async () => {
  const harness = createHookHarness();
  const EnterpriseMembersView = loadEnterpriseMembersView(harness.reactMock, 'vi');
  const mActive = { id: '11111111-1111-4111-8111-111111111111', loginName: 'operator.active.very.long.account.name@corp', role: 'OPERATOR', enabled: true, mustChangePassword: false };
  const mDisabled = { id: '22222222-2222-4222-8222-222222222222', loginName: 'investigator.disabled', role: 'INVESTIGATOR', enabled: false, mustChangePassword: true };
  const queries = [];
  let nextListError = null;
  let nextListResponse = { items: [mActive, mDisabled], page: 0, size: 20, totalElements: 25, totalPages: 2 };

  const loadPage = async (s, p) => {
    queries.push({ search: s, page: p });
    if (nextListError) {
      const err = nextListError;
      nextListError = null;
      throw err;
    }
    return nextListResponse;
  };
  const props = { onSessionExpired: () => {}, onUnauthenticated: () => {}, loadPage, loadDetail: async () => mActive };

  // Initial load -> shows both active & disabled badges and page 1/2
  let tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  let fullText = textOf(tree);
  assert.match(fullText, /Đang hoạt động/);
  assert.match(fullText, /Đã vô hiệu hóa/);
  assert.match(fullText, /Trang 1\/2/);

  // Paginate to page 2
  const nextBtn = collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Sau'))[0];
  nextListResponse = { items: [mDisabled], page: 1, size: 20, totalElements: 25, totalPages: 2 };
  nextBtn.props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.deepEqual(queries.at(-1), { search: '', page: 1 });
  assert.match(textOf(tree), /Trang 2\/2/);

  // Search unmatched term -> shows no-matches empty state with inline Clear Search
  const input = collectNodes(tree, (n) => n.type === 'input')[0];
  input.props.onChange({ target: { value: 'khong-khop' } });
  tree = harness.render(() => EnterpriseMembersView(props));
  const form = collectNodes(tree, (n) => n.type === 'form')[0];
  nextListResponse = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
  form.props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  fullText = textOf(tree);
  assert.deepEqual(queries.at(-1), { search: 'khong-khop', page: 0 });
  assert.match(fullText, /Không tìm thấy thành viên phù hợp/);
  assert.equal(fullText.includes('Doanh nghiệp chưa có thành viên'), false);

  // Click Clear Search (inline empty state) -> clears input + search + resets page=0 + reloads full list
  const clearBtns = collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Xóa tìm kiếm'));
  assert.ok(clearBtns.length >= 2);
  nextListResponse = { items: [mActive, mDisabled], page: 0, size: 20, totalElements: 25, totalPages: 2 };
  clearBtns.at(-1).props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.deepEqual(queries.at(-1), { search: '', page: 0 });
  assert.equal(collectNodes(tree, (n) => n.type === 'input')[0].props.value, '');

  // Empty enterprise (no search, 0 items)
  nextListResponse = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
  const prevQueriesLen = queries.length;
  nextListError = new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
  const submitAgain = collectNodes(tree, (n) => n.type === 'form')[0];
  submitAgain.props.onSubmit({ preventDefault: () => {} });
  // Trigger error via retry path on a fresh search
  collectNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'err' } });
  tree = harness.render(() => EnterpriseMembersView(props));
  collectNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.ok(queries.length > prevQueriesLen);
  assert.match(textOf(tree), /Không tải được danh sách thành viên/);

  // Clear search into empty enterprise (0 members)
  collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Xóa tìm kiếm'))[0].props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.match(textOf(tree), /Doanh nghiệp chưa có thành viên/);
  harness.unmount();
});

test('EnterpriseMembersView detail modal shows loginName, distinguishes enabled vs mustChangePassword, retries exact member ID, and ignores stale A->B responses', async () => {
  const harness = createHookHarness();
  const EnterpriseMembersView = loadEnterpriseMembersView(harness.reactMock, 'vi');
  const memberA = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', loginName: 'operator.first.login', role: 'OPERATOR', enabled: true, mustChangePassword: true };
  const memberB = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', loginName: 'investigator.second', role: 'INVESTIGATOR', enabled: false, mustChangePassword: false };

  const detailCalls = [];
  const pendingDetails = [];
  let mode = 'manual';

  const loadPage = async () => ({ items: [memberA, memberB], page: 0, size: 20, totalElements: 2, totalPages: 1 });
  const loadDetail = (id, signal) => {
    detailCalls.push(id);
    if (mode === 'fail503') {
      mode = 'resolveB';
      return Promise.reject(new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503));
    }
    if (mode === 'resolveB') {
      return Promise.resolve(memberB);
    }
    if (mode === 'fail404') {
      return Promise.reject(new WorkspaceServiceError('NOT_FOUND', 404));
    }
    return new Promise((resolve, reject) => {
      pendingDetails.push({ id, signal, resolve, reject });
    });
  };

  let sessionExpiredCount = 0;
  const props = {
    onSessionExpired: () => { sessionExpiredCount += 1; },
    onUnauthenticated: () => {},
    loadPage,
    loadDetail,
  };

  let tree = harness.render(() => EnterpriseMembersView(props));
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));

  // 1) Stale A -> close -> open B -> resolve B -> resolve stale A late -> modal MUST still show B
  const viewBtns = collectNodes(
    tree,
    (n) =>
      (n.type === 'button' && textOf(n).includes('Chi tiết')) ||
      (typeof n.type === 'function' && n.type.name === 'DetailAction'),
  );
  assert.equal(viewBtns.length, 2);
  void viewBtns[0].props.onClick(); // open A
  tree = harness.render(() => EnterpriseMembersView(props));
  const closeBtn = collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Đóng'))[0];
  closeBtn.props.onClick(); // close while A in flight
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.equal(pendingDetails[0].signal.aborted, true);

  void viewBtns[1].props.onClick(); // open B
  tree = harness.render(() => EnterpriseMembersView(props));
  pendingDetails[1].resolve(memberB);
  await new Promise((r) => setImmediate(r));
  pendingDetails[0].resolve(memberA); // stale A resolves late
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  let titleNode = collectNodes(tree, (n) => n.props && n.props.id === 'member-detail-title')[0];
  assert.equal(textOf(titleNode), memberB.loginName);
  collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Đóng'))[0].props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));

  // 2) Active account with mustChangePassword=true displays both fields independently + loginName title + "Tên đăng nhập" label
  void viewBtns[0].props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));
  pendingDetails.at(-1).resolve(memberA);
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  titleNode = collectNodes(tree, (n) => n.props && n.props.id === 'member-detail-title')[0];
  assert.equal(textOf(titleNode), memberA.loginName);
  const modalNode = collectNodes(tree, (n) => n.props && n.props.role === 'dialog')[0];
  const modalText = textOf(modalNode);
  assert.match(modalText, /Tên đăng nhập/);
  assert.match(modalText, /Đang hoạt động/);
  assert.match(modalText, /Có, cần đổi mật khẩu lần đầu/);
  collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Đóng'))[0].props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));

  // 3) Recoverable 503 on member B -> Retry calls loadDetail with member B's exact ID
  mode = 'fail503';
  void viewBtns[1].props.onClick();
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  const retryBtn = collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Thử lại'))[0];
  assert.ok(retryBtn);
  void retryBtn.props.onClick();
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  assert.equal(detailCalls.at(-1), memberB.id);
  assert.equal(detailCalls.at(-2), memberB.id);
  assert.equal(textOf(collectNodes(tree, (n) => n.props && n.props.id === 'member-detail-title')[0]), memberB.loginName);
  collectNodes(tree, (n) => n.type === 'button' && textOf(n).includes('Đóng'))[0].props.onClick();
  tree = harness.render(() => EnterpriseMembersView(props));

  // 4) 404 Not Found shows specific message with NO Retry button
  mode = 'fail404';
  void viewBtns[1].props.onClick();
  await new Promise((r) => setImmediate(r));
  tree = harness.render(() => EnterpriseMembersView(props));
  const notFoundDialog = collectNodes(tree, (n) => n.props && n.props.role === 'dialog')[0];
  assert.match(textOf(notFoundDialog), /Thành viên không còn tồn tại/);
  assert.equal(collectNodes(notFoundDialog, (n) => n.type === 'button' && textOf(n).includes('Thử lại')).length, 0);
  assert.equal(sessionExpiredCount, 0);
  harness.unmount();
});
