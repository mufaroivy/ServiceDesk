const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { normalizeEmail } = require('../backend/utils/emailValidation');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
function load(file, stubs, extra = '') {
    const module = {exports: {}};
    vm.runInNewContext(read(file) + extra, {
        module, exports: module.exports, require: name => {
            if (Object.hasOwn(stubs,name)) return stubs[name];
            throw new Error('Unexpected require ' + name);
        }, process: {env:{JWT_SECRET:'test-only-secret-123456789012345678'}}, Buffer, console:{error(){}}
    });
    return module.exports;
}
function response() { return {statusCode:200,set(){return this},status(n){this.statusCode=n;return this},json(data){this.data=data;return this}}; }
const good = [' Person+tag@Example.COM ', 'a.b@sub.example.co.zw','demo@company.example','user-name@your-site.com'];
const bad = ['plain','a@b','a@b..com','a@-test.com','a@b-.com','a@@b.com','.a@test.com','a..b@test.com','a.@test.com','a b@test.com','a@b.123','a@b.c','a@b_com','a'.repeat(65)+'@test.com',null,{}];
test('common email syntax is checked identically in frontend and backend',async()=>{
    const {normalizeEmail: browser} = await import('../frontend/src/utils/emailValidation.mjs');
    for(const email of good) {
        assert.ok(normalizeEmail(email));assert.equal(browser(email),normalizeEmail(email));
    }
    for(const email of bad) {assert.equal(normalizeEmail(email),'');assert.equal(browser(email),'');}
    assert.equal(normalizeEmail(good[0]),'person+tag@example.com');
});
function authFixture() {
    let inserts=0,hashes=0,queries=0, duplicate=false, loginEmail;
    const pool={query:async(sql,params)=>{
        queries++;
        if(sql.includes('INSERT INTO public.users')) {
            if(duplicate) throw Object.assign(new Error('duplicate'),{code:'23505'});
            inserts++;
            assert.equal(params[2],'owner@realmail.com');
            return {rows:[{user_id:99,email:params[2]}]};
        }
        if(sql.includes('FROM public.roles')) return {rows:[{role_id:1}]};
        if(sql.includes('WHERE LOWER(u.email)')) {loginEmail=params[0];return {rows:[]};}
        if(sql.includes('INSERT INTO public.audit_logs')) return {rows:[]};
        throw Error(sql);
    }};
    const auth=load('backend/controllers/authController.js',{
        bcryptjs:{hash:async()=>{hashes++;return 'hash'}},jsonwebtoken:{},'../config/db':{pool},
        '../utils/roles': {ROLES:{REQUESTER:'Requester'}}, '../utils/passwordValidator':{validatePassword:()=>[]},
        '../utils/emailValidation':{normalizeEmail}
    });
    const input={first_name:'Demo',last_name:'User',email:' OWNER@realmail.com ',confirm_email:'owner@realmail.com',password:'Abc123!',employee_number:'123'};
    return {auth,input,get inserts(){return inserts},get hashes(){return hashes},get queries(){return queries},get loginEmail(){return loginEmail},set duplicate(v){duplicate=v}};
}
test('registration works with matching valid email and no external email service',async()=>{
    const f=authFixture(),res=response();await f.auth.register({body:f.input},res);
    assert.equal(res.statusCode,201);assert.equal(f.hashes,1);assert.equal(f.inserts,1);
    assert.equal(res.data.user.active_role,'Requester');
});
test('invalid or nonmatching confirmation is rejected before account creation',async()=>{
    const f=authFixture();
    for(const body of [{...f.input,email:'not-an-email'}, {...f.input,confirm_email:'different@realmail.com'}]) {
        const res=response();await f.auth.register({body},res);assert.equal(res.statusCode,400);
    }
    assert.equal(f.queries,0);assert.equal(f.hashes,0);assert.equal(f.inserts,0);
});
test('older registration clients remain compatible and duplicates fail cleanly',async()=>{
    const f=authFixture(),input={...f.input};delete input.confirm_email;
    let res=response();await f.auth.register({body:input},res);assert.equal(res.statusCode,201);
    f.duplicate=true;res=response();await f.auth.register({body:input},res);
    assert.equal(res.statusCode,409);assert.equal(f.inserts,1);
});
test('login rejects invalid syntax and normalizes a correctly formatted address',async()=>{
    const f=authFixture();let res=response();await f.auth.login({body:{email:'not-an-email',password:'Abc123!'}},res);
    assert.equal(res.statusCode,400);assert.equal(f.queries,0);
    res=response();await f.auth.login({body:{email:' OWNER@realmail.com ',password:'Abc123!'}},res);
    assert.equal(res.statusCode,401);assert.equal(f.loginEmail,'owner@realmail.com');
});
test('requester can cancel active status only; technician cannot cancel',()=>{
    const lifecycle=load('backend/controllers/ticketLifecycleController.js',{
        '../config/db':{},'../utils/ticketAccess':{},'../utils/ticketVisibility':{},'../services/notificationService':{}
    },'\nmodule.exports.statuses=getAllowedStatuses;');
    for(const status of ['New','Assigned','In Progress','Pending','Reopened']) assert.equal(lifecycle.statuses({active_role:'Requester'},{status,assigned_to:1}).includes('Cancelled'),true);
    for(const status of ['Resolved','Closed','Cancelled']) assert.equal(lifecycle.statuses({active_role:'Requester'},{status,assigned_to:1}).includes('Cancelled'),false);
    assert.equal(lifecycle.statuses({active_role:'IT Personnel'},{status:'Assigned',assigned_to:1}).includes('Cancelled'),false);
});
test('frontend greetings and AI fallback copy are consistent (source checks)',()=>{
    for(const file of ['Login','Register','Dashboard','DepartmentDashboard','ManagementDashboard']) {
        const source=read('frontend/src/screens/'+file+'.jsx');
        assert.match(source,/Welcome/);assert.doesNotMatch(source,/Welcome back/i);
    }
    const assistant=read('frontend/src/components/SupportAssistant.jsx');
    assert.match(assistant,/not_configured: 'AI unavailable — showing local guidance'/);
    assert.match(assistant,/configuration_error: 'AI unavailable — showing local guidance'/);
    assert.doesNotMatch(assistant,/AI is not configured|AI configuration error|Use online Gemini/);
});
test('registration requires no code and password recovery routes are preserved (source checks)',()=>{
    const routes=read('backend/routes/authRoutes.js');
    assert.match(routes,/\/forgot-password/);assert.match(routes,/\/reset-password/);
    assert.doesNotMatch(routes,/registration-code|registrationOtp/);
    assert.doesNotMatch(read('frontend/src/screens/Register.jsx'),/registration_challenge|verification_code|Send verification code/);
    assert.equal(fs.existsSync(path.join(root,'database/33_7_registration_otp.sql')),false);
});
test('previous polish is retained (source checks, not browser integration)',()=>{
    assert.match(read('frontend/src/context/AuthContext.jsx'),/sessionStorage/);
    assert.match(read('frontend/src/context/AuthContext.jsx'),/api.get\('\/auth\/me'/);
    assert.match(read('frontend/src/components/ProtectedRoute.jsx'),/!authReady/);
    for(const file of ['screens/NewTicket.jsx','components/TicketWorkspace.jsx','components/SupportAssistant.jsx','components/TicketAssignment.jsx','components/TicketExtras.jsx']) {
        assert.match(read('frontend/src/'+file),/\.trim\(\)\.length < 5/);
    }
    const readme=read('README.md');
    assert.doesNotMatch(readme,/## Deployment settings|```dotenv|```mermaid|Email-verified account registration/);
});
test('cancellation uses an in-app modal with explicit confirm and version protection (source check)',()=>{
    const source=read('frontend/src/components/TicketWorkspace.jsx');
    assert.doesNotMatch(source,/window\.confirm\(/);
    assert.match(source,/dialog\.showModal\(\)/);
    assert.match(source,/aria-labelledby=\{headingId\}/);
    assert.match(source,/onCancel=\{event/);
    assert.match(source,/Keep ticket/);
    assert.match(source,/Yes, cancel ticket/);
    assert.match(source,/setCancelRequest\(\{ version: data\.version \}\);\s*return;/);
    assert.match(source,/void submitStatus\('Cancelled', version\)/);
    assert.match(source,/ticket_version: version/);
    assert.match(source,/has been cancelled successfully/);
});
