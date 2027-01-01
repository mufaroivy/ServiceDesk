const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../backend/controllers/userManagementController.js'), 'utf8');

async function run({role = 'IT Department Manager', action = 'grant', department, actor = 'Super Administrator', dbError} = {}) {
    const calls = [];
    const module = {exports: {}};
    vm.runInNewContext(source, {
        module,
        require(name) {
            assert.equal(name, '../config/db');
            return {pool: {query: async (sql, values) => {
                calls.push(Array.from(values));
                if (dbError) throw dbError;
                return {rows: []};
            }}};
        },
        console: {error() {}}
    });
    const req = {params: {userId: '20'}, user: {role_name: actor, user_id: 10},
        body: {role_name: role, action, department_id: department}};
    const res = {statusCode: 200, status(code) {this.statusCode = code; return this;},
        json(payload) {this.body = payload; return this;}};
    await module.exports.manageUserRole(req, res);
    return {status: res.statusCode, calls, body: res.body};
}
test('manager grant passes department to PostgreSQL', async () => {
    const r = await run({department: 2});
    assert.equal(r.status, 200);
    assert.deepEqual(r.calls[0], [10, 'Super Administrator', 20, 'IT Department Manager', 'grant', 2]);
});
test('IT Personnel remains department scoped', async () => {
    const r = await run({role: 'IT Personnel', department: '3'});
    assert.equal(r.status, 200);
    assert.equal(r.calls[0][5], 3);
});
test('manager grant without valid department is rejected before SQL', async () => {
    for (const department of [undefined, null, '', 0, -1, 1.5, true, {}, 'invalid']) {
        const r = await run({department});
        assert.equal(r.status, 400);
        assert.equal(r.calls.length, 0);
    }
});
test('service admin cannot grant manager role', async () => {
    const r = await run({actor: 'Service Administrator', department: 2});
    assert.equal(r.status, 403);
    assert.equal(r.calls.length, 0);
});
test('manager revoke does not require department', async () => {
    const r = await run({action: 'revoke'});
    assert.equal(r.status, 200);
    assert.equal(r.calls[0][5], null);
});
test('Head of IT does not change department', async () => {
    const r = await run({role: 'Head of IT', department: 2});
    assert.equal(r.status, 200);
    assert.equal(r.calls[0][5], null);
});
test('database invalid department error is handled', async () => {
    const r = await run({department: 999, dbError: {code: '22023', message: 'Invalid or inactive department'}});
    assert.equal(r.status, 400);
    assert.equal(r.body.message, 'Invalid or inactive department');
});
