'use client';

import {
    useEffect,
    useRef,
    useState
} from 'react';

import api from '../api/api';
import AttachmentActions from './AttachmentActions';

import {
    useAuth
} from '../context/AuthContext';

export default function TicketExtras(props) {
    const { user } = useAuth();
    return <TicketExtrasContent key={String(props.ticket.ticket_id) + ':' + (user?.active_role || user?.role_name)} {...props} />;
}

function TicketExtrasContent({
    ticket,
    showEscalation = true,
    onChanged
}) {

    const { user } = useAuth();

    const role =
        user?.active_role || user?.role_name;

    const isRequester =
        role === 'Requester';

    const isServiceAdmin =
        role === 'Service Administrator';

    const canViewEscalations =
        showEscalation &&
        (isRequester || isServiceAdmin);

    const [attachments, setAttachments] =
        useState([]);

    const [escalations, setEscalations] =
        useState([]);

    const [reason, setReason] = useState('');

    const [reviewNote, setReviewNote] =
        useState('');

    const [decision, setDecision] =
        useState('Reviewed');

    const [loading, setLoading] =
        useState(true);

    const [busy, setBusy] = useState(false);

    const [refresh, setRefresh] = useState(0);

    const [success, setSuccess] = useState('');

    const [error, setError] = useState('');

    const feedbackRef = useRef(null);

    const escalationFormRef = useRef(null);

    const [showEscalationForm, setShowEscalationForm] =
        useState(false);


    useEffect(() => {

        const controller =
            new AbortController();

        setLoading(true);

        const requests = [

            api.get(
                `/tickets/${ticket.ticket_id}/attachments`,
                {
                    signal: controller.signal
                }
            )

        ];

        if (canViewEscalations) {

            requests.push(

                api.get(
                    `/tickets/${ticket.ticket_id}/escalations`,
                    {
                        signal: controller.signal
                    }
                )

            );

        }

        Promise.all(requests)

            .then(([attachmentResponse, escalationResponse]) => {

                setAttachments(
                    attachmentResponse.data.data || []
                );

                setEscalations(
                    escalationResponse?.data?.data || []
                );

            })

            .catch(err => {

                if (controller.signal.aborted) return;

                setError(
                    err.response?.data?.message ||
                    'Unable to load ticket attachments.'
                );

            })

            .finally(() => {

                if (!controller.signal.aborted) {
                    setLoading(false);
                }

            });

        return () => controller.abort();

    }, [
        ticket.ticket_id,
        canViewEscalations,
        refresh
    ]);


    useEffect(() => {
        function refreshAttachments(event) {
            if (event.detail === String(ticket.ticket_id)) setRefresh(value => value + 1);
        }
        window.addEventListener('ticket-attachments-changed', refreshAttachments);
        return () => window.removeEventListener('ticket-attachments-changed', refreshAttachments);
    }, [ticket.ticket_id]);

    function scrollTo(target) {

        requestAnimationFrame(() => {

            target.current?.scrollIntoView({
                behavior: window.matchMedia(
                    '(prefers-reduced-motion: reduce)'
                ).matches
                    ? 'auto'
                    : 'smooth',

                block: 'nearest'
            });

        });

    }


    useEffect(() => {

        if (showEscalationForm) {
            scrollTo(escalationFormRef);
        }

    }, [showEscalationForm]);


    function showFeedback(message) {

        setSuccess(message);

        setError('');

        scrollTo(feedbackRef);

    }


    function showError(message) {

        setError(message);

        setSuccess('');

        scrollTo(feedbackRef);

    }


    function formatDate(value) {

        return value
            ? new Date(value).toLocaleString(
                'en-GB',
                {
                    timeZone: 'Africa/Harare'
                }
            )
            : '—';

    }


    // Submit an escalation request.

    async function handleEscalation(event) {

        event.preventDefault();

        if (
            busy ||
            reason.trim().length < 5
        ) {
            return;
        }

        setBusy(true);

        setError('');
        setSuccess('');

        try {

            const response = await api.post(
                `/tickets/${ticket.ticket_id}/escalations`,
                {
                    reason: reason.trim()
                }
            );

            setReason('');

            setShowEscalationForm(false);

            showFeedback(response.data.message);

            setRefresh(value => value + 1);

            onChanged?.();

        } catch (err) {

            showError(
                err.response?.data?.message ||
                'Unable to submit escalation.'
            );

        } finally {

            setBusy(false);

        }
    }


    // Review an escalation.

    async function handleReview(event, escalationId) {

        event.preventDefault();

        if (
            busy ||
            reviewNote.trim().length < 5
        ) {
            return;
        }

        setBusy(true);

        setError('');
        setSuccess('');

        try {

            const response = await api.patch(
                `/tickets/${ticket.ticket_id}/escalations/${escalationId}`,
                {
                    status: decision,
                    review_note: reviewNote.trim()
                }
            );

            setReviewNote('');

            setDecision('Reviewed');

            showFeedback(response.data.message);

            setRefresh(value => value + 1);

            onChanged?.();

        } catch (err) {

            showError(
                err.response?.data?.message ||
                'Unable to review escalation.'
            );

        } finally {

            setBusy(false);

        }
    }


    const hasPendingEscalation =
        escalations.some(item =>
            item.status === 'Pending'
        );

    const canRequestEscalation =
        isRequester &&
        !hasPendingEscalation &&
        !['Resolved', 'Closed', 'Cancelled']
            .includes(ticket.status);


    return (

        <div className="border-top pt-4 mt-4">

            <div ref={feedbackRef}>

                {success && (

                    <div
                        className="alert alert-success"
                        role="status"
                    >

                        <i className="bi bi-check-circle me-2"></i>

                        {success}

                    </div>

                )}

                {error && (

                    <div
                        className="alert alert-danger"
                        role="alert"
                    >
                        {error}
                    </div>

                )}

            </div>

            <div className="border rounded p-3 mb-4 text-start">

                <h5 className="fw-bold mb-3">

                    <i className="bi bi-paperclip me-2"></i>

                    Attachments

                </h5>

                <p className="text-secondary small">
                    Send new files using the ticket conversation below.
                    Initial ticket attachments and sent message files appear here.
                </p>

                {loading ? (

                    <p className="text-secondary">
                        Loading attachments...
                    </p>

                ) : attachments.length === 0 ? (

                    <p className="text-secondary mb-0">
                        No attachments available.
                    </p>

                ) : (

                    <div className="d-flex flex-column gap-2">

                        {attachments.map(attachment => (
                            <AttachmentActions key={attachment.attachment_id}
                                ticketId={ticket.ticket_id} attachment={attachment} />
                        ))}

                    </div>

                )}

            </div>


            {canViewEscalations && (

                <div className="border rounded p-3 mb-4 text-start">

                    <div className="d-flex flex-wrap
                        justify-content-between
                        align-items-center gap-2 mb-3">

                        <h5 className="fw-bold mb-0">

                            <i className="bi bi-flag me-2"></i>

                            Escalation requests

                        </h5>

                        {canRequestEscalation && (

                            <button
                                type="button"
                                className="btn btn-outline-danger"
                                disabled={busy || loading}
                                onClick={() => {

                                    setShowEscalationForm(true);

                                    if (showEscalationForm) {
                                        scrollTo(escalationFormRef);
                                    }

                                }}
                            >

                                <i className="bi bi-flag me-2"></i>

                                Request escalation

                            </button>

                        )}

                    </div>

                    {canRequestEscalation &&
                        showEscalationForm && (

                            <form
                                ref={escalationFormRef}
                                onSubmit={handleEscalation}
                                className="bg-light rounded p-3 mb-3"
                            >

                                <label
                                    htmlFor="escalation-reason"
                                    className="form-label fw-semibold"
                                >

                                    Why has this issue become more urgent?

                                </label>

                                <textarea
                                    id="escalation-reason"
                                    className="form-control"
                                    rows={4}
                                    minLength={5}
                                    maxLength={2000}
                                    value={reason}
                                    onChange={event =>
                                        setReason(event.target.value)
                                    }
                                    placeholder="Explain the increased business impact or affected employees..."
                                    required
                                />

                                <div className="d-flex gap-2 mt-3">

                                    <button
                                        type="submit"
                                        className="btn btn-danger"
                                        disabled={
                                            busy ||
                                            reason.trim().length < 5
                                        }
                                    >
                                        Submit escalation
                                    </button>

                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        disabled={busy}
                                        onClick={() =>
                                            setShowEscalationForm(false)
                                        }
                                    >
                                        Cancel
                                    </button>

                                </div>

                            </form>

                        )}

                    {!loading &&
                        escalations.length === 0 && (

                            <p className="text-secondary mb-0">

                                No escalation requests.

                            </p>

                        )}

                    {escalations.map(item => (

                        <div
                            className="border rounded p-3 mb-3"
                            key={item.escalation_id}
                        >

                            <div className="d-flex flex-wrap
                                justify-content-between
                                gap-2 mb-3">

                                <span className={
                                    item.status === 'Pending'
                                        ? 'badge bg-danger'
                                        : item.status === 'Reviewed'
                                            ? 'badge bg-success'
                                            : 'badge bg-secondary'
                                }>

                                    {item.status}

                                </span>

                                <small className="text-secondary">

                                    {formatDate(item.created_at)}

                                </small>

                            </div>

                            <div style={{
                                whiteSpace: 'pre-wrap',
                                overflowWrap: 'anywhere'
                            }}>

                                {item.reason}

                            </div>

                            {item.review_note && (

                                <div className="bg-light rounded p-3 mt-3">

                                    <h6>Service Desk feedback</h6>

                                    {item.review_note}

                                </div>

                            )}

                            {isServiceAdmin &&
                                item.status === 'Pending' && (

                                    <form
                                        className="border-top pt-3 mt-3"
                                        onSubmit={event =>
                                            handleReview(
                                                event,
                                                item.escalation_id
                                            )
                                        }
                                    >

                                        <label className="form-label">

                                            Review decision

                                        </label>

                                        <select
                                            className="form-select mb-3"
                                            value={decision}
                                            onChange={event =>
                                                setDecision(
                                                    event.target.value
                                                )
                                            }
                                        >

                                            <option value="Reviewed">
                                                Reviewed
                                            </option>

                                            <option value="Dismissed">
                                                Dismiss escalation
                                            </option>

                                        </select>

                                        <label className="form-label">

                                            Feedback to requester

                                        </label>

                                        <textarea
                                            className="form-control"
                                            rows={3}
                                            value={reviewNote}
                                            minLength={5}
                                            maxLength={1000}
                                            onChange={event =>
                                                setReviewNote(
                                                    event.target.value
                                                )
                                            }
                                            required
                                        />

                                        <small className="text-secondary">

                                            Review does not automatically
                                            change ticket priority.
                                            Use the classification form
                                            when priority needs updating.

                                        </small>

                                        <div className="mt-3">

                                            <button
                                                type="submit"
                                                className="btn btn-primary"
                                                disabled={
                                                    busy ||
                                                    reviewNote.trim().length < 5
                                                }
                                            >
                                                Save escalation review
                                            </button>

                                        </div>

                                    </form>

                                )}

                        </div>

                    ))}

                </div>

            )}

        </div>

    );
}