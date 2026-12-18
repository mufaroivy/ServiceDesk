const { pool } = require('../config/db');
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
        !description.trim() ||
        description.length > 10000 ||
        !validId(category_id)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a category, subject and description'
        });
    }

    let client;

    try {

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
            data: serializeTicket(req.user, ticket)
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
                t.category_id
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
                t.category_id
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

// Assign or reassign a ticket

async function assignTicket(req, res) {

    const {
        department_id,
        assigned_to = null,
        assignment_notes = null
    } = req.body || {};

    if (
        !validId(req.params.id) ||
        !validId(department_id) ||
        (assigned_to !== null && !validId(assigned_to)) ||
        (assignment_notes !== null &&
         typeof assignment_notes !== 'string')
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid assignment information'
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        await client.query(
    "SELECT set_config('app.user_id', $1, true)",
    [String(req.user.user_id)]
);

        const existing = await client.query(`
            SELECT *
            FROM tickets
            WHERE ticket_id = $1
            FOR UPDATE
        `, [req.params.id]);

        if (existing.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const oldTicket = existing.rows[0];

        if (['Resolved', 'Closed', 'Cancelled']
            .includes(oldTicket.status)) {

            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'Ticket cannot be assigned in its current status'
            });
        }

        const department = await client.query(`
            SELECT department_id
            FROM departments
            WHERE department_id = $1
              AND is_active = TRUE
        `, [department_id]);

        if (department.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'Invalid department'
            });
        }

        if (assigned_to !== null) {
            const technician = await client.query(`
                SELECT u.user_id
                FROM users u
                JOIN roles r
                    ON u.role_id = r.role_id
                WHERE u.user_id = $1
                  AND u.department_id = $2
                  AND u.is_active = TRUE
                  AND r.role_name = 'IT Personnel'
            `, [assigned_to, department_id]);

            if (technician.rows.length === 0) {
                await client.query('ROLLBACK');

                return res.status(400).json({
                    success: false,
                    message: 'Technician does not belong to the selected department'
                });
            }
        }

        await client.query(`
            UPDATE ticket_assignments
            SET ended_at = CURRENT_TIMESTAMP
            WHERE ticket_id = $1
              AND ended_at IS NULL
        `, [req.params.id]);

        const result = await client.query(`
            UPDATE tickets
            SET department_id = $1,
                assigned_to = $2,
                assigned_at = CURRENT_TIMESTAMP,
                status = 'Assigned'
            WHERE ticket_id = $3
            RETURNING *
        `, [
            department_id,
            assigned_to,
            req.params.id
        ]);

        const ticket = result.rows[0];

        await client.query(`
            INSERT INTO ticket_assignments (
                ticket_id,
                department_id,
                assigned_to,
                assigned_by,
                assignment_notes
            )
            VALUES ($1, $2, $3, $4, $5)
        `, [
            ticket.ticket_id,
            department_id,
            assigned_to,
            req.user.user_id,
            assignment_notes
        ]);

        await queueTicketNotification(
            client,
            ticket,
            'Ticket Assigned',
            'Your ticket has been assigned to an IT department.'
        );

        await client.query(`
            INSERT INTO audit_logs (
                user_id,
                action,
                entity_type,
                entity_id,
                details
            )
            VALUES ($1, $2, $3, $4, $5)
        `, [
            req.user.user_id,
            'ASSIGN_TICKET',
            'ticket',
            ticket.ticket_id,
            JSON.stringify({
                department_id,
                assigned_to
            })
        ]);

        await client.query('COMMIT');

        res.json({
            success: true,
            message: 'Ticket assigned successfully',
            data: ticket
        });

    } catch (error) {
        if (client) {
            await client.query('ROLLBACK');
        }

        return sendError(res, error);

    } finally {
        if (client) client.release();
    }
}

// Update ticket status and resolution information

