const { pool } = require('../config/db');

const {
    getTicketAccess
} = require('../utils/ticketAccess');

const {
    serializeTicket
} = require('../utils/ticketVisibility');

const {
    queueTicketNotification
} = require('../services/notificationService');

const ALLOWED_ROLES = [
    'Requester',
    'IT Personnel',
    'Service Administrator'
];

function getRole(user) {
    return user.active_role || user.role_name;
}

function validTicketId(value) {
    const id = String(value);

    return /^[1-9]\d*$/.test(id) &&
        BigInt(id) <= 9223372036854775807n;
}

function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function sendError(res, error) {

    console.error(
        'Ticket lifecycle error:',
        error.message
    );

    const conflict = [
        '40P01',
        '40001'
    ].includes(error.code);

    return res.status(
        conflict ? 409 : error.status || 500
    ).json({
        success: false,
        message: conflict
            ? 'A concurrent update occurred. Refresh the ticket and try again.'
            : error.status
                ? error.message
                : 'Unable to complete ticket operation'
    });
}


// Determine permitted status transitions.

function getAllowedStatuses(user, ticket) {

    const role = getRole(user);

    const transitions = {
        'New': ['Cancelled'],
        'Assigned': [
            'In Progress',
            'Pending',
            'Cancelled'
        ],
        'In Progress': [
            'Pending',
            'Resolved',
            'Cancelled'
        ],
        'Pending': [
            'In Progress',
            'Resolved',
            'Cancelled'
        ],
        'Resolved': [
            'Closed',
            'Reopened'
        ],
        'Closed': [
            'Reopened'
        ],
        'Reopened': [
            'In Progress',
            'Pending',
            'Cancelled'
        ],
        'Cancelled': []
    };

    const permissions = {
        'Requester': [
            'Cancelled',
            'Closed',
            'Reopened'
        ],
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

    return (transitions[ticket.status] || [])
        .filter(status =>
            (permissions[role] || []).includes(status)
        )
        .filter(status =>
            ticket.assigned_to ||
            ![
                'In Progress',
                'Pending',
                'Resolved'
            ].includes(status)
        );
}


// Retrieve a ticket within the user's access scope.

async function loadAccessibleTicket(
    client,
    user,
    ticketId,
    lock = false
) {

    const access = getTicketAccess(user);

    const values = [
        ...access.values,
        ticketId
    ];

    const result = await client.query(`
        SELECT
            t.*,
            t.updated_at::TEXT AS ticket_version

        FROM public.tickets t

        WHERE ${access.condition}
        AND t.ticket_id = $${values.length}::BIGINT

        ${lock ? 'FOR UPDATE OF t' : ''}
    `, values);

    if (!result.rows.length) {
        throw httpError(404, 'Ticket not found');
    }

    return result.rows[0];
}


// Coordinate ticket changes with role management
// and concurrent ticket assignment.

async function lockTicketForMutation(client, req) {

    const initial = await loadAccessibleTicket(
        client,
        req.user,
        req.params.id
    );

    await client.query(`
        SELECT user_id
        FROM public.users
        WHERE user_id IN (
            $1::INTEGER,
            $2::INTEGER
        )
        ORDER BY user_id
        FOR NO KEY UPDATE
    `, [
        req.user.user_id,
        initial.assigned_to
    ]);

    const account = await client.query(`
        SELECT u.user_id
        FROM public.users u

        WHERE u.user_id = $1::INTEGER
        AND u.is_active = TRUE

        AND EXISTS (
            SELECT 1
            FROM public.user_roles ur

            INNER JOIN public.roles r
                ON ur.role_id = r.role_id

            WHERE ur.user_id = u.user_id
            AND r.role_name = $2::TEXT
        )
    `, [
        req.user.user_id,
        getRole(req.user)
    ]);

    if (!account.rows.length) {
        throw httpError(
            403,
            'Your current role is no longer authorised'
        );
    }

    const ticket = await loadAccessibleTicket(
        client,
        req.user,
        req.params.id,
        true
    );

    if (
        String(initial.assigned_to) !==
        String(ticket.assigned_to)
    ) {
        throw httpError(
            409,
            'The ticket assignment changed. Refresh and try again.'
        );
    }

    return ticket;
}


// Execute ticket mutations in a single transaction.

async function runMutation(req, res, operation) {

    let client;
    let started = false;

    try {

        if (!validTicketId(req.params.id)) {
            throw httpError(400, 'Invalid ticket ID');
        }

        if (!ALLOWED_ROLES.includes(getRole(req.user))) {
            throw httpError(403, 'Access denied');
        }

        client = await pool.connect();

        await client.query('BEGIN');

        started = true;

        await client.query(`
            SELECT set_config(
                'app.user_id',
                $1,
                TRUE
            )
        `, [String(req.user.user_id)]);

        const ticket = await lockTicketForMutation(
            client,
            req
        );

        const response = await operation(
            client,
            ticket
        );

        await client.query('COMMIT');

        started = false;

        return res.status(
            response.status || 200
        ).json(response.body);

    } catch (error) {

        if (client && started) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(rollbackError.message);
            }
        }

        return sendError(res, error);

    } finally {

        if (client) {
            client.release();
        }

    }
}


