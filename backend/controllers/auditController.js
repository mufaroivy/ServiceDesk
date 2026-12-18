const { pool } = require('../config/db');
const { sendCsv } = require('../utils/csvExport');

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 10000;

function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(value + 'T00:00:00Z');

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function buildFilters(query) {
    const conditions = [];
    const values = [];

    const search = String(query.search || '').trim();
    const action = String(query.action || '').trim();
    const entity = String(query.entity || '').trim();
    const from = String(query.from || '').trim();
    const to = String(query.to || '').trim();

    if (
        (from && !isValidDate(from)) ||
        (to && !isValidDate(to)) ||
        (from && to && from > to)
    ) {
        const error = new Error('Invalid date range');
        error.status = 400;
        throw error;
    }

    if (search) {
        values.push(`%${search}%`);

        conditions.push(`
            CONCAT_WS(
                ' ',
                performed_by,
                actor_email,
                actor_employee_number,
                action,
                entity_type,
                entity_id,
                ticket_reference,
                to_jsonb(v)->>'affected_user',
                to_jsonb(v)->>'affected_user_name'
            ) ILIKE $${values.length}
        `);
    }

    if (action) {
        values.push(action);

        conditions.push(
            `action = $${values.length}`
        );
    }

    if (entity) {
        values.push(entity);

        conditions.push(
            `entity_type = $${values.length}`
        );
    }

    if (from) {
        values.push(from);

        conditions.push(`
            created_at >= (
                $${values.length}::date::timestamp
                AT TIME ZONE 'Africa/Harare'
            )
        `);
    }

    if (to) {
        values.push(to);

        conditions.push(`
            created_at < (
                ($${values.length}::date + 1)::timestamp
                AT TIME ZONE 'Africa/Harare'
            )
        `);
    }

    return {
        where: conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '',
        values
    };
}

// Only expose approved audit detail fields.
const allowedDetailFields = new Set([
    'old_values',
    'new_values',
    'previous_status',
    'new_status',
    'old_status',
    'status',
    'active_role',
    'previous_role',
    'role_name',
    'role_id',
    'granted_by',
    'granted_at',
    'user_id',
    'department_id',
    'assigned_to',
    'assigned_by',
    'ticket_id',
    'reference_number',
    'ticket_type',
    'category_id',
    'priority',
    'first_name',
    'last_name',
    'email',
    'employee_number',
    'phone_number',
    'is_active',
    'email_notifications_enabled',
    'created_at',
    'updated_at',
    'resolved_at',
    'closed_at',
    'assigned_at',
    'changed_fields',
    'record_count'
]);

function safeDetails(value) {
    if (Array.isArray(value)) {
        return value.map(safeDetails);
    }

    if (value && typeof value === 'object') {
        const clean = {};

        for (const [key, item] of Object.entries(value)) {
            if (allowedDetailFields.has(key)) {
                clean[key] = safeDetails(item);
            }
        }

        return clean;
    }

    return value;
}

function cleanAuditRow(row) {
    return {
        log_id: row.log_id,
        user_id: row.user_id,
        performed_by: row.performed_by,
        actor_email: row.actor_email,
        actor_employee_number: row.actor_employee_number,
        action: row.action,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        affected_user:
            row.affected_user ||
            row.affected_user_name ||
            null,
        ticket_reference: row.ticket_reference,
        details: safeDetails(row.details),
        created_at: row.created_at
    };
}

async function getAuditLogs(req, res) {
    try {
        const { where, values } = buildFilters(req.query);

        const page = Math.max(
            1,
            Math.min(
                100000,
                parseInt(req.query.page, 10) || 1
            )
        );

        const offset = (page - 1) * PAGE_SIZE;

        const result = await pool.query(`
            SELECT v.*
            FROM public.vw_audit_trail v
            ${where}
            ORDER BY created_at DESC, log_id DESC
            LIMIT $${values.length + 1}
            OFFSET $${values.length + 2}
        `, [...values, PAGE_SIZE + 1, offset]);

        const count = await pool.query(`
            SELECT COUNT(*)::integer AS total
            FROM public.vw_audit_trail v
            ${where}
        `, values);

        const actions = await pool.query(`
            SELECT DISTINCT action
            FROM public.audit_logs
            ORDER BY action
        `);

        const entities = await pool.query(`
            SELECT DISTINCT entity_type
            FROM public.audit_logs
            ORDER BY entity_type
        `);

        return res.json({
            success: true,
            logs: result.rows
                .slice(0, PAGE_SIZE)
                .map(cleanAuditRow),
            page,
            total: count.rows[0].total,
            hasMore: result.rows.length > PAGE_SIZE,
            filters: {
                actions: actions.rows.map(row => row.action),
                entities: entities.rows.map(row => row.entity_type)
            }
        });

    } catch (error) {
        console.error('Audit trail error:', error.message);

        return res.status(error.status || 500).json({
            success: false,
            message: error.status
                ? error.message
                : 'Failed to retrieve audit trail'
        });
    }
}

async function downloadAuditLogs(req, res) {
    try {
        const { where, values } = buildFilters(req.query);

        const result = await pool.query(`
            SELECT v.*
            FROM public.vw_audit_trail v
            ${where}
            ORDER BY created_at DESC, log_id DESC
            LIMIT $${values.length + 1}
        `, [...values, EXPORT_LIMIT + 1]);

        if (result.rows.length > EXPORT_LIMIT) {
            return res.status(400).json({
                success: false,
                message: 'Too many records. Select a smaller date range.'
            });
        }

        const rows = result.rows.map(cleanAuditRow);

        await pool.query(`
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                details
            )
            VALUES (
                $1::integer,
                'EXPORT_AUDIT_TRAIL',
                'report',
                $2::jsonb
            )
        `, [
            req.user.user_id,
            JSON.stringify({
                record_count: rows.length,
                active_role: req.user.role_name
            })
        ]);

        const columns = [
            { key: 'log_id', label: 'Log ID' },
            { key: 'performed_by', label: 'Performed By' },
            { key: 'actor_email', label: 'Email' },
            { key: 'actor_employee_number', label: 'Employee Number' },
            { key: 'action', label: 'Action' },
            { key: 'entity_type', label: 'Entity Type' },
            { key: 'entity_id', label: 'Entity ID' },
            { key: 'affected_user', label: 'Affected User' },
            { key: 'ticket_reference', label: 'Ticket Reference' },
            { key: 'details', label: 'Details' },
            { key: 'created_at', label: 'Date and Time (UTC)' }
        ];

        const date = new Date().toISOString().slice(0, 10);

        return sendCsv(
            res,
            `audit-trail-${date}.csv`,
            columns,
            rows
        );

    } catch (error) {
        console.error('Audit export error:', error.message);

        return res.status(error.status || 500).json({
            success: false,
            message: error.status
                ? error.message
                : 'Failed to download audit trail'
        });
    }
}

module.exports = {
    getAuditLogs,
    downloadAuditLogs
};