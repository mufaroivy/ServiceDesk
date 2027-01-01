const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const emailService = require('../backend/services/passwordResetEmail');
const code = fs.readFileSync(path.join(__dirname, '../backend/controllers/passwordRecoveryController.js'), 'utf8');
const configEnv = {
    NODE_ENV: 'production',
    PASSWORD_RESET_EMAIL_ENABLED: 'true',
    PASSWORD_RESET_APP_URL: 'https://demo.example.org',
    RESEND_API_KEY: 'mock-key',
    PASSWORD_RESET_FROM_EMAIL: 'Service Desk <onboarding@resend.dev>',
    PASSWORD_RESET_ALLOWED_RECIPIENTS: 'tester@company.dev'
};
const env = {...configEnv, JWT_SECRET: 'mock-secret-only-for-tests'};
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const ehash = value => crypto.createHmac('sha256', env.JWT_SECRET).update(value).digest('hex');

function harness(options={}) {
    const user = {user_id: 9, email: 'tester@company.dev', session_version: 7, is_active: true, ...options.user};
    const calls = [], emails = [], passwords = [];
    let record = options.record || null;
    const limits = new Map();
    const module = {exports: {}};
    function rows(list) { return {rows: list}; }
    async function query(sql, params=[]) {
        calls.push({sql, params: [...params]});
        if (sql.includes('INSERT INTO public.password_reset_rate_limits')) {
            const [key, max] = params;
            const num = limits.get(key) || 0;
            if (num >= max) return rows([]);
            limits.set(key, num + 1);
            return rows([{request_count: num + 1}]);
        }
        if (sql.includes('DELETE FROM public.password_reset_rate_limits')) return rows([]);
        if (sql.includes('LOWER(email)')) return rows(user.email === params[0] && !options.unknown ? [user] : []);
        if (sql.includes('INSERT INTO public.password_reset_tokens')) {
            record = {user_id: params[0], token_hash: params[1], email_hash: params[2], session_version: params[3], expired: false};
            return rows([]);
        }
        if (sql.includes('SELECT user_id FROM public.password_reset_tokens')) {
            return rows(record && !record.expired && record.token_hash === params[0] ? [{user_id: user.user_id}] : []);
        }
        if (sql.includes('FROM public.users WHERE user_id')) return rows([user]);
        if (sql.includes('SELECT email_hash, session_version FROM public.password_reset_tokens')) {
            return rows(record && !record.expired && record.token_hash === params[1] ? [record] : []);
        }
        if (sql.includes('UPDATE public.users SET password_hash')) {
            passwords.push(params[0]); user.session_version++; return rows([]);
        }
        if (sql.includes('DELETE FROM public.password_reset_tokens')) {
            record = null; return rows([]);
        }
        if (sql.includes('set_config') || sql.includes('INSERT INTO public.audit_logs')) return rows([]);
        throw new Error('Unexpected test SQL');
    }
    vm.runInNewContext(code, {
        module, process: {env}, console: {error() {}},
        setTimeout(fn) {fn();},
        require(name) {
            if (name === 'node:crypto') return crypto;
            if (name === 'bcryptjs') return {hash: async () => 'mock-password-hash'};
            if (name.includes('transaction')) return {withTransaction: fn => fn({query})};
            if (name.includes('passwordValidator')) return {validatePassword: p => typeof p === 'string' && p.length >= 6 ? [] : ['Invalid password']};
            if (name.includes('passwordResetEmail')) return {
                ...emailService, getResetConfig: () => options.disabled ? null : emailService.getResetConfig(env),
                sendResetEmail: async (cfg, address, token) => {emails.push({address, token}); if(options.providerFailure) throw new Error('mock failure');}
            };
            throw new Error(name);
        }
    });
    async function request(name, body) {
        const res={statusCode:200,set(){return this;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};
        await module.exports[name]({body}, res);
        return res;
    }
    return { request, calls, emails, passwords, user, record: () => record };
}

test('email config requires HTTPS in production, explicit recipients and key', () => {
    assert.ok(emailService.getResetConfig(configEnv));
    assert.equal(emailService.getResetConfig({...configEnv,PASSWORD_RESET_APP_URL:'http://localhost:3000'}),null);
    assert.equal(emailService.getResetConfig({...configEnv,PASSWORD_RESET_ALLOWED_RECIPIENTS:''}),null);
    assert.equal(emailService.getResetConfig({...configEnv,RESEND_API_KEY:''}),null);
});
test('fictional email is never eligible, even with unrestricted sending', () => {
    assert.equal(emailService.isEligibleRecipient('sarah@servicedesk.example',{allowed:'*'}),false);
    assert.equal(emailService.isEligibleRecipient('other@company.dev',{allowed:['tester@company.dev']}),false);
});
test('delivery uses HTTPS API, token in fragment and no credential in URL', async () => {
    const config=emailService.getResetConfig(configEnv);
    await emailService.sendResetEmail(config,'tester@company.dev','a'.repeat(64),async (url,opts)=>{
        assert.equal(url,'https://api.resend.com/emails');
        const data=JSON.parse(opts.body);
        assert.ok(data.text.includes('https://demo.example.org/reset-password#token='));
        assert.equal(opts.headers.Authorization,'Bearer mock-key');
        return {ok:true};
    });
});
test('forgot issues random token but stores only hash',async()=>{
    const h=harness();
    const r=await h.request('forgotPassword',{email:'Tester@company.dev'});
    assert.equal(r.statusCode,200);
    assert.equal(h.emails.length,1);
    const token=h.emails[0].token;
    assert.match(token,/^[a-f0-9]{64}$/);
    assert.equal(h.record().token_hash,digest(token));
    assert.ok(!JSON.stringify(r.body).includes(token));
});
test('unknown, inactive and mail failure yield same generic response',async()=>{
    const normal=await harness().request('forgotPassword',{email:'tester@company.dev'});
    for(const options of [{unknown:true},{user:{is_active:false}},{providerFailure:true}]){
        const h=harness(options);
        const r=await h.request('forgotPassword',{email:'tester@company.dev'});
        assert.equal(r.statusCode,200);
        assert.equal(r.body.message,normal.body.message);
    }
});
test('per-email rate limit allows at most three issues per window',async()=>{
    const h=harness();
    for(let i=0;i<4;i++) await h.request('forgotPassword',{email:'tester@company.dev'});
    assert.equal(h.emails.length,3);
});
test('new request supersedes previous token; reset increments version and consumes token',async()=>{
    const h=harness();
    await h.request('forgotPassword',{email:'tester@company.dev'});
    await h.request('forgotPassword',{email:'tester@company.dev'});
    const [old,fresh]=h.emails.map(x=>x.token);
    const submit=t=>h.request('resetPassword',{token:t,new_password:'NewPass!1',confirm_password:'NewPass!1'});
    assert.equal((await submit(old)).statusCode,400);
    assert.equal((await submit(fresh)).statusCode,200);
    assert.equal(h.user.session_version,8);
    assert.equal(h.record(),null);
    assert.equal((await submit(fresh)).statusCode,400);
    assert.equal(h.passwords.length,1);
    assert.ok(h.calls.some(x=>x.sql.includes('auth.password_reset')));
});
test('expired and session-version-mismatched token rejected',async()=>{
    const token='b'.repeat(64);
    for(const extra of [{expired:true},{session_version:6},{email_hash:ehash('other@company.dev')}]){
        const h=harness({record:{token_hash:digest(token),email_hash:ehash('tester@company.dev'),session_version:7,...extra}});
        const r=await h.request('resetPassword',{token,new_password:'NewPass!1',confirm_password:'NewPass!1'});
        assert.equal(r.statusCode,400);
        assert.equal(h.passwords.length,0);
    }
});
test('invalid input and mismatched passwords rejected before DB',async()=>{
    const h=harness();
    assert.equal((await h.request('resetPassword',{token:'invalid'})).statusCode,400);
    assert.equal((await h.request('resetPassword',{token:'a'.repeat(64),new_password:'NewPass!1',confirm_password:'Different!1'})).statusCode,400);
    assert.equal(h.calls.length,0);
});
test('unconfigured recovery returns clear unavailable status',async()=>{
    const h=harness({disabled:true});
    assert.equal((await h.request('forgotPassword',{email:'tester@company.dev'})).statusCode,503);
    assert.equal(h.calls.length,0);
});
