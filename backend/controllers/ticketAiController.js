const { pool } = require('../config/db');
const { questions } = require('../services/supportKnowledge');
const { assistantReply, prepareRecommendation } = require('../services/ticketAiService');

async function getAssistantReply(req, res) {
    const { issue, answers = [], consent = false } = req.body || {};
    if (typeof issue !== 'string' || issue.trim().length < 5 || issue.length > 2000 ||
        !Array.isArray(answers) || answers.length > 2 ||
        answers.some(a => !a || !questions.some(q => q.id === a.question_id) ||
            typeof a.answer !== 'string' || a.answer.trim().length < 5 || a.answer.length > 500 ||
            (a.question !== undefined && (typeof a.question !== 'string' || !a.question.trim() || a.question.length > 250))) ||
        new Set(answers.map(a => a.question_id)).size !== answers.length) {
        return res.status(400).json({ success: false, message: 'Enter a description of up to 2000 characters and at most two valid answers.' });
    }
    try {
        const data = await assistantReply(req.user.user_id, issue.trim(), answers.map(a => ({question_id: a.question_id, question: a.question?.trim() || questions.find(q=>q.id===a.question_id).text, answer: a.answer.trim()})), consent === true);
        return res.json({ success: true, data });
    } catch {
        return res.status(500).json({ success: false, message: 'Assistant unavailable. You can still submit a ticket manually.' });
    }
}

async function getAiRecommendation(req, res) {
    if (!/^[1-9]\d*$/.test(String(req.params.id))) return res.status(400).json({ success: false, message: 'Invalid ticket ID' });
    try {
        const result = await pool.query(`
            SELECT t.ticket_id, t.title, t.description, t.category_id,
                   a.suggested_type, a.suggested_priority, a.suggested_department_id,
                   a.reason, a.source, a.created_at, d.department_name
            FROM public.tickets t
            LEFT JOIN public.ticket_ai_recommendations a ON a.ticket_id = t.ticket_id
            LEFT JOIN public.departments d ON d.department_id = a.suggested_department_id AND d.is_active = TRUE
            WHERE t.ticket_id = $1
        `, [req.params.id]);
        const row = result.rows[0];
        if (!row) return res.status(404).json({ success: false, message: 'Ticket not found' });
        let data = { suggested_type: row.suggested_type, suggested_priority: row.suggested_priority,
            department_name: row.department_name, reason: row.reason, source: row.source, created_at: row.created_at };
        if (!row.source) {
            const rec = await prepareRecommendation(pool, req.user.user_id, row.title, row.description, row.category_id, false);
            const dept = rec.suggested_department_id ? await pool.query('SELECT department_name FROM public.departments WHERE department_id=$1 AND is_active=TRUE', [rec.suggested_department_id]) : { rows: [] };
            data = { suggested_type: rec.suggested_type, suggested_priority: rec.suggested_priority,
                department_name: dept.rows[0]?.department_name || null, reason: rec.reason, source: 'Local (older ticket)', created_at: null };
        }
        return res.json({ success: true, data });
    } catch {
        return res.status(500).json({ success: false, message: 'Recommendation unavailable.' });
    }
}
module.exports = { getAssistantReply, getAiRecommendation };