// Retrieve ticket conversations and status history.

async function getTicketHistory(req, res) {

    let client;

    try {

        if (!validTicketId(req.params.id)) {
            throw httpError(400, 'Invalid ticket ID');
        }

        if (!ALLOWED_ROLES.includes(getRole(req.user))) {
            throw httpError(403, 'Access denied');
        }

        client = await pool.connect();

        await client.query(`
            BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY
        `);

        const ticket = await loadAccessibleTicket(
            client,
            req.user,
            req.params.id
        );

        const isRequester =
            getRole(req.user) === 'Requester';

        const history = await client.query(`
            SELECT
                h.previous_status,
                h.new_status,
                h.notes,
                h.changed_at,
                CONCAT(
                    u.first_name,
                    ' ',
                    u.last_name
                ) AS changed_by_name

            FROM public.ticket_status_history h

            LEFT JOIN public.users u
                ON h.changed_by = u.user_id

            WHERE h.ticket_id = $1::BIGINT

            ORDER BY
                h.changed_at DESC,
                h.history_id DESC
        `, [ticket.ticket_id]);

        const comments = await client.query(`
            SELECT
                c.comment_id,
                c.user_id,
                c.comment_text,
                c.is_internal,
                c.created_at,
                CONCAT(
                    u.first_name,
                    ' ',
                    u.last_name
                ) AS author

            FROM public.ticket_comments c

            INNER JOIN public.users u
                ON c.user_id = u.user_id

            WHERE c.ticket_id = $1::BIGINT
            AND (
                $2::BOOLEAN = TRUE
                OR c.is_internal = FALSE
            )

            ORDER BY
                c.created_at,
                c.comment_id
        `, [
            ticket.ticket_id,
            !isRequester
        ]);

        let assignmentNotes = null;

        if (!isRequester) {

            const assignment = await client.query(`
                SELECT assignment_notes
                FROM public.ticket_assignments
                WHERE ticket_id = $1::BIGINT
                AND ended_at IS NULL
                ORDER BY assigned_at DESC
                LIMIT 1
            `, [ticket.ticket_id]);

            assignmentNotes =
                assignment.rows[0]?.assignment_notes || null;

        }

        const visibleComments = comments.rows.map(
            comment => {

                const isMine =
                    Number(comment.user_id) ===
                    Number(req.user.user_id);

                return {
                    comment_id: comment.comment_id,
                    comment_text: comment.comment_text,
                    is_internal: comment.is_internal,
                    created_at: comment.created_at,
                    is_mine: isMine,
                    author: isMine
                        ? 'You'
                        : isRequester
                            ? 'IT Service Desk'
                            : comment.author
                };

            }
        );

        await client.query('COMMIT');

        return res.json({
            success: true,

            ticket: serializeTicket(
                req.user,
                ticket
            ),

            version: ticket.ticket_version,

            allowedStatuses: getAllowedStatuses(
                req.user,
                ticket
            ),

            assignmentNotes,

            comments: visibleComments,

            history: isRequester
                ? history.rows.map(item => ({
                    previous_status: item.previous_status,
                    new_status: item.new_status,
                    changed_at: item.changed_at
                }))
                : history.rows
        });

    } catch (error) {

        if (client) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(rollbackError.message);
            }
        }

        return sendError(res, error);

    } finally {

        if (client) {
            client.release();
        }

    }
}


