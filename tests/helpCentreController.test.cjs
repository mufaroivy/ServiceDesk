const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let queries=[];
let fail=false;
const pool={query:async sql=>{
 queries.push(sql);
 if(fail) throw {code:'mock'};
 if(sql.includes('FROM public.knowledge_articles')) return {rows:[{article_id:1,title:'A published article'}]};
 if(sql.includes('FROM public.categories')) return {rows:[{category_id:1,category_name:'Printer Issues'}]};
 return {rows:[{department_id:2,department_name:'Networks'}]};
}};
const moduleMock={exports:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../backend/controllers/helpCentreController.js'),'utf8'),{
 module:moduleMock,require:p=>{assert.equal(p,'../config/db');return {pool};},console:{error:()=>{}}
});
const fn=moduleMock.exports.getHelpCentre;
const res={statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
(async()=>{
 await fn({user:{user_id:2}},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.body.data.articles[0].article_id,1);
 assert.equal(queries.length,3);
 assert.ok(queries[2].includes('a.is_published = TRUE'));
 assert.ok(queries[2].includes('c.is_active = TRUE'));
 assert.ok(queries[2].includes('d.is_active = TRUE'));
 assert.ok(!queries.some(s=>/public\.tickets\b|public\.users\b/.test(s)));
 const route=fs.readFileSync(path.join(__dirname,'../backend/routes/ticketRoutes.js'),'utf8');
 assert.ok(route.indexOf('router.use(authenticate)')<route.indexOf("router.get('/help-centre'"));
 assert.ok(route.indexOf("router.get('/help-centre'")<route.indexOf("    '/:id',"));
 fail=true;await fn({user:{user_id:2}},res);assert.equal(res.statusCode,500);
 console.log('PASS: controller response, authenticated route order, published/active predicates and error path.');
})().catch(e=>{console.error(e);process.exitCode=1;});
