const assert = require('node:assert/strict');
const { assistantReply, prepareRecommendation, saveRecommendation } = require('../backend/services/ticketAiService');
const { localTriage } = require('../backend/services/supportKnowledge');
(async () => {
    const db = {query: async () => ({rows: [
        {department_id: 2, department_name: 'Networks', category_match: true},
        {department_id: 4, department_name: 'Cybersecurity', category_match: false}
    ]})};
    process.env.AI_ENABLED = 'false';
    let calls = 0;
    global.fetch = async () => { calls++; throw Error('Unexpected call'); };
    const first = await assistantReply(99, 'Printer shows offline', [], false);
    assert.equal(first.source, 'Local');
    assert.match(first.article.title, /Printer/);
    const answers = [{question_id: first.question.id, answer: 'Offline'}];
    const second = await assistantReply(99, 'Printer shows offline', answers, false);
    assert.notEqual(second.question.id, first.question.id);
    answers.push({question_id: second.question.id, answer: 'Only my printer'});
    const third = await assistantReply(99, 'Printer shows offline', answers, false);
    assert.equal(third.question, null);
    assert.match(third.draft.description, /Only my printer/);
    const rec = await prepareRecommendation(db, 99, 'Printer offline', 'Cannot print', 1, false);
    assert.equal(rec.suggested_department_id, 2);
    assert.equal(rec.suggested_type, 'Incident');
    assert.equal(localTriage('Phishing', 'Suspicious link').suggested_priority, 'High');
    assert.equal(calls, 0);
    let saved;
    await saveRecommendation({query: async (sql, args) => {saved={sql,args};}}, 42, rec);
    assert.equal(saved.args[0], 42);
    assert.match(saved.sql, /ticket_ai_recommendations/);
    process.env.AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'fake-key';
    process.env.GEMINI_MODEL = 'gemini-helium';
    let body;
    global.fetch = async (url, options) => {
        calls++;
        body = JSON.parse(options.body);
        assert.equal(body.store, false);
        assert.equal(options.headers['x-goog-api-key'], 'fake-key');
        assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
        return {ok: true, json: async () => ({status:'completed', steps:[{type:'model_output', content:[{type:'text',text:JSON.stringify({article_id:'network',question_id:'scope'})}]}]})};
    };
    const online = await assistantReply(99, 'Internet connection failing', [], true);
    assert.equal(online.source, 'Gemini');
    assert.equal(online.question.id, 'scope');
    assert.equal(calls, 1);
    await assistantReply(99, 'Contact name@example.com', [], true);
    assert.equal(calls, 1);
    const duplicate = await assistantReply(99, 'Network issue', [{question_id:'scope',answer:'Only me'}], true);
    assert.equal(duplicate.source, 'Local');
    assert.notEqual(duplicate.question?.id, 'scope');
    global.fetch = async () => ({ok:false,status:429});
    const fallback = await assistantReply(100, 'Printer offline', [], true);
    assert.equal(fallback.source, 'Local');
    const privateRec = await prepareRecommendation(db, 100, 'Printer offline', 'Cannot print', 1, true);
    assert.equal(privateRec.source, 'Local');
    console.log('Stage 30 service tests passed (mocked provider and database).');
})().catch(error => {console.error(error);process.exitCode=1;});
