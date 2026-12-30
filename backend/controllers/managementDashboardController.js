const { pool } = require('../config/db');

const REPORT_ROLES = ['IT Department Manager', 'Head of IT', 'Service Administrator'];

// Identical core counts to Stage 27; additional resolved duration buckets and first response.
const METRICS = `
    SELECT jsonb_build_object(
        'total', COUNT(*),
        'outstanding', COUNT(*) FILTER (WHERE outstanding),
        'resolved', COUNT(*) FILTER (WHERE status IN ('Resolved', 'Closed')),
        'cancelled', COUNT(*) FILTER (WHERE status = 'Cancelled'),
        'flagged', COUNT(*) FILTER (WHERE outstanding AND (overdue OR escalation_pending)),
        'overdue', COUNT(*) FILTER (WHERE outstanding AND overdue),
        'escalated', COUNT(*) FILTER (WHERE outstanding AND escalation_pending),
        'new', COUNT(*) FILTER (WHERE status = 'New'),
        'assigned', COUNT(*) FILTER (WHERE status = 'Assigned'),
        'in_progress', COUNT(*) FILTER (WHERE status = 'In Progress'),
        'pending', COUNT(*) FILTER (WHERE status = 'Pending'),
        'reopened', COUNT(*) FILTER (WHERE status = 'Reopened'),
        'resolved_status', COUNT(*) FILTER (WHERE status = 'Resolved'),
        'closed', COUNT(*) FILTER (WHERE status = 'Closed'),
        'age_short', COUNT(*) FILTER (WHERE outstanding AND age_hours <= 4),
        'age_medium', COUNT(*) FILTER (WHERE outstanding AND age_hours > 4 AND age_hours <= 24),
        'age_long', COUNT(*) FILTER (WHERE outstanding AND age_hours > 24 AND age_hours <= 168),
        'age_overdue', COUNT(*) FILTER (WHERE outstanding AND age_hours > 168),
        'average_resolution_hours', ROUND(AVG(
            EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600
        ) FILTER (WHERE status IN ('Resolved', 'Closed') AND resolved_at IS NOT NULL), 1),
        'resolution_rate', ROUND(
            100.0 * COUNT(*) FILTER (WHERE status IN ('Resolved', 'Closed')) /
            NULLIF(COUNT(*) FILTER (WHERE status <> 'Cancelled'), 0), 1
        ),
        'resolved_with_time', COUNT(*) FILTER (WHERE status IN ('Resolved','Closed') AND resolution_hours IS NOT NULL),
        'resolved_short', COUNT(*) FILTER (WHERE status IN ('Resolved','Closed') AND resolution_hours <= 4),
        'resolved_medium', COUNT(*) FILTER (WHERE status IN ('Resolved','Closed') AND resolution_hours > 4 AND resolution_hours <= 24),
        'resolved_long', COUNT(*) FILTER (WHERE status IN ('Resolved','Closed') AND resolution_hours > 24 AND resolution_hours <= 168),
        'resolved_overdue', COUNT(*) FILTER (WHERE status IN ('Resolved','Closed') AND resolution_hours > 168),
        'first_response_count', COUNT(*) FILTER (WHERE first_response_hours IS NOT NULL),
        'average_first_response_hours', ROUND(AVG(first_response_hours),1),
        'unresponded_outstanding', COUNT(*) FILTER (WHERE outstanding AND first_response_hours IS NULL),
        'unassigned_department', COUNT(*) FILTER (WHERE department_id IS NULL),
        'unassigned_outstanding', COUNT(*) FILTER (WHERE outstanding AND assigned_to IS NULL),
        'new_queue', COUNT(*) FILTER (WHERE status = 'New' AND department_id IS NULL)
    )
`;

