'use client';

import {
    useEffect,
    useState,
    useRef
} from 'react';

import api from '../api/api';
import AttachmentPicker from './AttachmentPicker';
import AttachmentActions from './AttachmentActions';
import AiTriageRecommendation from './AiTriageRecommendation';

import {
    useAuth
} from '../context/AuthContext';

const STATUS_LABELS = {
    'In Progress': 'Start / resume investigation',
    'Pending': 'Put ticket on hold',
    'Resolved': 'Mark as resolved',
    'Closed': 'Confirm resolution and close',
    'Reopened': 'Reopen ticket',
    'Cancelled': 'Cancel ticket'
};

export default function TicketWorkspace(props) {
    const { user } = useAuth();
    return <TicketWorkspaceContent key={String(props.ticket.ticket_id) + ':' + (user?.active_role || user?.role_name)} {...props} />;
}

function TicketWorkspaceContent({
    ticket,
    onStatusChanged
}) {

    const { user } = useAuth();

    const role =
        user?.active_role || user?.role_name;

    const isRequester =
        role === 'Requester';

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [refresh, setRefresh] = useState(0);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [nextStatus, setNextStatus] = useState('');

    const [resolutionSummary, setResolutionSummary] =
        useState('');

    const [comment, setComment] = useState('');
    const [files, setFiles] = useState([]);
    const [attachments, setAttachments] = useState([]);

    const [isInternal, setIsInternal] =
        useState(false);

    const [scrollRequest, setScrollRequest] =
        useState(null);

    const feedbackRef = useRef(null);
    const conversationEndRef = useRef(null);
    const resolutionRef = useRef(null);


    useEffect(() => {
        setComment('');
        setFiles([]);
        setIsInternal(false);
        setAttachments([]);
        setSuccess('');
    }, [ticket.ticket_id, role]);

    // Load the latest authorised ticket workspace.

    useEffect(() => {

        const controller = new AbortController();

        setLoading(true);
        setError('');

        Promise.all([
            api.get(`/tickets/${ticket.ticket_id}/history`, { signal: controller.signal }),
            api.get(`/tickets/${ticket.ticket_id}/attachments`, { signal: controller.signal })
        ]).then(([response, attachmentResponse]) => {
            if (controller.signal.aborted) return;
            setData(response.data);
            setAttachments(attachmentResponse.data.data || []);
        })

            .catch(err => {

                if (controller.signal.aborted) return;

                setData(null);

                setError(
                    err.response?.data?.message ||
                    'Unable to retrieve ticket workspace.'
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
        ticket.assignment_version,
        refresh
    ]);


    // Automatically scroll to newly revealed content.

    useEffect(() => {

        if (!scrollRequest || loading) return;

        const frame = requestAnimationFrame(() => {

            let target;

            if (scrollRequest.target === 'conversation') {

                target = conversationEndRef.current;

            } else if (
                scrollRequest.target === 'resolution'
            ) {

                target = resolutionRef.current;

            } else {

                target = feedbackRef.current;

            }

            target?.scrollIntoView({
                behavior: window.matchMedia(
                    '(prefers-reduced-motion: reduce)'
                ).matches
                    ? 'auto'
                    : 'smooth',

                block: 'nearest'
            });

        });

        return () => cancelAnimationFrame(frame);

    }, [scrollRequest, loading]);


    function formatDate(value) {

        if (!value) return '—';

        return new Date(value).toLocaleString(
            'en-GB',
            {
                timeZone: 'Africa/Harare'
            }
        );

    }


    // Refresh workspace after a successful operation.

    function reloadWorkspace(target = 'feedback') {

        setLoading(true);

        setRefresh(value => value + 1);

        setScrollRequest({ target });

    }


    // Send a public message or private internal note.

    async function sendComment(event) {

        event.preventDefault();

        if ((!comment.trim() && !files.length) || saving) return;

        setSaving(true);
        setError('');
        setSuccess('');

        try {

            let response;
            if (files.length) {
                const payload = new FormData();
                payload.append('comment_text', comment.trim());
                payload.append('is_internal', String(isRequester ? false : isInternal));
                files.forEach(file => payload.append('files', file));
                response = await api.post(`/tickets/${ticket.ticket_id}/messages`, payload, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                    timeout: 60000
                });
            } else {
                response = await api.post(`/tickets/${ticket.ticket_id}/comments`, {
                    comment_text: comment.trim(),
                    is_internal: isRequester ? false : isInternal
                });
            }

            setSuccess(response.data.message);

            setComment('');
            setFiles([]);
            setIsInternal(false);
            if (files.length) window.dispatchEvent(new CustomEvent('ticket-attachments-changed', {
                detail: String(ticket.ticket_id)
            }));

            reloadWorkspace('conversation');

        } catch (err) {

            setError(
                err.response?.data?.message ||
                'Unable to send message.'
            );

            setScrollRequest({
                target: 'feedback'
            });

        } finally {

            setSaving(false);

        }
    }


    // Change status or submit public resolution feedback.

    async function updateStatus(event) {

        event.preventDefault();

        if (
            !data ||
            !nextStatus ||
            saving
        ) {
            return;
        }

        setError('');
        setSuccess('');

        if (
            nextStatus === 'Resolved' &&
            !resolutionSummary.trim()
        ) {

            setError(
                'Please explain how the issue was resolved.'
            );

            setScrollRequest({
                target: 'feedback'
            });

            return;

        }

        setSaving(true);

        try {

            const response = await api.patch(
                `/tickets/${ticket.ticket_id}/status`,
                {
                    status: nextStatus,

                    resolution_summary:
                        nextStatus === 'Resolved'
                            ? resolutionSummary.trim()
                            : '',

                    ticket_version: data.version
                }
            );

            setSuccess(response.data.message);

            setNextStatus('');
            setResolutionSummary('');

            reloadWorkspace('feedback');

            onStatusChanged?.();

        } catch (err) {

            setError(
                err.response?.data?.message ||
                'Unable to update ticket status.'
            );

            setScrollRequest({
                target: 'feedback'
            });

        } finally {

            setSaving(false);

        }
    }


    function handleStatusSelection(event) {

        const value = event.target.value;

        setNextStatus(value);

        if (value === 'Resolved') {

            setScrollRequest({
                target: 'resolution'
            });

        }

    }


    const currentStatus =
        data?.ticket?.status || ticket.status;

    const canComment =
        ![
            'Closed',
            'Cancelled'
        ].includes(currentStatus);


    return (

        <div className="border-top pt-4 mt-4">

            {role === 'Service Administrator' && <AiTriageRecommendation ticketId={ticket.ticket_id} />}

            <div className="d-flex flex-wrap
                justify-content-between align-items-center
                gap-2 mb-3">

                <h4 className="fw-bold mb-0">
                    Ticket workspace
                </h4>

                <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={loading || saving}
                    onClick={() => reloadWorkspace()}
                >

                    <i className="bi bi-arrow-clockwise me-1"></i>

                    Refresh

                </button>

            </div>

            <div
                ref={feedbackRef}
                style={{
                    scrollMarginTop: '90px'
                }}
            >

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

            {loading ? (

                <div className="text-center py-4">

                    <div className="spinner-border text-primary">
                    </div>

                    <p className="text-secondary mt-2">
                        Loading ticket workspace...
                    </p>

                </div>

            ) : data && (

                <>

                    {/* Current status */}

                    <div className="bg-light rounded p-3 mb-4">

                        <div className="small text-secondary">

                            Current status

                        </div>

                        <span className="badge
                            bg-primary-subtle text-primary mt-2">

                            {currentStatus}

                        </span>

                    </div>


                    {/* Private assignment instructions */}

                    {!isRequester &&
                        data.assignmentNotes && (

                            <div className="alert alert-warning">

                                <h6 className="fw-bold">

                                    <i className="bi bi-lock me-2"></i>

                                    Internal assignment instructions

                                </h6>

                                <div style={{
                                    whiteSpace: 'pre-wrap',
                                    overflowWrap: 'anywhere'
                                }}>

                                    {data.assignmentNotes}

                                </div>

                            </div>

                    )}


                    {/* Public resolution feedback */}

                    {data.ticket.resolution_summary && (

                        <div className="alert alert-success mb-4">

                            <h6 className="fw-bold">

                                <i className="bi bi-check-circle me-2"></i>

                                Resolution summary

                            </h6>

                            <div style={{
                                whiteSpace: 'pre-wrap',
                                overflowWrap: 'anywhere'
                            }}>

                                {data.ticket.resolution_summary}

                            </div>

                        </div>

                    )}


                    {/* Status update controls */}

                    {data.allowedStatuses?.length > 0 && (

                        <div className="border rounded p-3 mb-4">

                            <h5 className="fw-semibold mb-3">

                                {isRequester
                                    ? 'Resolution actions'
                                    : 'Update ticket status'}

                            </h5>

                            <form onSubmit={updateStatus}>

                                <fieldset disabled={saving}>

                                    <label
                                        htmlFor="next-ticket-status"
                                        className="form-label"
                                    >
                                        Select action
                                    </label>

                                    <select
                                        id="next-ticket-status"
                                        className="form-select mb-3"
                                        value={nextStatus}
                                        onChange={handleStatusSelection}
                                        required
                                    >

                                        <option value="">
                                            Choose an action
                                        </option>

                                        {data.allowedStatuses.map(status => (

                                            <option
                                                key={status}
                                                value={status}
                                            >

                                                {STATUS_LABELS[status] ||
                                                    status}

                                            </option>

                                        ))}

                                    </select>


                                    {nextStatus === 'Resolved' && (

                                        <div
                                            ref={resolutionRef}
                                            className="mb-3"
                                            style={{
                                                scrollMarginTop: '90px'
                                            }}
                                        >

                                            <label
                                                htmlFor="public-resolution"
                                                className="form-label fw-semibold"
                                            >
                                                Resolution summary
                                            </label>

                                            <textarea
                                                id="public-resolution"
                                                className="form-control"
                                                rows={5}
                                                maxLength={5000}
                                                value={resolutionSummary}
                                                onChange={event =>
                                                    setResolutionSummary(
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="Explain what caused the issue, how it was fixed and what the requester should do next."
                                                required
                                            />

                                            <small className="text-secondary">

                                                This summary will be visible
                                                to the requester and included
                                                in their resolution notification.
                                                Do not include confidential
                                                credentials or internal notes.

                                            </small>

                                        </div>

                                    )}

                                    <button
                                        type="submit"
                                        className={
                                            nextStatus === 'Resolved'
                                                ? 'btn btn-success'
                                                : nextStatus === 'Cancelled'
                                                    ? 'btn btn-danger'
                                                    : 'btn btn-primary'
                                        }
                                        disabled={
                                            saving || !nextStatus
                                        }
                                    >

                                        {saving
                                            ? 'Saving...'
                                            : STATUS_LABELS[nextStatus] ||
                                                'Update status'}

                                    </button>

                                </fieldset>

                            </form>

                        </div>

                    )}


                    {/* Ticket conversations */}

                    <div className="border rounded p-3 mb-4">

                        <h5 className="fw-bold mb-3">

                            <i className="bi bi-chat-dots me-2"></i>

                            Ticket conversation

                        </h5>

                        {!data.comments?.length && (

                            <p className="text-secondary">

                                No messages yet. Start a
                                conversation about this ticket.

                            </p>

                        )}

                        <div
                            className="d-flex flex-column gap-3 mb-4"
                            style={{
                                maxHeight: '450px',
                                overflowY: 'auto'
                            }}
                        >

                            {(data.comments || []).map(message => (

                                <div
                                    key={message.comment_id}
                                    className={
                                        `rounded p-3 ${
                                            message.is_internal
                                                ? 'bg-warning-subtle border border-warning-subtle'
                                                : message.is_mine
                                                    ? 'bg-primary-subtle'
                                                    : 'bg-light'
                                        }`
                                    }
                                >

                                    <div className="d-flex
                                        flex-wrap justify-content-between
                                        gap-2 mb-2">

                                        <strong>
                                            {message.author}
                                        </strong>

                                        <small className="text-secondary">

                                            {formatDate(message.created_at)}

                                        </small>

                                    </div>

                                    {message.is_internal && (

                                        <span className="badge
                                            bg-warning text-dark mb-2">

                                            <i className="bi bi-lock me-1"></i>

                                            Internal note

                                        </span>

                                    )}

                                    <div style={{
                                        whiteSpace: 'pre-wrap',
                                        overflowWrap: 'anywhere'
                                    }}>

                                        {message.comment_text}

                                    </div>

                                    {attachments.filter(file => file.comment_id != null &&
                                        String(file.comment_id) === String(message.comment_id)).map(file => (
                                        <AttachmentActions key={file.attachment_id}
                                            ticketId={ticket.ticket_id} attachment={file} />
                                    ))}

                                </div>

                            ))}

                            <div ref={conversationEndRef}>
                                {success && scrollRequest?.target === 'conversation' && (
                                    <div className="small text-success" role="status">{success}</div>
                                )}
                            </div>

                        </div>

                        {canComment ? (

                            <form onSubmit={sendComment}>

                                <fieldset disabled={saving}>

                                    <label
                                        htmlFor="ticket-message"
                                        className="form-label"
                                    >
                                        {isInternal
                                            ? 'Internal note'
                                            : 'Write a reply'}
                                    </label>

                                    <textarea
                                        id="ticket-message"
                                        className="form-control"
                                        rows={4}
                                        maxLength={10000}
                                        value={comment}
                                        onChange={event =>
                                            setComment(event.target.value)
                                        }
                                        placeholder={
                                            isInternal
                                                ? 'Enter confidential technical notes...'
                                                : 'Write a message about the ticket...'
                                        }
                                    />

                                    <AttachmentPicker files={files} setFiles={setFiles} disabled={saving} />

                                    {!isRequester && (

                                        <div className="form-check mt-3">

                                            <input
                                                id="internal-comment"
                                                type="checkbox"
                                                className="form-check-input"
                                                checked={isInternal}
                                                onChange={event =>
                                                    setIsInternal(
                                                        event.target.checked
                                                    )
                                                }
                                            />

                                            <label
                                                htmlFor="internal-comment"
                                                className="form-check-label"
                                            >

                                                Internal note —
                                                hidden from requester

                                            </label>

                                        </div>

                                    )}

                                    <button
                                        type="submit"
                                        className={
                                            isInternal
                                                ? 'btn btn-warning mt-3'
                                                : 'btn btn-primary mt-3'
                                        }
                                        disabled={
                                            saving || (!comment.trim() && !files.length)
                                        }
                                    >

                                        <i className="bi bi-send me-2"></i>

                                        {saving
                                            ? 'Saving...'
                                            : isInternal
                                                ? 'Send internal note'
                                                : 'Send message'}

                                    </button>

                                </fieldset>

                            </form>

                        ) : (

                            <p className="text-secondary mb-0">

                                This ticket is closed
                                for new messages.

                            </p>

                        )}

                    </div>


                    {/* Ticket status history */}

                    <div className="border rounded p-3">

                        <h5 className="fw-bold mb-4">

                            <i className="bi bi-clock-history me-2"></i>

                            Status history

                        </h5>

                        {(data.history || []).map((item, index) => (

                            <div
                                key={
                                    `${item.changed_at}-${index}`
                                }
                                className="d-flex gap-3 pb-3 mb-3 border-bottom"
                            >

                                <i className="bi bi-check-circle
                                    text-primary fs-5">
                                </i>

                                <div>

                                    <div className="fw-semibold">

                                        {item.previous_status
                                            ? `${item.previous_status} → `
                                            : ''}

                                        {item.new_status}

                                    </div>

                                    <small className="text-secondary">

                                        {formatDate(item.changed_at)}

                                    </small>

                                    {!isRequester &&
                                        item.changed_by_name && (

                                            <div className="small">

                                                Updated by:
                                                {' '}
                                                {item.changed_by_name}

                                            </div>

                                    )}

                                </div>

                            </div>

                        ))}

                    </div>

                </>

            )}

        </div>

    );
}