async function updateTicketStatus(req, res) {

    const {
        status,
        resolution_notes
    } = req.body || {};

    const transitions = {
        'New': ['Cancelled'],
        'Assigned': ['In Progress', 'Pending', 'Cancelled'],
        'In Progress': ['Pending', 'Resolved', 'Cancelled'],
        'Pending': ['In Progress', 'Resolved', 'Cancelled'],
        'Resolved': ['Closed', 'Reopened'],
        'Closed': ['Reopened'],
        'Reopened': ['In Progress', 'Pending', 'Cancelled'],
        'Cancelled': []
    };

    if (
        !validId(req.params.id) ||
        typeof status !== 'string' ||
        !Object.hasOwn(transitions, status)
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid ticket or status'
        });
    }

    if (
        status === 'Resolved' &&
        (
            typeof resolution_notes !== 'string' ||
            !resolution_notes.trim()
        )
    ) {
        return res.status(400).json({
            success: false,
            message: 'Resolution notes are required'
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        await client.query(
    "SELECT set_config('app.user_id', $1, true)",
    [String(req.user.user_id)]
);

        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id
        ];

        const existing = await client.query(`
            SELECT t.*
            FROM tickets t
            WHERE ${access.condition}
              AND t.ticket_id = $${values.length}
            FOR UPDATE
        `, values);

        if (existing.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const oldTicket = existing.rows[0];

        const role = req.user.role_name;

        const allowedByRole = {
            'Requester': ['Closed', 'Reopened'],

            'IT Personnel': [
                'In Progress',
                'Pending',
                'Resolved'
            ],

            'Service Administrator': [
                'In Progress',
                'Pending',
                'Resolved',
                'Closed',
                'Reopened',
                'Cancelled'
            ]
        };

        if (
            !allowedByRole[role]?.includes(status)
        ) {
            await client.query('ROLLBACK');

            return res.status(403).json({
                success: false,
                message: 'You cannot perform this status change'
            });
        }

        if (!transitions[oldTicket.status]?.includes(status)) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                success: false,
                message: 'Invalid status transition'
            });
        }

        const result = await client.query(`
    UPDATE tickets
    SET status = $1::VARCHAR,

        first_response_at = CASE
            WHEN $1::VARCHAR = 'In Progress'
            THEN COALESCE(
                first_response_at,
                CURRENT_TIMESTAMP
            )
            ELSE first_response_at
        END,

        resolution_notes = CASE
            WHEN $1::VARCHAR = 'Resolved'
                THEN $2::TEXT
            WHEN $1::VARCHAR = 'Reopened'
                THEN NULL
            ELSE resolution_notes
        END,

        resolved_at = CASE
            WHEN $1::VARCHAR = 'Resolved'
                THEN CURRENT_TIMESTAMP
            WHEN $1::VARCHAR = 'Reopened'
                THEN NULL
            ELSE resolved_at
        END,

        closed_at = CASE
            WHEN $1::VARCHAR = 'Closed'
                THEN CURRENT_TIMESTAMP
            WHEN $1::VARCHAR = 'Reopened'
                THEN NULL
            ELSE closed_at
        END

    WHERE ticket_id = $3::BIGINT
    RETURNING *
`, [
    status,
    status === 'Resolved'
        ? resolution_notes.trim()
        : null,
    req.params.id
]);

        const ticket = result.rows[0];

        const message =
    `Your ticket status has changed to ${status}.`;

        await queueTicketNotification(
            client,
            ticket,
            `Ticket ${status}`,
            message
        );

        await client.query(`
            INSERT INTO audit_logs (
                user_id,
                action,
                entity_type,
                entity_id,
                details
            )
            VALUES ($1, $2, $3, $4, $5)
        `, [
            req.user.user_id,
            'UPDATE_TICKET_STATUS',
            'ticket',
            ticket.ticket_id,
            JSON.stringify({
                previous_status: oldTicket.status,
                new_status: status
            })
        ]);

        await client.query('COMMIT');

        res.json({
    success: true,
    message: 'Ticket status updated successfully',
    data: serializeTicket(req.user, ticket)
});

    } catch (error) {
        if (client) {
            await client.query('ROLLBACK');
        }

        return sendError(res, error);

    } finally {
        if (client) client.release();
    }
}

// Add communication to a ticket

async function addComment(req, res) {
    const {
        comment_text,
        is_internal = false
    } = req.body || {};

    if (
        !validId(req.params.id) ||
        typeof comment_text !== 'string' ||
        !comment_text.trim() ||
        comment_text.length > 10000 ||
        typeof is_internal !== 'boolean'
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid comment'
        });
    }

    if (
        req.user.role_name === 'Requester' &&
        is_internal
    ) {
        return res.status(403).json({
            success: false,
            message: 'Requesters cannot create internal comments'
        });
    }

    try {
        const access = getTicketAccess(req.user);

        const values = [
            ...access.values,
            req.params.id
        ];

        const ticket = await pool.query(`
            SELECT t.ticket_id
            FROM tickets t
            WHERE ${access.condition}
              AND t.ticket_id = $${values.length}
        `, values);

        if (ticket.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const result = await pool.query(`
            INSERT INTO ticket_comments (
                ticket_id,
                user_id,
                comment_text,
                is_internal
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [
            req.params.id,
            req.user.user_id,
            comment_text.trim(),
            is_internal
        ]);

        res.status(201).json({
            success: true,
            data: result.rows[0]
        });

    } catch (error) {
        return sendError(res, error);
    }
}


// Retrieve ticket history and comments

async function getTicketHistory(req, res) {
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

        const ticket = await pool.query(`
            SELECT t.ticket_id
            FROM tickets t
            WHERE ${access.condition}
              AND t.ticket_id = $${values.length}
        `, values);

        if (ticket.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found'
            });
        }

        const history = await pool.query(`
            SELECT
                h.previous_status,
                h.new_status,
                h.notes,
                h.changed_at,
                CONCAT(u.first_name, ' ', u.last_name)
                    AS changed_by_name
            FROM ticket_status_history h
            LEFT JOIN users u
                ON h.changed_by = u.user_id
            WHERE h.ticket_id = $1
            ORDER BY h.changed_at, h.history_id
        `, [req.params.id]);

        const comments = await pool.query(`
            SELECT
                c.comment_id,
                c.comment_text,
                c.is_internal,
                c.created_at,
                CONCAT(u.first_name, ' ', u.last_name)
                    AS author
            FROM ticket_comments c
            JOIN users u
                ON c.user_id = u.user_id
            WHERE c.ticket_id = $1
              AND ($2 = TRUE OR c.is_internal = FALSE)
            ORDER BY c.created_at
        `, [
            req.params.id,
            req.user.role_name !== 'Requester'
        ]);

        const isRequester =
    (req.user.active_role || req.user.role_name)
    === 'Requester';

res.json({
    success: true,

    history: isRequester
        ? history.rows.map(item => ({
            previous_status: item.previous_status,
            new_status: item.new_status,
            changed_at: item.changed_at
        }))
        : history.rows,

    comments: isRequester
        ? comments.rows.map(comment => ({
            comment_id: comment.comment_id,
            comment_text: comment.comment_text,
            created_at: comment.created_at,
            author: 'Ticket conversation'
        }))
        : comments.rows
});

    } catch (error) {
        return sendError(res, error);
    }
}

module.exports = {
    getSubmissionCategories,
    createTicket,
    getTickets,
    getTicketById,
    assignTicket,
    updateTicketStatus,
    addComment,
    getTicketHistory
};