const MANAGEMENT_SQL = `
    WITH actor AS (
        SELECT u.user_id FROM public.users u
        WHERE u.user_id = $1::INTEGER AND u.is_active = TRUE
            AND EXISTS (
                SELECT 1 FROM public.user_roles ur
                JOIN public.roles r ON r.role_id = ur.role_id
                WHERE ur.user_id = u.user_id AND r.role_name = $2::TEXT
            )
    ), scoped AS (
        SELECT t.department_id, t.assigned_to, t.status, t.created_at, t.resolved_at,
            t.status NOT IN ('Resolved','Closed','Cancelled') AS outstanding,
            EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - t.created_at)) / 3600 AS age_hours,
            t.created_at < CURRENT_TIMESTAMP - INTERVAL '168 hours' AS overdue,
            CASE WHEN t.resolved_at >= t.created_at
                THEN EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600 END AS resolution_hours,
            CASE WHEN t.first_response_at >= t.created_at
                THEN EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) / 3600 END AS first_response_hours,
            EXISTS (
                SELECT 1 FROM public.ticket_escalations e
                WHERE e.ticket_id = t.ticket_id AND e.status = 'Pending'
            ) AS escalation_pending
        FROM public.tickets t CROSS JOIN actor
        WHERE ($3::INTEGER IS NULL OR t.department_id = $3::INTEGER)
          AND ($4::DATE IS NULL OR t.created_at >= ($4::DATE::TIMESTAMP AT TIME ZONE 'Africa/Harare'))
          AND ($5::DATE IS NULL OR t.created_at < (($5::DATE + 1)::TIMESTAMP AT TIME ZONE 'Africa/Harare'))
    ), staff_base AS (
        SELECT u.user_id, u.department_id, d.department_name,
            CONCAT_WS(' ', u.first_name, u.last_name) AS technician_name,
            u.is_active AND EXISTS (
                SELECT 1 FROM public.user_roles ur
                JOIN public.roles r ON r.role_id = ur.role_id
                WHERE ur.user_id = u.user_id AND r.role_name = 'IT Personnel'
            ) AS active_it
        FROM public.users u
        LEFT JOIN public.departments d ON d.department_id = u.department_id
        CROSS JOIN actor
    ), staff AS (
        SELECT * FROM staff_base b
        WHERE (b.active_it AND ($3::INTEGER IS NULL OR b.department_id = $3::INTEGER))
            OR EXISTS (SELECT 1 FROM scoped s WHERE s.assigned_to = b.user_id)
    ), department_rows AS (
        SELECT d.department_id, d.department_name, d.is_active,
            (SELECT COUNT(*) FROM staff_base b
             WHERE b.department_id = d.department_id AND b.active_it)::INTEGER AS active_technicians,
            (${METRICS} FROM scoped s WHERE s.department_id = d.department_id) AS metrics
        FROM public.departments d
        WHERE $3::INTEGER IS NULL OR d.department_id = $3::INTEGER
    ), technician_rows AS (
        SELECT b.user_id, b.technician_name, b.department_id,
            b.department_name, b.active_it,
            (${METRICS} FROM scoped s WHERE s.assigned_to = b.user_id) AS metrics
        FROM staff b
    )
    SELECT
        ($3::INTEGER IS NULL OR EXISTS (
            SELECT 1 FROM public.departments d WHERE d.department_id = $3::INTEGER
        )) AS valid_department,
        (${METRICS} FROM scoped) AS overall,
        (SELECT COUNT(*) FROM staff_base b
         WHERE b.active_it AND ($3::INTEGER IS NULL OR b.department_id = $3::INTEGER)
        )::INTEGER AS active_technicians,
        COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.department_name)
            FROM department_rows d), '[]'::jsonb) AS departments,
        COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.department_name NULLS LAST, t.technician_name, t.user_id)
            FROM technician_rows t), '[]'::jsonb) AS technicians,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
            'department_id', d.department_id, 'department_name', d.department_name,
            'is_active', d.is_active) ORDER BY d.department_name)
            FROM public.departments d), '[]'::jsonb) AS department_options,
        CURRENT_TIMESTAMP AS generated_at
    FROM actor
`;

function role(req) {
    return req.user?.active_role || req.user?.role_name;
}

function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function validDate(value, label) {
    if (value === undefined || value === '') return null;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.slice(0,4) < '1900' || value.slice(0,4) > '9998') {
        throw httpError(400, label + ' must be a valid date.');
    }
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) {
        throw httpError(400, label + ' must be a valid calendar date.');
    }
    return value;
}

function filters(query = {}) {
    const from = validDate(query.from, 'From date');
    const to = validDate(query.to, 'To date');
    if (from && to && from > to) throw httpError(400, 'From date must not be after To date.');
    let departmentId = null;
    if (query.department_id !== undefined && query.department_id !== '') {
        if (typeof query.department_id !== 'string' || !/^[1-9]\d{0,9}$/.test(query.department_id) ||
            Number(query.department_id) > 2147483647) {
            throw httpError(400, 'Invalid department filter.');
        }
        departmentId = Number(query.department_id);
    }
    return { department_id: departmentId, from, to };
}

async function readReport(req) {
    if (!REPORT_ROLES.includes(role(req))) throw httpError(403, 'Management reporting access required.');
    const f = filters(req.query);
    const result = await pool.query(MANAGEMENT_SQL, [
        req.user.user_id, role(req), f.department_id, f.from, f.to
    ]);
    const data = result.rows[0];
    if (!data) throw httpError(403, 'Your reporting role is no longer active.');
    if (!data.valid_department) throw httpError(400, 'The selected department does not exist.');
    const { valid_department, ...report } = data;
    return { ...report, filters: f };
}

function fail(res, error) {
    if (!error.status) console.error('Management dashboard:', error.message);
    return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : 'Unable to load management performance.'
    });
}

