const assert=require('node:assert/strict');
const {publicSecurity,checkRoleEndpoints,checkFixtures,results}=require('./read_only_regression.cjs');
const J=(status,data={})=>({status,headers:{get:()=> 'application/json'},json:async()=>data});
const success=data=>J(200,{success:true,data});
let role='Requester';
let leak=false;
global.fetch=async(url,opts)=>{
    const path=new URL(url).pathname.replace(/^\/api/,'');
    const auth=opts.headers.Authorization;
    if(!auth||auth==='Bearer intentionally-invalid-token')return J(401);
    if(path==='/tickets/help-centre')return success({articles:[],departments:[]});
    if(path==='/tickets/categories')return ['Requester','Service Administrator'].includes(role)?success([]):J(403);
    if(path==='/tickets/assistant')return ['Requester','Service Administrator'].includes(role)?success({source:'Local'}):J(403);
    if(path==='/tickets/department-dashboard')return role==='IT Personnel'?success({department_id:2}):J(403);
    if(path==='/tickets/management-dashboard')return ['Service Administrator','IT Department Manager','Head of IT'].includes(role)?success({}):J(403);
    if(path.endsWith('/export')){
        const has=path.includes('department-dashboard')?role==='IT Personnel':['Service Administrator','IT Department Manager','Head of IT'].includes(role);
        return has?{status:200,headers:{get:()=> 'text/csv'},body:{cancel:async()=>{}}}:J(403);
    }
    if(path==='/tickets')return success([{ticket_id:1,title:'Demo',...(leak?{priority:'High'}:{})}]);
    if(path.endsWith('/ai-recommendation')||path.endsWith('/assignment-options'))return role==='Service Administrator'?success({}):J(403);
    if(path==='/tickets/1')return success({ticket_id:1,title:'Demo'});
    if(path==='/tickets/1/history')return J(200,{success:true,ticket:{ticket_id:1},comments:[{is_internal:false}]});
    if(path==='/tickets/1/attachments')return success([{attachment_id:10,is_internal:false}]);
    if(path==='/tickets/2/attachments')return success([]);
    return J(404);
};
(async()=>{
    await publicSecurity();
    for(const active of ['Requester','IT Personnel','Service Administrator','IT Department Manager','Head of IT','Super Administrator']){
        role=active;
        const list=await checkRoleEndpoints('test',role);
        if(role==='Requester')await checkFixtures('test',role,list,'1','2','11','12');
    }
    assert.equal(results.filter(r=>r.status==='FAIL').length,0);
    leak=true;role='Requester';const list=await checkRoleEndpoints('test',role);
    await checkFixtures('test',role,list,'1','2','11','12');
    assert.ok(results.some(r=>r.status==='FAIL'&&r.label==='Requester list hides classification and staff fields'));
    console.log('PASS: endpoint matrix and modelled requester disclosure detected.');
})().catch(e=>{console.error(e);process.exitCode=1;});
