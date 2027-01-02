const { pool } = require('../config/db');

const multer = require('multer');

const { randomUUID } = require('crypto');

const {
    validateFile, validateBatch, saveAttachments
} = require('../services/ticketAttachmentService');

const {
    getTicketAccess
} = require('../utils/ticketAccess');

const {
    runMutation
} = require('./ticketLifecycleController');

const {
    queueTicketNotification
} = require('../services/notificationService');

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const MAX_ATTACHMENTS = 10;

const TERMINAL_STATUSES = [
    'Resolved',
    'Closed',
    'Cancelled'
];

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
        fields: 2,
        parts: 4
    }
}).single('file');


function getRole(user) {
    return user.active_role || user.role_name;
}

function validId(value) {

    const text = String(value);

    return /^[1-9]\d*$/.test(text) &&
        BigInt(text) <= 9223372036854775807n;

}

function httpError(status, message) {

    const error = new Error(message);

    error.status = status;

    return error;
}

function sendError(res, error) {

    console.error(
        'Ticket extras error:',
        error.message
    );

    return res.status(
        error.status || 500
    ).json({
        success: false,
        message: error.status
            ? error.message
            : 'Unable to complete ticket operation'
    });

}


// Process one attachment per request.

function uploadMiddleware(req, res, next) {

    upload(req, res, error => {

        if (!error) {
            return next();
        }

        return res.status(400).json({
            success: false,
            message:
                error.code === 'LIMIT_FILE_SIZE'
                    ? 'The attachment must not exceed 5 MB.'
                    : 'Invalid attachment upload. Select one supported file.'
        });

    });

}


// Validate the extension and file signature.

// Write an audit event.

async function logAction(
    client,
    userId,
    action,
    ticketId
) {

    await client.query(`
        INSERT INTO public.audit_logs (
            user_id,
            action,
            entity_type,
            entity_id
        )
        VALUES (
            $1::INTEGER,
            $2::VARCHAR,
            'ticket',
            $3::BIGINT
        )
    `, [
        userId,
        action,
        ticketId
    ]);

}


// Upload an attachment.

async function addAttachment(req, res) {

    let fileInfo;

    try {

        fileInfo = validateFile(req.file);

    } catch (error) {

        return sendError(res, error);

    }

    const internalValue =
        req.body?.is_internal || 'false';

    if (!['true', 'false'].includes(internalValue)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid attachment visibility'
        });
    }

    const isInternal =
        internalValue === 'true';

    if (
        getRole(req.user) === 'Requester' &&
        isInternal
    ) {
        return res.status(403).json({
            success: false,
            message: 'Requesters cannot create internal attachments'
        });
    }

    return runMutation(
        req,
        res,
        async (client, ticket) => {

            if (
                ['Closed', 'Cancelled']
                    .includes(ticket.status)
            ) {
                throw httpError(
                    409,
                    'This ticket cannot accept new attachments'
                );
            }

            const count = await client.query(`
                SELECT COUNT(*)::INTEGER AS total

                FROM public.attachments

                WHERE ticket_id = $1::BIGINT
                AND is_internal = $2::BOOLEAN
            `, [
                ticket.ticket_id,
                isInternal
            ]);

            if (
                count.rows[0].total >= MAX_ATTACHMENTS
            ) {
                throw httpError(
                    400,
                    'Attachment limit reached for this ticket visibility type'
                );
            }

            const result = await client.query(`
                INSERT INTO public.attachments (
                    ticket_id,
                    uploaded_by,
                    file_name,
                    file_path,
                    file_type,
                    file_size,
                    file_data,
                    is_internal
                )
                VALUES (
                    $1::BIGINT,
                    $2::INTEGER,
                    $3::VARCHAR,
                    $4::TEXT,
                    $5::VARCHAR,
                    $6::BIGINT,
                    $7::BYTEA,
                    $8::BOOLEAN
                )

                RETURNING
                    attachment_id,
                    file_name,
                    file_type,
                    file_size,
                    is_internal,
                    uploaded_at
            `, [
                ticket.ticket_id,
                req.user.user_id,
                fileInfo.filename,
                `database:${randomUUID()}`,
                fileInfo.fileType,
                req.file.size,
                req.file.buffer,
                isInternal
            ]);

            await logAction(
                client,
                req.user.user_id,
                isInternal
                    ? 'UPLOAD_INTERNAL_ATTACHMENT'
                    : 'UPLOAD_TICKET_ATTACHMENT',
                ticket.ticket_id
            );

            return {
                status: 201,
                body: {
                    success: true,
                    message: 'Attachment uploaded successfully.',
                    data: result.rows[0]
                }
            };

        }
    );

}