// Add a public reply or internal note.

async function addComment(req, res) {

    const {
        comment_text,
        is_internal = false
    } = req.body || {};

    if (
        typeof comment_text !== 'string' ||
        comment_text.trim().length < 5 ||
        comment_text.length > 10000 ||
        typeof is_internal !== 'boolean'
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please enter a valid message'
        });
    }

    if (
        getRole(req.user) === 'Requester' &&
        is_internal
    ) {
        return res.status(403).json({
            success: false,
            message: 'Requesters cannot create internal notes'
        });
    }

    return runMutation(
        req,
        res,
        async (client, ticket) => {

            if (
                [
                    'Closed',
                    'Cancelled'
                ].includes(ticket.status)
            ) {
                throw httpError(
                    409,
                    'This ticket is closed for new messages'
                );
            }

            const result = await client.query(`
                INSERT INTO public.ticket_comments (
                    ticket_id,
                    user_id,
                    comment_text,
                    is_internal
                )
                VALUES (
                    $1::BIGINT,
                    $2::INTEGER,
                    $3::TEXT,
                    $4::BOOLEAN
                )
                RETURNING comment_id
            `, [
                ticket.ticket_id,
                req.user.user_id,
                comment_text.trim(),
                is_internal
            ]);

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
                req.user.user_id,
                is_internal
                    ? 'ADD_INTERNAL_NOTE'
                    : 'ADD_TICKET_COMMENT',
                ticket.ticket_id
            ]);


            // Queue a notification only for public replies.

            if (!is_internal) {

                const recipientId =
                    getRole(req.user) === 'Requester'
                        ? ticket.assigned_to
                        : ticket.requester_id;

                if (
                    recipientId &&
                    Number(recipientId) !==
                    Number(req.user.user_id)
                ) {

                    await queueTicketNotification(
                        client,
                        ticket,
                        'New Ticket Reply',
                        'A new reply has been added to your ticket conversation. Sign in to view it.',
                        recipientId
                    );

                }
            }

            return {
                status: 201,
                body: {
                    success: true,
                    message: is_internal
                        ? 'Internal note saved successfully.'
                        : 'Message sent successfully.',
                    comment_id:
                        result.rows[0].comment_id
                }
            };
        }
    );
}


// Change status, resolve, close or reopen a ticket.

