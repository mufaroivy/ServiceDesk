const { pool } = require('../config/db');
const { prepareRecommendation, saveRecommendation } = require('../services/ticketAiService');
const { validateBatch, saveAttachments } = require('../services/ticketAttachmentService');
const {
    serializeTicket
} = require('../utils/ticketVisibility');

const {
    queueTicketNotification
} = require('../services/notificationService');

const {
    getTicketAccess
} = require('../utils/ticketAccess');

const validPriorities = [
    'Low',
    'Medium',
    'High',
    'Critical'
];

const validTicketTypes = [
    'Incident',
    'Service Request'
];

function validId(value) {
    return /^[1-9]\d*$/.test(String(value));
}

function sendError(res, error) {
    console.error(error.message);

    return res.status(500).json({
        success: false,
        message: 'Ticket operation failed'
    });
}

// Retrieve categories for the ticket submission form

async function getSubmissionCategories(req, res) {

    try {

        const result = await pool.query(`
            SELECT
                c.category_id,
                c.category_name,
                c.description
            FROM public.categories c
            WHERE c.is_active = TRUE
            AND (
                c.department_id IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM public.departments d
                    WHERE d.department_id = c.department_id
                    AND d.is_active = TRUE
                )
            )
            ORDER BY
                CASE
                    WHEN c.category_name = 'Other'
                    THEN 1
                    ELSE 0
                END,
                c.category_name
        `);

        return res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {

        return sendError(res, error);

    }
}


// Submit a new unclassified ticket

async function createTicket(req, res) {

    const {
        title,
        description,
        category_id
    } = req.body || {};

    if (
        typeof title !== 'string' ||
        !title.trim() ||
        title.trim().length > 200 ||
        typeof description !== 'string' ||
        description.trim().length < 5 ||
        description.length > 10000 ||
        !validId(category_id)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a category, subject and description'
        });
    }

    let files;
    try {
        files = validateBatch(req.files);
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
    }

    let client;

    try {

        const recommendation = await prepareRecommendation(
            pool, req.user.user_id, title.trim(), description.trim(), category_id,
            req.body.ai_consent === 'true' || req.body.ai_consent === true
        );

        client = await pool.connect();

        await client.query('BEGIN');

        await client.query(`
            SELECT set_config(
                'app.user_id',
                $1,
                TRUE
            )
        `, [String(req.user.user_id)]);

        const category = await client.query(`
            SELECT c.category_id
            FROM public.categories c
            WHERE c.category_id = $1
            AND c.is_active = TRUE
            AND (
                c.department_id IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM public.departments d
                    WHERE d.department_id = c.department_id
                    AND d.is_active = TRUE
                )
            )
        `, [category_id]);

        if (category.rows.length === 0) {

            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'Invalid or inactive category'
            });

        }

        const result = await client.query(`
            INSERT INTO public.tickets (
                title,
                description,
                requester_id,
                category_id,
                ticket_type,
                priority,
                department_id,
                assigned_to,
                status
            )
            VALUES (
                $1,
                $2,
                $3,
                $4,
                NULL,
                NULL,
                NULL,
                NULL,
                'New'
            )
            RETURNING *
        `, [
            title.trim(),
            description.trim(),
            req.user.user_id,
            category_id
        ]);

        const ticket = result.rows[0];
        await saveRecommendation(client, ticket.ticket_id, recommendation);

        const attachments = await saveAttachments(
            client, ticket.ticket_id, req.user.user_id, files
        );

        await queueTicketNotification(
            client,
            ticket,
            'Ticket Submitted',
            'Your ticket has been received and is awaiting review by the Service Desk.'
        );

        await client.query(`
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                entity_id
            )
            VALUES (
                $1::INTEGER,
                'CREATE_TICKET',
                'ticket',
                $2::BIGINT
            )
        `, [
            req.user.user_id,
            ticket.ticket_id
        ]);

        await client.query('COMMIT');

        return res.status(201).json({
            success: true,
            message: 'Ticket submitted successfully',
            data: serializeTicket(req.user, ticket),
            attachment_count: attachments.length
        });

    } catch (error) {

        if (client) {
            await client.query('ROLLBACK');
        }

        return sendError(res, error);

    } finally {

        if (client) {
            client.release();
        }

    }
}

// Retrieve tickets based on the user's permissions

async function getTickets(req, res) {
    try {
        const access = getTicketAccess(req.user);

        const result = await pool.query(`
            SELECT
    p.*,
    t.description,
    t.requester_id,
    t.category_id,
    t.updated_at,
    t.updated_at::TEXT AS assignment_version,

EXISTS (
    SELECT 1
    FROM public.ticket_escalations e
    WHERE e.ticket_id = t.ticket_id
    AND e.status = 'Pending'
) AS escalation_pending
FROM vw_ticket_performance p
            INNER JOIN tickets t
                ON p.ticket_id = t.ticket_id
            WHERE ${access.condition}
            ORDER BY t.created_at DESC
        `, access.values);

        res.status(200).json({
    success: true,
    count: result.rowCount,
    data: result.rows.map(ticket =>
        serializeTicket(req.user, ticket)
    )
});

    } catch (error) {
        return sendError(res, error);
    }
}


// Retrieve one ticket

async function getTicketById(req, res) {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid ticket ID'
            });
        }

        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id
        ];

        const result = await pool.query(`
            SELECT
    p.*,
    t.description,
    t.resolution_notes,
    t.requester_id,
    t.category_id,
    t.updated_at,
    t.updated_at::TEXT AS assignment_version,

EXISTS (
    SELECT 1
    FROM public.ticket_escalations e
    WHERE e.ticket_id = t.ticket_id
    AND e.status = 'Pending'
) AS escalation_pending
FROM vw_ticket_performance p
            INNER JOIN tickets t
                ON p.ticket_id = t.ticket_id
            WHERE ${access.condition}
            AND t.ticket_id = $${values.length}
        `, values);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        res.json({
    success: true,
    data: serializeTicket(
        req.user,
        result.rows[0]
    )
});

    } catch (error) {
        return sendError(res, error);
    }
}

module.exports = {
    getSubmissionCategories,
    createTicket,
    getTickets,
    getTicketById
};