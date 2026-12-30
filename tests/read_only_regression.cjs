// Stage 32 local API regression. No dependencies, no credential/token files.
// Run in Windows CMD: node tests\read_only_regression.cjs
// Only connect to this project's local backend. Never prints response bodies or tokens.
const readline = require('node:readline');
const { Writable } = require('node:stream');
const assert = require('node:assert/strict');
const BASE = 'http://127.0.0.1:5000/api';
const ROLES = ['Requester','IT Personnel','Service Administrator','IT Department Manager','Head of IT','Super Administrator'];
const results = [];
function report(label,status,detail='') {
    results.push({label,status});
    console.log('['+status+'] '+label+(detail?' — '+detail:''));
}
function check(label,condition,detail='') {report(label,condition?'PASS':'FAIL',detail);}
function skip(label,detail) {report(label,'SKIP',detail);}
async function prompt(label,secret=false) {
    if (secret && !process.stdin.isTTY) throw Error('A local interactive Command Prompt is required for token input.');
    if (!secret) {
        const rl=readline.createInterface({input:process.stdin,output:process.stdout});
        try {return (await new Promise(resolve=>rl.question(label,resolve))).trim();}
        finally {rl.close();}
    }
    // Suppress all echo from readline (including pasted token).
    process.stdout.write(label);
    const silent=new Writable({write(_chunk,_encoding,cb){cb();}});
    const rl=readline.createInterface({input:process.stdin,output:silent,terminal:true,historySize:0});
    try {
        return (await new Promise((resolve,reject)=>{
            rl.once('SIGINT',()=>reject(Error('Cancelled')));
            rl.question('',resolve);
        })).trim();
    } finally {rl.close();process.stdout.write('\n');}
}
const validId = x=>/^[1-9]\d{0,18}$/.test(x||'') && BigInt(x)<=9223372036854775807n;
async function askId(label) {
    while(true) {
        const x=await prompt(label+' (Enter to skip): ');
        if(!x||validId(x))return x;
        console.log('Enter a positive numeric database ID.');
    }
}
async function request(path,token,method='GET',payload) {
    const headers={Accept:'application/json, text/csv, application/octet-stream'};
    if(token)headers.Authorization='Bearer '+token;
    if(payload!==undefined)headers['Content-Type']='application/json';
    try {
        const r=await fetch(BASE+path,{method,headers,redirect:'manual',signal:AbortSignal.timeout(15000),
            ...(payload!==undefined?{body:JSON.stringify(payload)}:{})});
        const type=r.headers.get('content-type')||'';
        let json=null;
        // Do not save/download attachments or exports; read JSON metadata only.
        if(type.toLowerCase().includes('application/json')) {
            try {json=await r.json();}catch{}
        } else {
            await r.body?.cancel();
        }
        return {status:r.status,type,json};
    } catch {
        return {status:0,type:'',json:null};
    }
}
const ok = r => r.status===200 && r.json?.success===true;
const csv = r => r.status===200 && r.type.toLowerCase().includes('text/csv');
const denied = r => [403,404].includes(r.status);
const isInternal = v => v===true||v===1||v==='true'||v==='t';
const idEquals = (a,b)=>String(a)===String(b);
const arrayData = r=>Array.isArray(r.json?.data)?r.json.data:null;
// Requester must not receive private classification or staff assignment metadata.
const hiddenKeys = ['ticket_type','priority','department_id','department_name','assigned_to','technician_name',
    'assignee_name','assigned_to_name','suggested_type','suggested_priority','suggested_department_id'];