async function updateTicketStatus(req, res) {

    const {
        status,
        resolution_summary = '',
        ticket_version
    } = req.body || {};

    if (
        typeof status !== 'string' ||
        typeof ticket_version !== 'string' ||
        !ticket_version ||
        ticket_version.length > 100
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid ticket status request'
        });
    }

    if (
        status === 'Resolved' &&
        (
            typeof resolution_summary !== 'string' ||
            resolution_summary.trim().length < 5 ||
            resolution_summary.length > 5000
        )
    ) {
        return res.status(400).json({
            success: false,
            message: 'A resolution summary is required'
        });
    }

    return runMutation(
        req,
        res,
        async (client, ticket) => {

            if (
                ticket.ticket_version !== ticket_version
            ) {
                throw httpError(
                    409,
                    'This ticket has changed. Refresh before updating its status.'
                );
            }

            const allowed = getAllowedStatuses(
                req.user,
                ticket
            );

            if (!allowed.includes(status)) {
                throw httpError(
                    403,
                    'You cannot perform this status change'
                );
            }

            let clearAssignment = false;


            // If a resolved ticket is reopened, verify
            // that the original technician is still eligible.

            if (status === 'Reopened') {

                const technician = await client.query(`
                    SELECT u.user_id
                    FROM public.users u

                    INNER JOIN public.departments d
                        ON u.department_id = d.department_id

                    WHERE u.user_id = $1::INTEGER
                    AND u.department_id = $2::INTEGER
                    AND u.is_active = TRUE
                    AND d.is_active = TRUE

                    AND EXISTS (
                        SELECT 1
                        FROM public.user_roles ur

                        INNER JOIN public.roles r
                            ON ur.role_id = r.role_id

                        WHERE ur.user_id = u.user_id
                        AND r.role_name = 'IT Personnel'
                    )
                `, [
                    ticket.assigned_to,
                    ticket.department_id
                ]);

                clearAssignment =
                    technician.rows.length === 0;

            }


            if (clearAssignment) {

                await client.query(`
                    UPDATE public.ticket_assignments
                    SET ended_at = CURRENT_TIMESTAMP
                    WHERE ticket_id = $1::BIGINT
                    AND ended_at IS NULL
                `, [ticket.ticket_id]);

            }


            const publicSummary =
                status === 'Resolved'
                    ? resolution_summary.trim()
                    : null;

            const result = await client.query(`
                UPDATE public.tickets

                SET status = $1::VARCHAR,

                    first_response_at = CASE
                        WHEN $1::VARCHAR = 'In Progress'
                        THEN COALESCE(
                            first_response_at,
                            CURRENT_TIMESTAMP
                        )
                        ELSE first_response_at
                    END,

                    resolution_summary = CASE
                        WHEN $1::VARCHAR = 'Resolved'
                        THEN $2::TEXT

                        WHEN $1::VARCHAR = 'Reopened'
                        THEN NULL

                        ELSE resolution_summary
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
                    END,

                    assigned_to = CASE
                        WHEN $3::BOOLEAN
                        THEN NULL
                        ELSE assigned_to
                    END,

                    assigned_at = CASE
                        WHEN $3::BOOLEAN
                        THEN NULL
                        ELSE assigned_at
                    END

                WHERE ticket_id = $4::BIGINT

                RETURNING *
            `, [
                status,
                publicSummary,
                clearAssignment,
                ticket.ticket_id
            ]);

            const updatedTicket = result.rows[0];


            // Keep resolution feedback in the conversation,
            // including when the ticket is reopened later.

            if (status === 'Resolved') {

                await client.query(`
                    INSERT INTO public.ticket_comments (
                        ticket_id,
                        user_id,
                        comment_text,
                        is_internal
                    )
                    VALUES (
                        $1::BIGINT,
                        $2::INTEGER,
                        $3::TEXT,
                        FALSE
                    )
                `, [
                    ticket.ticket_id,
                    req.user.user_id,
                    'Resolution summary:\n' +
                        publicSummary
                ]);

            }


            await client.query(`
                INSERT INTO public.audit_logs (
                    user_id,
                    action,
                    entity_type,
                    entity_id,
                    details
                )
                VALUES (
                    $1::INTEGER,
                    'UPDATE_TICKET_STATUS',
                    'ticket',
                    $2::BIGINT,
                    $3::JSONB
                )
            `, [
                req.user.user_id,
                ticket.ticket_id,
                JSON.stringify({
                    previous_status: ticket.status,
                    new_status: status
                })
            ]);


            let message =
                `Your ticket status is now ${status}.`;

            if (status === 'Resolved') {

                message +=
                    '\n\nResolution:\n' +
                    publicSummary +
                    '\n\nSign in to confirm the resolution or reopen the ticket.';

            }

            await queueTicketNotification(
                client,
                updatedTicket,
                `Ticket ${status}`,
                message
            );


            // Notify an eligible technician of a reopened ticket.

            if (
                ['Reopened', 'Cancelled'].includes(status) &&
                updatedTicket.assigned_to
            ) {

                await queueTicketNotification(
                    client,
                    updatedTicket,
                    `Ticket ${status}`,
                    status === 'Cancelled' ? 'A ticket assigned to you has been cancelled.' : 'A ticket assigned to you has been reopened and requires further investigation.',
                    updatedTicket.assigned_to
                );

            }

            return {
                body: {
                    success: true,
                    message: clearAssignment
                        ? 'Ticket reopened and returned for Service Desk reassignment.'
                        : `Ticket successfully updated to ${status}.`,
                    data: serializeTicket(
                        req.user,
                        updatedTicket
                    )
                }
            };

        }
    );
}

module.exports = {
    getTicketHistory,
    addComment,
    updateTicketStatus,
    runMutation
};