// Send a reply and its attachments in one transaction.
async function sendMessageWithAttachments(req, res) {
    let files;
    try {
        files = validateBatch(req.files);
        const { comment_text = '', is_internal = 'false' } = req.body || {};
        if (typeof comment_text !== 'string' || comment_text.trim().length > 10000 ||
            ((comment_text.trim().length > 0 && comment_text.trim().length < 5) || (!comment_text.trim() && !files.length)) ||
            !['true', 'false', true, false].includes(is_internal)) {
            throw httpError(400, 'Write a message or choose an attachment.');
        }
        const internal = is_internal === 'true' || is_internal === true;
        if (getRole(req.user) === 'Requester' && internal) {
            throw httpError(403, 'Requesters cannot send internal messages');
        }
        const message = comment_text.trim() || 'Attachment(s) sent.';
        return runMutation(req, res, async (client, ticket) => {
            if (['Closed', 'Cancelled'].includes(ticket.status)) {
                throw httpError(409, 'This ticket cannot accept new messages');
            }
            const result = await client.query(`
                INSERT INTO public.ticket_comments(ticket_id, user_id, comment_text, is_internal)
                VALUES ($1,$2,$3,$4)
                RETURNING comment_id
            `, [ticket.ticket_id, req.user.user_id, message, internal]);
            const attachments = await saveAttachments(
                client, ticket.ticket_id, req.user.user_id, files,
                internal, result.rows[0].comment_id
            );
            await logAction(client, req.user.user_id,
                internal ? 'ADD_INTERNAL_COMMENT' : 'ADD_PUBLIC_COMMENT', ticket.ticket_id);

            if (!internal) {
                const requesterSpeaking = String(req.user.user_id) === String(ticket.requester_id);
                const recipient = requesterSpeaking ? ticket.assigned_to : ticket.requester_id;
                if (recipient && String(recipient) !== String(req.user.user_id)) {
                    await queueTicketNotification(
                        client, ticket, 'Ticket Reply',
                        'A new reply with supporting attachment(s) is available on your ticket. Sign in to view it.',
                        recipient
                    );
                }
            }
            return {
                status: 201,
                body: {
                    success: true,
                    message: attachments.length
                        ? 'Message and ' + attachments.length + ' attachment(s) sent successfully.'
                        : 'Message sent successfully.',
                    data: { comment_id: result.rows[0].comment_id, attachments }
                }
            };
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// Retrieve authorised attachment metadata.

async function getAttachments(req, res) {

    try {

        if (!validId(req.params.id)) {
            throw httpError(400, 'Invalid ticket ID');
        }

        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id,
            getRole(req.user) !== 'Requester'
        ];

        const ticketIndex =
            access.values.length + 1;

        const privateIndex =
            access.values.length + 2;

        const result = await pool.query(`
            SELECT
                a.attachment_id,
                a.file_name,
                a.file_type,
                a.file_size,
                a.is_internal,
                a.comment_id,
                a.uploaded_at

            FROM public.attachments a

            INNER JOIN public.tickets t
                ON a.ticket_id = t.ticket_id

            WHERE ${access.condition}

            AND t.ticket_id = $${ticketIndex}::BIGINT

            AND (
                $${privateIndex}::BOOLEAN
                OR a.is_internal = FALSE
            )

            AND a.file_data IS NOT NULL

            ORDER BY a.uploaded_at DESC
        `, values);

        return res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {

        return sendError(res, error);

    }
}


// Download an authorised attachment.

async function downloadAttachment(req, res) {

    try {

        if (
            !validId(req.params.id) ||
            !validId(req.params.attachmentId)
        ) {
            throw httpError(
                400,
                'Invalid attachment ID'
            );
        }

        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id,
            req.params.attachmentId,
            getRole(req.user) !== 'Requester'
        ];

        const ticketIndex =
            access.values.length + 1;

        const attachmentIndex =
            access.values.length + 2;

        const privateIndex =
            access.values.length + 3;

        const result = await pool.query(`
            SELECT
                a.file_name,
                a.file_data

            FROM public.attachments a

            INNER JOIN public.tickets t
                ON a.ticket_id = t.ticket_id

            WHERE ${access.condition}

            AND t.ticket_id = $${ticketIndex}::BIGINT

            AND a.attachment_id =
                $${attachmentIndex}::BIGINT

            AND (
                $${privateIndex}::BOOLEAN
                OR a.is_internal = FALSE
            )

            AND a.file_data IS NOT NULL
        `, values);

        if (!result.rows.length) {
            throw httpError(
                404,
                'Attachment not found'
            );
        }

        const attachment = result.rows[0];

        res.attachment(attachment.file_name);

        res.setHeader(
            'Content-Type',
            'application/octet-stream'
        );

        res.setHeader(
            'X-Content-Type-Options',
            'nosniff'
        );

        res.setHeader(
            'Cache-Control',
            'no-store'
        );

        return res.send(attachment.file_data);

    } catch (error) {

        return sendError(res, error);

    }
}


// Retrieve escalation requests.

async function getEscalations(req, res) {

    try {

        if (!validId(req.params.id)) {
            throw httpError(400, 'Invalid ticket ID');
        }

        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id
        ];

        const result = await pool.query(`
            SELECT
                e.escalation_id,
                e.reason,
                e.status,
                e.review_note,
                e.created_at,
                e.reviewed_at

            FROM public.ticket_escalations e

            INNER JOIN public.tickets t
                ON e.ticket_id = t.ticket_id

            WHERE ${access.condition}

            AND t.ticket_id =
                $${values.length}::BIGINT

            ORDER BY
                e.created_at DESC,
                e.escalation_id DESC
        `, values);

        return res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {

        return sendError(res, error);

    }
}


// Allow the requester to flag increased urgency.

async function requestEscalation(req, res) {

    const { reason } = req.body || {};

    if (
        typeof reason !== 'string' ||
        reason.trim().length < 5 ||
        reason.trim().length > 2000
    ) {
        return res.status(400).json({
            success: false,
            message: 'Provide a reason between 5 and 2000 characters'
        });
    }

    return runMutation(
        req,
        res,
        async (client, ticket) => {

            if (getRole(req.user) !== 'Requester') {
                throw httpError(
                    403,
                    'Only the requester may submit an escalation'
                );
            }

            if (
                TERMINAL_STATUSES.includes(
                    ticket.status
                )
            ) {
                throw httpError(
                    409,
                    'Only outstanding tickets can be escalated'
                );
            }

            const result = await client.query(`
                INSERT INTO public.ticket_escalations (
                    ticket_id,
                    requester_id,
                    reason
                )
                VALUES (
                    $1::BIGINT,
                    $2::INTEGER,
                    $3::TEXT
                )

                ON CONFLICT (ticket_id)
                WHERE status = 'Pending'
                DO NOTHING

                RETURNING escalation_id
            `, [
                ticket.ticket_id,
                req.user.user_id,
                reason.trim()
            ]);

            if (!result.rows.length) {
                throw httpError(
                    409,
                    'An escalation request is already awaiting review'
                );
            }

            await logAction(
                client,
                req.user.user_id,
                'REQUEST_TICKET_ESCALATION',
                ticket.ticket_id
            );

            return {
                status: 201,
                body: {
                    success: true,
                    message: 'Escalation submitted. The Service Desk will review the increased urgency.'
                }
            };

        }
    );

}


// Review an escalation as Service Administrator.

async function reviewEscalation(req, res) {

    const {
        status,
        review_note
    } = req.body || {};

    if (
        !validId(req.params.escalationId) ||
        !['Reviewed', 'Dismissed'].includes(status) ||
        typeof review_note !== 'string' ||
        review_note.trim().length < 5 ||
        review_note.trim().length > 1000
    ) {
        return res.status(400).json({
            success: false,
            message: 'Choose a review decision and provide feedback'
        });
    }

    return runMutation(
        req,
        res,
        async (client, ticket) => {

            if (
                getRole(req.user) !==
                    'Service Administrator'
            ) {
                throw httpError(
                    403,
                    'Only Service Administrators can review escalations'
                );
            }

            const result = await client.query(`
                UPDATE public.ticket_escalations

                SET
                    status = $1::VARCHAR,
                    review_note = $2::TEXT,
                    reviewed_by = $3::INTEGER,
                    reviewed_at = CURRENT_TIMESTAMP

                WHERE escalation_id = $4::BIGINT
                AND ticket_id = $5::BIGINT
                AND status = 'Pending'

                RETURNING escalation_id
            `, [
                status,
                review_note.trim(),
                req.user.user_id,
                req.params.escalationId,
                ticket.ticket_id
            ]);

            if (!result.rows.length) {
                throw httpError(
                    409,
                    'This escalation is not available or has already been reviewed'
                );
            }

            await logAction(
                client,
                req.user.user_id,
                'REVIEW_TICKET_ESCALATION',
                ticket.ticket_id
            );

            await queueTicketNotification(
                client,
                ticket,
                'Escalation Reviewed',
                `Your escalation request has been reviewed.\n\nService Desk feedback: ${review_note.trim()}`
            );

            return {
                body: {
                    success: true,
                    message: 'Escalation review saved successfully.'
                }
            };

        }
    );

}

module.exports = {
    uploadMiddleware,
    addAttachment,
    sendMessageWithAttachments,
    getAttachments,
    downloadAttachment,
    getEscalations,
    requestEscalation,
    reviewEscalation
};