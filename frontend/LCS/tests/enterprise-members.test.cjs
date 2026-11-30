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
