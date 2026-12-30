'use client';

import { useState, useRef, useEffect } from 'react';
import api from '../api/api';

const LOCAL_REASONS = {
    local_selected: 'Local guidance selected',
    not_configured: 'Local guidance — online AI is not configured',
    privacy_check: 'Local guidance — text may contain private information',
    rate_limit: 'Local guidance — online request limit reached',
    configuration_error: 'Local guidance — online AI configuration error',
    invalid_response: 'Local guidance — online response could not be used',
    security_guidance: 'Local guidance — approved security advice used',
    unavailable: 'Local guidance — online models temporarily unavailable'
};

function scrollTo(element) {
    element?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
}

export default function SupportAssistant({ onDraft, onManual, disabled }) {
    const [issue, setIssue] = useState('');
    const [answers, setAnswers] = useState([]);
    const [answer, setAnswer] = useState('');
    const [reply, setReply] = useState(null);
    const [consent, setConsent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [solved, setSolved] = useState(false);
    const resultRef = useRef(null);
    const requestRef = useRef(null);
    useEffect(() => () => requestRef.current?.abort(), []);
    useEffect(() => { if (reply || error || solved) scrollTo(resultRef.current); }, [reply, error, solved]);

    async function getReply(nextAnswers) {
        if (busy || disabled) return;
        if (!issue.trim()) { setError('Describe the issue first.'); return; }
        setBusy(true);
        setError('');
        const controller = new AbortController();
        requestRef.current = controller;
        try {
            const response = await api.post('/tickets/assistant', { issue: issue.trim(), answers: nextAnswers, consent }, { timeout: 35000, signal: controller.signal });
            if (controller.signal.aborted) return;
            setAnswers(nextAnswers);
            setReply(response.data.data);
            setAnswer('');
        } catch (err) {
            if (!controller.signal.aborted) setError(err.response?.data?.message || 'Assistant unavailable. You can still submit manually.');
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    function restart() {
        requestRef.current?.abort();
        setBusy(false);
        setIssue('');
        setAnswers([]);
        setAnswer('');
        setReply(null);
        setConsent(false);
        setError('');
        setSolved(false);
    }

    return (
        <section className="content-card mb-4" aria-label="Support assistant">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h3 className="fw-bold mb-0"><i className="bi bi-chat-dots me-2"></i>Support assistant</h3>
                <button type="button" className="btn btn-outline-secondary" disabled={disabled || busy} onClick={onManual}>Skip to ticket form</button>
            </div>
            <p className="text-secondary">Describe your issue for guided troubleshooting. You can submit a ticket at any time.</p>
            {solved ? (
                <div ref={resultRef} role="status" className="alert alert-success">
                    Glad the issue is resolved. No ticket was submitted.
                    <div className="mt-3"><button className="btn btn-outline-success" type="button" onClick={restart}>Start another issue</button></div>
                </div>
            ) : (
                <>
                    <label className="form-label fw-semibold" htmlFor="assistant-issue">What is happening?</label>
                    <textarea id="assistant-issue" className="form-control mb-3" rows={3} maxLength={2000} value={issue} disabled={disabled || busy || !!reply} onChange={e => setIssue(e.target.value)} placeholder="For example, my printer shows Offline." />
                    <div className="form-check mb-3">
                        <input className="form-check-input" id="assistant-online" type="checkbox" checked={consent} disabled={disabled || busy || !!reply} onChange={e => setConsent(e.target.checked)} />
                        <label className="form-check-label" htmlFor="assistant-online">Use online Gemini guidance for this conversation (optional)</label>
                        <small className="d-block text-secondary">Sends your issue and follow-up answers to Google if configured. Use only fictional or non-confidential test information, never real employee details, passwords, or sensitive company information. Free-tier content may be used to improve Google products. Local guidance is always available.</small>
                    </div>
                    {!reply && <button type="button" className="btn btn-primary" disabled={disabled || busy || !issue.trim()} onClick={() => getReply([])}>{busy ? 'Checking...' : 'Get help'}</button>}
                    <div ref={resultRef} style={{scrollMarginTop: '90px'}} aria-live="polite">
                        {error && <div className="alert alert-danger mt-3" role="alert">{error}</div>}
                        {reply && (
                            <div className="border rounded p-3 mt-3">
                                <div className="small text-secondary mb-2">{reply.source === 'Gemini' ? 'Gemini • ' + reply.model : LOCAL_REASONS[reply.online_status] || 'Local guidance'}</div>
                                {answers.map(item => <div key={item.question_id} className="mb-2"><strong>{item.question}</strong><p className="mb-1 text-secondary">{item.answer}</p></div>)}
                                <h5 className="fw-semibold">{reply.article.title}</h5>
                                {reply.assessment && <p>{reply.assessment}</p>}
                                {reply.source === 'Gemini' && <small className="d-block text-secondary mb-2">AI suggestions may be inaccurate. Use only safe checks; contact the Service Desk if unsure.</small>}
                                <ol className="mb-3">{reply.article.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
                                {reply.question && answers.length < 2 && (
                                    <div className="bg-light rounded p-3 mb-3">
                                        <label className="form-label fw-semibold" htmlFor="assistant-answer">{reply.question.text}</label>
                                        <textarea id="assistant-answer" className="form-control" maxLength={500} rows={2} value={answer} disabled={busy || disabled} onChange={e => setAnswer(e.target.value)} />
                                        <button type="button" className="btn btn-outline-primary mt-2" disabled={busy || disabled || !answer.trim()} onClick={() => getReply([...answers, {question_id: reply.question.id, question: reply.question.text, answer: answer.trim()}])}>{busy ? 'Checking...' : 'Continue'}</button>
                                        <small className="d-block text-secondary mt-2">Follow-up {answers.length + 1} of 2</small>
                                    </div>
                                )}
                                <div className="d-flex flex-wrap gap-2">
                                    {consent && reply.source === 'Local' && ['unavailable','invalid_response'].includes(reply.online_status) &&
                                        <button type="button" className="btn btn-outline-primary" disabled={busy || disabled || !!answer.trim()} onClick={() => getReply(answers)}>Retry online guidance</button>}
                                    <button type="button" className="btn btn-primary" disabled={busy || disabled} onClick={() => onDraft(reply.draft)}>Still need help — use draft in ticket</button>
                                    <button type="button" className="btn btn-outline-success" disabled={busy || disabled} onClick={() => setSolved(true)}>Issue resolved</button>
                                    <button type="button" className="btn btn-outline-secondary" disabled={busy || disabled} onClick={restart}>Start over</button>
                                </div>
                                <small className="d-block text-secondary mt-2">Using the draft replaces the subject and description only, not attachments or category. Review and submit it yourself.</small>
                            </div>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
