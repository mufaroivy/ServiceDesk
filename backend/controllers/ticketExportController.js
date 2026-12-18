const { pool } = require('../config/db');
const { sendCsv } = require('../utils/csvExport');

async function exportTickets(req, res) {
    try {
        const role = req.user.role_name;

        const date = new Date()
            .toISOString()
            .slice(0, 10);

        let result;
        let columns;
        let filename;

        if (
            role === 'IT Department Manager' ||
            role === 'Head of IT'
        ) {
            result = await pool.query(`
                SELECT
                    department_name,
                    active_technicians,
                    total_tickets,
                    resolved_tickets,
                    outstanding_tickets,
                    flagged_tickets
                FROM public.vw_department_staff_summary
                ORDER BY department_name
            `);

            columns = [
                { key: 'department_name', label: 'Department' },
                { key: 'active_technicians', label: 'Active Technicians' },
                { key: 'total_tickets', label: 'Total Tickets' },
                { key: 'resolved_tickets', label: 'Resolved Tickets' },
                { key: 'outstanding_tickets', label: 'Outstanding Tickets' },
                { key: 'flagged_tickets', label: 'Flagged Tickets' }
            ];

            filename = `department-performance-${date}.csv`;

        } else {
            let where = '';
            const values = [];

            if (role === 'IT Personnel') {
                where = 'WHERE assigned_to = $1';
                values.push(req.user.user_id);

            } else if (role !== 'Service Administrator') {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied'
                });
            }

            result = await pool.query(`
                SELECT
                    reference_number,
                    title,
                    category_name,
                    ticket_type,
                    priority,
                    status,
                    department_name,
                    technician_name,
                    created_at,
                    assigned_at,
                    resolved_at,
                    duration_hours,
                    duration_classification
                FROM public.vw_ticket_performance
                ${where}
                ORDER BY created_at DESC
                LIMIT 10001
            `, values);

            if (result.rows.length > 10000) {
                return res.status(400).json({
                    success: false,
                    message: 'Report exceeds the maximum export size.'
                });
            }

            columns = [
                { key: 'reference_number', label: 'Ticket Number' },
                { key: 'title', label: 'Subject' },
                { key: 'category_name', label: 'Category' },
                { key: 'ticket_type', label: 'Ticket Type' },
                { key: 'priority', label: 'Priority' },
                { key: 'status', label: 'Status' },
                { key: 'department_name', label: 'Department' },
                { key: 'technician_name', label: 'Assigned To' },
                { key: 'created_at', label: 'Created At (UTC)' },
                { key: 'assigned_at', label: 'Assigned At (UTC)' },
                { key: 'resolved_at', label: 'Resolved At (UTC)' },
                { key: 'duration_hours', label: 'Duration (Hours)' },
                { key: 'duration_classification', label: 'Duration Classification' }
            ];

            filename = role === 'IT Personnel'
                ? `my-assigned-tickets-${date}.csv`
                : `all-service-desk-tickets-${date}.csv`;
        }

        await pool.query(`
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                details
            )
            VALUES (
                $1::integer,
                'EXPORT_TICKET_REPORT',
                'report',
                $2::jsonb
            )
        `, [
            req.user.user_id,
            JSON.stringify({
                active_role: role,
                record_count: result.rows.length
            })
        ]);

        return sendCsv(
            res,
            filename,
            columns,
            result.rows
        );

    } catch (error) {
        console.error('Ticket export error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to export ticket report'
        });
    }
}

module.exports = { exportTickets };