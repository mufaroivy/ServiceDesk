const { pool } = require('../config/db');

// Both populations use the same status definitions. No requester, colleague,
// ticket description or private note is included in the department aggregate.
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
        )
    )
`;

const DASHBOARD_SQL = `
    WITH actor AS (
        SELECT u.user_id, d.department_id, d.department_name
        FROM public.users u
        JOIN public.departments d ON d.department_id = u.department_id
        WHERE u.user_id = $1::INTEGER
          AND u.is_active = TRUE
          AND d.is_active = TRUE
          AND EXISTS (
              SELECT 1 FROM public.user_roles ur
              JOIN public.roles r ON r.role_id = ur.role_id
              WHERE ur.user_id = u.user_id AND r.role_name = 'IT Personnel'
          )
    ), scoped AS (
        SELECT t.ticket_id, t.reference_number, t.title, t.status, t.priority,
            t.created_at, t.resolved_at,
            (t.department_id = a.department_id) AS in_department,
            (t.assigned_to = a.user_id) AS mine,
            (t.status NOT IN ('Resolved', 'Closed', 'Cancelled')) AS outstanding,
            EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - t.created_at)) / 3600 AS age_hours,
            (t.created_at < CURRENT_TIMESTAMP - INTERVAL '168 hours') AS overdue,
            EXISTS (
                SELECT 1 FROM public.ticket_escalations e
                WHERE e.ticket_id = t.ticket_id AND e.status = 'Pending'
            ) AS escalation_pending
        FROM actor a
        JOIN public.tickets t
          ON t.department_id = a.department_id OR t.assigned_to = a.user_id
    ), department_tickets AS (
        SELECT * FROM scoped WHERE in_department
    ), personal_tickets AS (
        SELECT * FROM scoped WHERE mine
    ), recent AS (
        SELECT ticket_id, reference_number, title, status, priority, created_at,
            ROUND(age_hours, 1) AS age_hours,
            (overdue OR escalation_pending) AS flagged,
            CASE priority WHEN 'Critical' THEN 1 WHEN 'High' THEN 2
                WHEN 'Medium' THEN 3 WHEN 'Low' THEN 4 ELSE 5 END AS priority_order
        FROM personal_tickets
        WHERE outstanding
        ORDER BY flagged DESC, priority_order, created_at, ticket_id
        LIMIT 10
    )
    SELECT a.department_id, a.department_name,
        (SELECT COUNT(*) FROM public.users u
         WHERE u.department_id = a.department_id AND u.is_active = TRUE
           AND EXISTS (
               SELECT 1 FROM public.user_roles ur
               JOIN public.roles r ON r.role_id = ur.role_id
               WHERE ur.user_id = u.user_id AND r.role_name = 'IT Personnel'
           )
        )::INTEGER AS active_technicians,
        (${METRICS} FROM department_tickets) AS department,
        (${METRICS} FROM personal_tickets) AS personal,
        COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'ticket_id', r.ticket_id::TEXT,
                    'reference_number', r.reference_number,
                    'title', r.title,
                    'status', r.status,
                    'priority', r.priority,
                    'created_at', r.created_at,
                    'age_hours', r.age_hours,
                    'flagged', r.flagged
                ) ORDER BY r.flagged DESC, r.priority_order, r.created_at, r.ticket_id
            ) FROM recent r
        ), '[]'::jsonb) AS my_assignments,
        CURRENT_TIMESTAMP AS generated_at
    FROM actor a
`;

function isPersonnel(req) {
    return (req.user?.active_role || req.user?.role_name) === 'IT Personnel';
}

async function readDashboard(userId) {
    // Never take a department ID or target user ID from a URL or request body.
    const result = await pool.query(DASHBOARD_SQL, [userId]);
    return result.rows[0] || null;
}

function fail(res, error) {
    console.error('Department dashboard:', error.message);
    return res.status(500).json({
        success: false, message: 'Unable to load department performance.'
    });
}

async function getDepartmentDashboard(req, res) {
    if (!isPersonnel(req)) return res.status(403).json({
        success: false, message: 'IT Personnel access required.'
    });
    try {
        const data = await readDashboard(req.user.user_id);
        res.setHeader('Cache-Control', 'no-store');
        if (!data) return res.json({
            success: true, data: null,
            message: 'No active IT department is assigned to your account. Contact the Service Desk.'
        });
        return res.json({ success: true, data });
    } catch (error) {
        return fail(res, error);
    }
}

// CSV values are quoted and spreadsheet formulas are neutralised.
function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

async function exportDepartmentDashboard(req, res) {
    if (!isPersonnel(req)) return res.status(403).json({
        success: false, message: 'IT Personnel access required.'
    });
    try {
        const data = await readDashboard(req.user.user_id);
        if (!data) return res.status(403).json({
            success: false, message: 'No active IT department is assigned to your account.'
        });
        const d = data.department;
        const rows = [
            ['Department', 'Metric', 'Value'],
            [data.department_name, 'Active IT personnel', data.active_technicians],
            ...[
                ['Total tickets', d.total], ['Outstanding', d.outstanding],
                ['Resolved or closed', d.resolved], ['Cancelled', d.cancelled],
                ['Flagged (distinct outstanding tickets)', d.flagged],
                ['Over 7 days outstanding', d.overdue],
                ['Pending escalation (outstanding)', d.escalated],
                ['Outstanding: 0-4 hours', d.age_short],
                ['Outstanding: over 4-24 hours', d.age_medium],
                ['Outstanding: over 24-168 hours', d.age_long],
                ['Outstanding: over 168 hours', d.age_overdue],
                ['Resolution rate (%) excluding cancelled', d.resolution_rate],
                ['Average submission-to-resolution hours', d.average_resolution_hours],
                ['Generated at (UTC ISO)', new Date(data.generated_at).toISOString()]
            ].map(([label, value]) => [data.department_name, label, value])
        ];
        // Store the authenticated actor and department, not exported ticket data.
        await pool.query(`
            INSERT INTO public.audit_logs(user_id, action, entity_type, entity_id)
            VALUES ($1::INTEGER, 'EXPORT_DEPARTMENT_PERFORMANCE', 'department', $2::BIGINT)
        `, [req.user.user_id, data.department_id]);
        const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="department-performance.csv"');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(csv);
    } catch (error) {
        return fail(res, error);
    }
}

module.exports = { getDepartmentDashboard, exportDepartmentDashboard };
