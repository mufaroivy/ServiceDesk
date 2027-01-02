const { pool } = require('../config/db');

const {
    queueTicketNotification
} = require('../services/notificationService');

const VALID_TYPES = [
    'Incident',
    'Service Request'
];

const VALID_PRIORITIES = [
    'Low',
    'Medium',
    'High',
    'Critical'
];

const TERMINAL_STATUSES = [
    'Resolved',
    'Closed',
    'Cancelled'
];

function validId(value, maximum = '2147483647') {
    const text = String(value);

    if (!/^[1-9]\d*$/.test(text)) {
        return false;
    }

    return BigInt(text) <= BigInt(maximum);
}

function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function handleError(res, error) {
    console.error(
        'Ticket assignment error:',
        error.message
    );

    if (
        error.code === '40P01' ||
        error.code === '40001'
    ) {
        return res.status(409).json({
            success: false,
            message: 'A concurrent update occurred. Refresh the ticket and try again.'
        });
    }

    return res.status(error.status || 500).json({
        success: false,
        message: error.status
            ? error.message
            : 'Unable to complete ticket assignment'
    });
}


// Retrieve available departments and eligible technicians

async function getAssignmentOptions(req, res) {
    try {
        if (!validId(
            req.params.id,
            '9223372036854775807'
        )) {
            throw httpError(400, 'Invalid ticket ID');
        }

        const ticketResult = await pool.query(`
            SELECT
                t.ticket_id,
                d.department_id AS suggested_department_id,
                d.department_name AS suggested_department_name
            FROM public.tickets t

            LEFT JOIN public.categories c
                ON t.category_id = c.category_id

            LEFT JOIN public.departments d
                ON c.department_id = d.department_id
                AND d.is_active = TRUE

            WHERE t.ticket_id = $1::BIGINT
        `, [req.params.id]);

        if (ticketResult.rows.length === 0) {
            throw httpError(404, 'Ticket not found');
        }

        const departments = await pool.query(`
            SELECT
                department_id,
                department_name
            FROM public.departments
            WHERE is_active = TRUE
            ORDER BY department_name
        `);

        const technicians = await pool.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name,
                u.employee_number,
                u.department_id
            FROM public.users u

            INNER JOIN public.departments d
                ON u.department_id = d.department_id

            WHERE u.is_active = TRUE
            AND d.is_active = TRUE

            AND EXISTS (
                SELECT 1
                FROM public.user_roles ur

                INNER JOIN public.roles r
                    ON ur.role_id = r.role_id

                WHERE ur.user_id = u.user_id
                AND r.role_name = 'IT Personnel'
            )

            ORDER BY
                u.first_name,
                u.last_name,
                u.user_id
        `);

        const ticket = ticketResult.rows[0];

        return res.json({
            success: true,
            data: {
                departments: departments.rows,
                technicians: technicians.rows,
                suggested_department_id:
                    ticket.suggested_department_id,
                suggested_department_name:
                    ticket.suggested_department_name
            }
        });

    } catch (error) {
        return handleError(res, error);
    }
}


// Classify, assign or reassign a ticket

async function assignTicket(req, res) {

    const {
        ticket_type,
        priority,
        department_id,
        assigned_to,
        assignment_notes = '',
        assignment_version
    } = req.body || {};

    if (
        !validId(
            req.params.id,
            '9223372036854775807'
        ) ||
        !VALID_TYPES.includes(ticket_type) ||
        !VALID_PRIORITIES.includes(priority) ||
        !validId(department_id) ||
        !validId(assigned_to) ||
        typeof assignment_notes !== 'string' ||
        assignment_notes.length > 2000 || (assignment_notes.trim().length > 0 && assignment_notes.trim().length < 5) ||
        typeof assignment_version !== 'string' ||
        !assignment_version ||
        assignment_version.length > 100
    ) {
        return res.status(400).json({
            success: false,
            message: 'Select a valid ticket type, priority, department and technician'
        });
    }

    const notes = assignment_notes.trim();

    let client;
    let transactionStarted = false;

    try {

        client = await pool.connect();

        await client.query('BEGIN');
        transactionStarted = true;

        await client.query(`
            SELECT set_config(
                'app.user_id',
                $1,
                TRUE
            )
        `, [String(req.user.user_id)]);


        // Coordinate with User Management operations.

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
            assigned_to
        ]);


        // Confirm the administrator still has permission.

        const administrator = await client.query(`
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
                AND r.role_name = 'Service Administrator'
            )
        `, [req.user.user_id]);

        if (administrator.rows.length === 0) {
            throw httpError(
                403,
                'You no longer have assignment permissions'
            );
        }


        // Lock the ticket against concurrent updates.

        const existing = await client.query(`
            SELECT
                t.*,
                t.updated_at::TEXT AS assignment_version
            FROM public.tickets t
            WHERE t.ticket_id = $1::BIGINT
            FOR UPDATE
        `, [req.params.id]);

        if (existing.rows.length === 0) {
            throw httpError(404, 'Ticket not found');
        }

        const oldTicket = existing.rows[0];


        if (
            oldTicket.assignment_version !==
            assignment_version
        ) {
            throw httpError(
                409,
                'This ticket has changed since you opened it. Refresh the ticket before proceeding.'
            );
        }

        if (
            TERMINAL_STATUSES.includes(
                oldTicket.status
            )
        ) {
            throw httpError(
                409,
                'Resolved, closed or cancelled tickets cannot be assigned'
            );
        }


        // Verify the selected department.

        const department = await client.query(`
            SELECT department_id
            FROM public.departments
            WHERE department_id = $1::INTEGER
            AND is_active = TRUE
            FOR SHARE
        `, [department_id]);

        if (department.rows.length === 0) {
            throw httpError(
                400,
                'Invalid or inactive department'
            );
        }


        // Verify that the technician is active,
        // belongs to the department and holds IT Personnel rights.

        const technician = await client.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name

            FROM public.users u

            WHERE u.user_id = $1::INTEGER
            AND u.department_id = $2::INTEGER
            AND u.is_active = TRUE

            AND EXISTS (
                SELECT 1
                FROM public.user_roles ur

                INNER JOIN public.roles r
                    ON ur.role_id = r.role_id

                WHERE ur.user_id = u.user_id
                AND r.role_name = 'IT Personnel'
            )
        `, [
            assigned_to,
            department_id
        ]);

        if (technician.rows.length === 0) {
            throw httpError(
                400,
                'The selected employee is not an active IT Personnel member of this department'
            );
        }


        const assignmentChanged =
            oldTicket.status === 'New' ||
            Number(oldTicket.department_id) !==
                Number(department_id) ||
            Number(oldTicket.assigned_to) !==
                Number(assigned_to);

        const classificationChanged =
            oldTicket.ticket_type !== ticket_type ||
            oldTicket.priority !== priority;

        if (!assignmentChanged && notes) {
            throw httpError(
                400,
                'Assignment notes require a new assignment or reassignment'
            );
        }

        if (
            !assignmentChanged &&
            !classificationChanged
        ) {
            await client.query('COMMIT');
            transactionStarted = false;

            return res.json({
                success: true,
                message: 'No changes were necessary',
                data: oldTicket
            });
        }


        const nextStatus = assignmentChanged
            ? 'Assigned'
            : oldTicket.status;


        // End the previous assignment when necessary.

        if (assignmentChanged) {

            await client.query(`
                UPDATE public.ticket_assignments
                SET ended_at = CURRENT_TIMESTAMP
                WHERE ticket_id = $1::BIGINT
                AND ended_at IS NULL
            `, [req.params.id]);

        }


        // Update classification and assignment together.

        const result = await client.query(`
            UPDATE public.tickets

            SET
                ticket_type = $1::VARCHAR,
                priority = $2::VARCHAR,
                department_id = $3::INTEGER,
                assigned_to = $4::INTEGER,
                status = $5::VARCHAR,

                assigned_at = CASE
                    WHEN $6::BOOLEAN
                    THEN CURRENT_TIMESTAMP
                    ELSE assigned_at
                END

            WHERE ticket_id = $7::BIGINT

            RETURNING *
        `, [
            ticket_type,
            priority,
            department_id,
            assigned_to,
            nextStatus,
            assignmentChanged,
            req.params.id
        ]);

        const ticket = result.rows[0];


        // Create the assignment history record.

        if (assignmentChanged) {

            await client.query(`
                INSERT INTO public.ticket_assignments (
                    ticket_id,
                    department_id,
                    assigned_to,
                    assigned_by,
                    assignment_notes
                )
                VALUES (
                    $1::BIGINT,
                    $2::INTEGER,
                    $3::INTEGER,
                    $4::INTEGER,
                    $5::TEXT
                )
            `, [
                ticket.ticket_id,
                department_id,
                assigned_to,
                req.user.user_id,
                notes || null
            ]);


            // Requester notification:
            // no department, priority or technician information.

            await queueTicketNotification(
                client,
                ticket,
                'Ticket Assigned',
                'Your ticket has been assigned for investigation by the IT Service Desk.'
            );


            // Assigned technician notification.

            await queueTicketNotification(
                client,
                ticket,
                'New IT Assignment',
                'A ticket has been assigned to you. Sign in and open My Assignments to review the details.',
                Number(assigned_to)
            );

        }


        // Record the administrative action.

        const auditAction = assignmentChanged
            ? oldTicket.assigned_to
                ? 'REASSIGN_TICKET'
                : 'ASSIGN_TICKET'
            : 'CLASSIFY_TICKET';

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
                $2::VARCHAR,
                'ticket',
                $3::BIGINT,
                $4::JSONB
            )
        `, [
            req.user.user_id,
            auditAction,
            ticket.ticket_id,
            JSON.stringify({
                old_values: {
                    ticket_type: oldTicket.ticket_type,
                    priority: oldTicket.priority,
                    department_id: oldTicket.department_id,
                    assigned_to: oldTicket.assigned_to,
                    status: oldTicket.status
                },
                new_values: {
                    ticket_type: ticket.ticket_type,
                    priority: ticket.priority,
                    department_id: ticket.department_id,
                    assigned_to: ticket.assigned_to,
                    status: ticket.status
                }
            })
        ]);

        await client.query('COMMIT');
        transactionStarted = false;

        return res.json({
            success: true,
            message: assignmentChanged
                ? 'Ticket classified and assigned successfully.'
                : 'Ticket classification updated successfully.',
            data: ticket
        });

    } catch (error) {

        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(
                    'Rollback failed:',
                    rollbackError.message
                );
            }
        }

        return handleError(res, error);

    } finally {

        if (client) {
            client.release();
        }

    }
}

module.exports = {
    getAssignmentOptions,
    assignTicket
};