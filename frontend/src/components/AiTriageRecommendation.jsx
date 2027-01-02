'use client';

import { useEffect, useState } from 'react';
import api from '../api/api';

export default function AiTriageRecommendation({ ticketId }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        setData(null);
        setError('');
        api.get(`/tickets/${ticketId}/ai-recommendation`, { signal: controller.signal })
            .then(response => { if (!controller.signal.aborted) setData(response.data.data); })
            .catch(() => { if (!controller.signal.aborted) setError('Recommendation unavailable. You can classify this ticket manually.'); });
        return () => controller.abort();
    }, [ticketId]);
    return (
        <section className="border rounded p-3 mb-4" aria-label="Private classification suggestion">
            <h5 className="fw-bold"><i className="bi bi-lightbulb me-2"></i>Classification suggestion</h5>
            <p className="small text-secondary">Private to Service Administrators. Review and make the final classification and assignment yourself.</p>
            {error ? <p className="text-danger mb-0" role="alert">{error}</p> : !data ? <p className="text-secondary mb-0">Loading suggestion...</p> : (
                <>
                    <div className="row g-3 mb-3">
                        <div className="col-md-4"><span className="small text-secondary d-block">Suggested type</span><strong>{data.suggested_type}</strong></div>
                        <div className="col-md-4"><span className="small text-secondary d-block">Suggested priority</span><strong>{data.suggested_priority}</strong></div>
                        <div className="col-md-4"><span className="small text-secondary d-block">Suggested department</span><strong>{data.department_name || 'Uncertain — review manually'}</strong></div>
                    </div>
                    <p className="mb-1">{typeof data.reason === 'string' ? data.reason.replace(/Gemini(?:\s*\([^)]*\))?/gi, 'AI') : data.reason}</p>
                    <small className="text-secondary">Source: {/gemini/i.test(data.source || '') ? 'AI' : data.source}</small>
                </>
            )}
        </section>
    );
}