async function getManagementDashboard(req, res) {
    try {
        const data = await readReport(req);
        res.setHeader('Cache-Control', 'no-store');
        return res.json({ success: true, data });
    } catch (error) {
        return fail(res, error);
    }
}

function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

const PERFORMANCE_COLUMNS = [
    ['Total tickets','total'], ['Outstanding','outstanding'], ['Resolved / closed','resolved'],
    ['Cancelled','cancelled'], ['Flagged','flagged'], ['Overdue outstanding','overdue'],
    ['New','new'], ['Assigned','assigned'], ['In progress','in_progress'],
    ['Pending','pending'], ['Reopened','reopened'], ['Resolved status','resolved_status'], ['Closed status','closed'],
    ['Tickets without department','unassigned_department'], ['New intake queue','new_queue'],
    ['Outstanding without technician','unassigned_outstanding'],
    ['Pending escalation (outstanding)','escalated'], ['Resolution rate (%)','resolution_rate'],
    ['Average resolution hours','average_resolution_hours'], ['Average first response hours','average_first_response_hours'],
    ['Tickets with recorded first response','first_response_count'],
    ['Outstanding without recorded first response','unresponded_outstanding']
];
const SLA_COLUMNS = [
    ['Total outstanding','outstanding'], ['Total resolved or closed','resolved'],
    ['Outstanding 0-4 hours','age_short'], ['Outstanding >4-24 hours','age_medium'],
    ['Outstanding >24-168 hours','age_long'], ['Outstanding >168 hours','age_overdue'],
    ['Resolved 0-4 hours','resolved_short'], ['Resolved >4-24 hours','resolved_medium'],
    ['Resolved >24-168 hours','resolved_long'], ['Resolved >168 hours','resolved_overdue'],
    ['Resolved with recorded time','resolved_with_time'], ['Overdue outstanding','overdue'],
    ['Pending escalation (outstanding)','escalated'], ['Distinct flagged outstanding','flagged'],
    ['Average resolution hours','average_resolution_hours'],
    ['Average first response hours','average_first_response_hours'],
    ['Tickets with recorded first response','first_response_count']
];

function reportRows(data, kind) {
    const stamp = new Date(data.generated_at).toISOString();
    const metaHeaders = ['Submitted from (Harare)','Submitted through (Harare)','Generated at UTC'];
    const meta = [data.filters.from || 'All dates',data.filters.to || 'All dates',stamp];
    const metrics = kind === 'sla' ? SLA_COLUMNS : PERFORMANCE_COLUMNS;
    const heading = metrics.map(([label]) => label);
    const values = row => metrics.map(([, key]) => row[key]);
    if (kind === 'technicians') {
        return [
            ['Technician','Current department','Active IT personnel', ...heading,...metaHeaders],
            ...data.technicians.map(t => [
                t.technician_name, t.department_name || 'No department', t.active_it ? 'Yes' : 'No',
                ...values(t.metrics), ...meta
            ])
        ];
    }
    return [
        ['Scope','Department','Active IT personnel',...heading,...metaHeaders],
        ['Overall', data.filters.department_id ? (data.departments[0]?.department_name || 'Selected department') : 'All departments and intake queue',
            data.active_technicians, ...values(data.overall),...meta],
        ...data.departments.map(d=>['Department',d.department_name,d.active_technicians,...values(d.metrics),...meta])
    ];
}

async function exportManagementDashboard(req, res) {
    try {
        const kind = req.query.report || 'departments';
        if (!['departments','technicians','sla'].includes(kind)) throw httpError(400, 'Invalid report type.');
        const data = await readReport(req);
        const action = {
            departments:'EXPORT_MANAGEMENT_DEPARTMENTS',
            technicians:'EXPORT_MANAGEMENT_TECHNICIANS',
            sla:'EXPORT_MANAGEMENT_SLA'
        }[kind];
        await pool.query(`
            INSERT INTO public.audit_logs(user_id,action,entity_type,entity_id,details)
            VALUES ($1::INTEGER,$2::VARCHAR,'department_report',$3::BIGINT,$4::JSONB)
        `, [req.user.user_id, action, data.filters.department_id,
            JSON.stringify({ from: data.filters.from, to: data.filters.to, report: kind })]);
        const csv = '\uFEFF' + reportRows(data,kind).map(row=>row.map(csvCell).join(',')).join('\r\n');
        res.setHeader('Content-Type','text/csv; charset=utf-8');
        res.setHeader('Content-Disposition','attachment; filename="management-' + kind + '.csv"');
        res.setHeader('Cache-Control','no-store');
        return res.send(csv);
    } catch (error) {
        return fail(res,error);
    }
}

module.exports = { getManagementDashboard, exportManagementDashboard };