const privateKeys = ticket=>hiddenKeys.filter(key=>ticket && ticket[key]!==undefined && ticket[key]!==null && ticket[key]!=='');
function expectedStatus(label,r,expected) {check(label,expected.includes(r.status),'HTTP '+(r.status||'connection failed'));}
function checkRequesterTicket(label,ticket) {
    if (!ticket || typeof ticket!=='object') { report(label,'FAIL','Ticket object missing');return;}
    const visible=privateKeys(ticket);
    check(label,visible.length===0,visible.length?'Private fields returned: '+visible.join(', '):'No private fields returned');
}
async function publicSecurity() {
    for(const path of ['/tickets','/tickets/help-centre','/tickets/categories','/tickets/department-dashboard','/tickets/management-dashboard']) {
        const r=await request(path);
        expectedStatus('Unauthenticated '+path,r,[401,403]);
    }
    const invalid=await request('/tickets','intentionally-invalid-token');
    expectedStatus('Invalid bearer token rejected',invalid,[401,403]);
}
async function checkRoleEndpoints(token,role) {
    const r=await request('/tickets/help-centre',token);
    check('Published Help Centre accessible',ok(r)&&Array.isArray(r.json?.data?.articles)&&Array.isArray(r.json?.data?.departments),'HTTP '+r.status);
    const canSubmit=['Requester','Service Administrator'].includes(role);
    const cat=await request('/tickets/categories',token);
    if(canSubmit)check('Submission categories available',ok(cat)&&Array.isArray(cat.json?.data),'HTTP '+cat.status);
    else expectedStatus('Submission categories blocked for this role',cat,[403,404]);
    const dep=await request('/tickets/department-dashboard',token);
    if(role==='IT Personnel'){
        check('IT Personnel dashboard accessible',ok(dep),'HTTP '+dep.status);
        if(ok(dep)&&dep.json.data===null)skip('Department metrics','Account has no active department; choose an assigned technician for this test');
    } else expectedStatus('IT Personnel-only dashboard blocked',dep,[403,404]);
    const depCsv=await request('/tickets/department-dashboard/export',token);
    if(role==='IT Personnel'){
        if(ok(dep)&&dep.json.data===null)skip('Department export','No active department');
        else check('Department CSV export accessible',csv(depCsv),'HTTP '+depCsv.status);
    } else expectedStatus('Department CSV blocked',depCsv,[403,404]);
    const reporting=['Service Administrator','IT Department Manager','Head of IT'].includes(role);
    const mgmt=await request('/tickets/management-dashboard',token);
    if(reporting)check('Management dashboard accessible',ok(mgmt),'HTTP '+mgmt.status);
    else expectedStatus('Management dashboard blocked',mgmt,[403,404]);
    const mgmtCsv=await request('/tickets/management-dashboard/export',token);
    if(reporting)check('Management CSV accessible',csv(mgmtCsv),'HTTP '+mgmtCsv.status);
    else expectedStatus('Management CSV blocked',mgmtCsv,[403,404]);
    // POST assistant is a computation only (explicit consent false). No ticket creation.
    const help=await request('/tickets/assistant',token,'POST',{issue:'Fictional test: printer offline',answers:[],consent:false});
    if(canSubmit)check('Local assistant works without Gemini',ok(help)&&help.json?.data?.source==='Local','HTTP '+help.status);
    else expectedStatus('Assistant endpoint blocked for non-submitter',help,[403,404]);
    return request('/tickets',token);
}
async function checkFixtures(token,role,list,allowed,forbidden,internalAttachment,foreignAttachment) {
    const rows=arrayData(list);
    check('Ticket list request succeeds',ok(list)&&Array.isArray(rows),'HTTP '+list.status);
    if(role==='Requester'&&rows) {
        const exposed=[...new Set(rows.flatMap(privateKeys))];
        check('Requester list hides classification and staff fields',exposed.length===0,exposed.length?'Private fields returned: '+exposed.join(', '):'');
    }
    if(allowed&&rows)check('Expected visible fixture is listed',rows.some(t=>idEquals(t.ticket_id,allowed)));
    if(forbidden&&rows)check('Expected out-of-scope fixture is not listed',!rows.some(t=>idEquals(t.ticket_id,forbidden)));
    const fixture=allowed||forbidden;
    if(fixture) {
        const rec=await request('/tickets/'+fixture+'/ai-recommendation',token);
        const assignment=await request('/tickets/'+fixture+'/assignment-options',token);
        if(role==='Service Administrator'){
            check('Admin private recommendation accessible',ok(rec),'HTTP '+rec.status);
            check('Admin assignment options accessible',ok(assignment),'HTTP '+assignment.status);
        } else {
            expectedStatus('Private AI recommendation blocked',rec,[403,404]);
            expectedStatus('Assignment options blocked',assignment,[403,404]);
        }
    } else skip('Private recommendation and assignment endpoints','No fixture ID supplied');
    if(allowed) {
        const detail=await request('/tickets/'+allowed,token);
        check('Expected visible fixture detail accessible',ok(detail),'HTTP '+detail.status);
        if(role==='Requester'&&ok(detail))checkRequesterTicket('Requester detail protects private fields',detail.json.data);
        if(['Requester','IT Personnel','Service Administrator'].includes(role)) {
            const history=await request('/tickets/'+allowed+'/history',token);
            check('Expected visible fixture history accessible',ok(history),'HTTP '+history.status);
            if(role==='Requester'&&ok(history)) {
                const comments=history.json.comments||history.json.data?.comments;
                check('Requester history contains no internal notes',Array.isArray(comments)&&comments.every(c=>!isInternal(c.is_internal)));
                const hTicket=history.json.ticket||history.json.data?.ticket;
                if(hTicket)checkRequesterTicket('Requester history protects ticket metadata',hTicket);
            }
            const attachments=await request('/tickets/'+allowed+'/attachments',token);
            check('Expected visible fixture attachment metadata accessible',ok(attachments)&&Array.isArray(arrayData(attachments)),'HTTP '+attachments.status);
            if(role==='Requester'&&ok(attachments)) {
                check('Requester cannot list internal attachments',Array.isArray(arrayData(attachments))&&arrayData(attachments).every(a=>!isInternal(a.is_internal)));
                if(internalAttachment) {
                    const file=await request('/tickets/'+allowed+'/attachments/'+internalAttachment+'/download',token);
                    expectedStatus('Requester cannot directly download internal file',file,[403,404]);
                } else skip('Internal attachment direct download','No internal attachment ID supplied');
            }
        }
    } else skip('Visible detail/history/attachment scope','No expected visible fixture supplied');
    if(forbidden) {
        const detail=await request('/tickets/'+forbidden,token);
        expectedStatus('Out-of-scope ticket detail denied',detail,[403,404]);
        const history=await request('/tickets/'+forbidden+'/history',token);
        expectedStatus('Out-of-scope ticket history denied',history,[403,404]);
        const attachments=await request('/tickets/'+forbidden+'/attachments',token);
        check('Out-of-scope attachment metadata not exposed',denied(attachments)||(ok(attachments)&&Array.isArray(arrayData(attachments))&&arrayData(attachments).length===0),'HTTP '+attachments.status);
        if(foreignAttachment) {
            const file=await request('/tickets/'+forbidden+'/attachments/'+foreignAttachment+'/download',token);
            expectedStatus('Out-of-scope direct attachment download denied',file,[403,404]);
            if(allowed){
                const mismatch=await request('/tickets/'+allowed+'/attachments/'+foreignAttachment+'/download',token);
                expectedStatus('Attachment ID cannot be reused under a different ticket',mismatch,[403,404]);
            }
        } else skip('Direct out-of-scope attachment download','No attachment ID supplied');
    } else skip('Out-of-scope ticket/attachment checks','No forbidden fixture supplied');
}
async function main(){
    console.log('SERVICE DESK — STAGE 32 | LOCAL API PERMISSION CHECKS');
    console.log('Backend: '+BASE+' | No tokens, passwords, response bodies or files are saved.');
    await publicSecurity();
    let token=await prompt('Paste current Authorization token (input is hidden; Enter to end after anonymous tests): ',true);
    token=token.replace(/^Bearer\s+/i,'').trim();
    if(!token){skip('Authenticated role checks','No token supplied');return;}
    if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)){
        report('Token format','FAIL','Copy the current Bearer JWT from a local ticket request in DevTools.');return;
    }
    const profile=await request('/auth/me',token);
    const user=profile.json?.user||profile.json?.data?.user||profile.json?.data;
    const role=user?.active_role||user?.role_name;
    if(!ok(profile)||!ROLES.includes(role)){
        report('Current active role verification','FAIL','HTTP '+profile.status+'; no recognised active role in profile. Do not paste response bodies.');return;
    }
    report('Current active role','PASS',role);
    console.log('Enter only controlled test fixture IDs, not production ticket IDs.');
    let allowed='',forbidden='',internalAttachment='',foreignAttachment='';
    if(['Requester','IT Personnel','Service Administrator'].includes(role)){
        allowed=await askId('Ticket ID you should be able to see');
        if(role!=='Service Administrator')forbidden=await askId('Different ticket ID you must NOT be able to see');
        if(role==='Requester'&&allowed)internalAttachment=await askId('Internal attachment ID on visible fixture');
        if(forbidden)foreignAttachment=await askId('Public attachment ID on forbidden fixture');
    } else {
        // Aggregate-report roles: known fixture ID tests protected routes only.
        const example=await askId('Known demo ticket ID for permission checks');
        if(example){
            // No assumption on manager's actual ticket-detail scope; those paths are manually verified.
            const rec=await request('/tickets/'+example+'/ai-recommendation',token);
            expectedStatus('Private AI recommendation blocked',rec,[403,404]);
            const assignment=await request('/tickets/'+example+'/assignment-options',token);
            expectedStatus('Assignment options blocked',assignment,[403,404]);
        }
        skip('Individual ticket scope for reporting/admin roles','Verify applicable scope manually in UI and against agreed role requirements');
    }
    const list=await checkRoleEndpoints(token,role);
    if(['Requester','IT Personnel','Service Administrator'].includes(role)){
        if(allowed&&forbidden&&allowed===forbidden){report('Fixture setup','FAIL','Visible and forbidden IDs must differ.');return;}
        await checkFixtures(token,role,list,allowed,forbidden,internalAttachment,foreignAttachment);
    }
    token='';
}
if(require.main===module){
 main().catch(()=>report('Test runner','FAIL','Cancelled or local runner error; retry in a normal CMD window.')).finally(()=>{
    const pass=results.filter(x=>x.status==='PASS').length,fail=results.filter(x=>x.status==='FAIL').length,skipped=results.filter(x=>x.status==='SKIP').length;
    console.log('\nSUMMARY: '+pass+' PASS | '+fail+' FAIL | '+skipped+' SKIP');
    if(skipped)console.log('SKIP is not a pass; complete the applicable checks manually.');
    if(fail)process.exitCode=1;
 });
}
module.exports={privateKeys,validId,ok,csv,denied,isInternal,idEquals,publicSecurity,checkRoleEndpoints,checkFixtures,results};
