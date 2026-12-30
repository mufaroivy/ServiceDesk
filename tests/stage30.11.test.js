const assert = require('node:assert/strict');
const { assistantReply, prepareRecommendation, saveRecommendation } = require('../backend/services/ticketAiService');
const { localTriage } = require('../backend/services/supportKnowledge');
const answerResult = data => ({ok:true,json:async()=>({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(data)}]}]})});
const response = {article_id:'email',assessment:'Since websites work, this may be specific to Outlook.', checks:['Check whether Outlook shows Working Offline.', 'Observe whether the message stays in the Outbox.'],question_id:'email_error',question_text:'Does Outlook show Working Offline or an error when you send a message?'};
(async()=>{
    process.env.AI_ENABLED='false';
    process.env.GEMINI_API_KEY='not-a-real-key';
    process.env.GEMINI_MODEL='gemini-4-hydrogen';
    process.env.GEMINI_FALLBACK_MODEL='gemini-3.8-flash';
    let calls=[];
    global.fetch=async()=>{throw Error('No online call expected');};
    const issue='My laptop connects to Wi-Fi but Outlook cannot send emails.';
    const local=await assistantReply(1,issue,[],false);
    assert.equal(local.source,'Local');
    assert.equal(local.article.title,'Email or Outlook issue');
    assert.equal(local.question.id,'email_scope');
    const history=[{question_id:local.question.id, question:local.question.text,answer:'Yes, Chrome works perfectly.'}];
    const localNext=await assistantReply(1,issue,history,false);
    assert.match(localNext.assessment,/wider connection may be working/);
    assert.equal(localNext.question.id,'email_error');
    process.env.AI_ENABLED='true';
    global.fetch=async(url,opts)=>{
        const body=JSON.parse(opts.body);
        calls.push(body.model);
        assert.equal(body.store,false);
        assert.equal(opts.headers['x-goog-api-key'],'not-a-real-key');
        assert.ok(body.input.includes(history[0].question));
        assert.ok(body.input.includes(history[0].answer));
        if(body.model==='gemini-4-hydrogen') return {ok:false,status:503};
        return answerResult(response);
    };
    const online=await assistantReply(2,issue,history,true);
    assert.deepEqual(calls,['gemini-4-hydrogen','gemini-3.8-flash']);
    assert.equal(online.model,'gemini-3.8-flash');
    assert.equal(online.source,'Gemini');
    assert.equal(online.assessment,response.assessment);
    assert.equal(online.question.text,response.question_text);
    assert.deepEqual(online.article.steps,response.checks);
    assert.ok(online.draft.description.includes(history[0].question));
    // A later turn uses the backup immediately due to primary cooldown.
    calls=[];
    global.fetch=async(url,opts)=>{
        calls.push(JSON.parse(opts.body).model);
        return answerResult({...response,question_id:'none',question_text:''});
    };
    history.push({question_id:online.question.id,question:online.question.text,answer:'It shows Working Offline.'});
    const final=await assistantReply(2,issue,history,true);
    assert.equal(final.question,null);
    assert.deepEqual(calls,['gemini-3.8-flash']);
    assert.ok(final.draft.description.includes(response.question_text));
    assert.ok(final.draft.description.includes('It shows Working Offline.'));
    // No third question; inappropriate output must not be displayed.
    global.fetch=async()=>answerResult({...response,question_id:'scope',question_text:'Are other colleagues affected?'});
    const tooMany=await assistantReply(3,issue,history,true);
    assert.equal(tooMany.source,'Local');
    assert.equal(tooMany.question,null);
    global.fetch=async()=>answerResult({...response, checks:['Disable your antivirus and execute a script.']});
    assert.equal((await assistantReply(4,issue,[],true)).source,'Local');
    // Privacy and security: provider is not called for these inputs.
    let prohibited=0;
    global.fetch=async()=>{prohibited++;return answerResult(response);};
    assert.equal((await assistantReply(5,'Contact tester@example.com',[],true)).online_status,'privacy_check');
    assert.equal((await assistantReply(5,'I received a phishing email',[],true)).online_status,'security_guidance');
    assert.equal(prohibited,0);
    // Same private recommendation and storage contract as Stage 30.
    const db={query:async()=>({rows:[{department_id:1,department_name:'Applications Development & Support',category_match:true}]})};
    global.fetch=async()=>answerResult({suggested_type:'Incident',suggested_priority:'Medium',department:'Applications Development & Support'});
    const rec=await prepareRecommendation(db,6,'Outlook error','Outbox not sending',1,true);
    assert.equal(rec.source,'Gemini');
    assert.equal(rec.suggested_department_id,1);
    assert.match(rec.reason,/gemini-3.8-flash/);
    let stored;
    await saveRecommendation({query:async(sql,args)=>{stored=args;}},42,rec);
    assert.equal(stored[0],42);
    assert.equal(stored[5],'Gemini');
    assert.equal(localTriage('Suspicious email','Phishing').suggested_priority,'High');
    // Both models inaccessible: manual ticket and local help still available.
    global.fetch=async()=>({ok:false,status:503});
    const fallback=await assistantReply(7,issue,[],true);
    assert.equal(fallback.source,'Local');
    assert.equal(fallback.online_status,'unavailable');
    const recFallback=await prepareRecommendation(db,7,'Outlook error','Cannot send emails',1,true);
    assert.equal(recFallback.source,'Local');
    console.log('PASS: Stage 30.11 mocked failover, cooldown, context, privacy, question limit, validation, triage and fallback tests.');
})().catch(e=>{console.error(e);process.exitCode=1;});
