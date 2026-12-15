-- ============================================
-- Project: Service Desk
-- Purpose: Calculate departmental performance
-- ============================================

CREATE OR REPLACE VIEW vw_department_performance AS

SELECT
    d.department_id,
    d.department_name,
    d.is_active,

    COUNT(t.ticket_id) AS total_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status IN ('Resolved', 'Closed')
    ) AS resolved_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status NOT IN (
            'Resolved', 'Closed', 'Cancelled'
        )
    ) AS outstanding_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status = 'Cancelled'
    ) AS cancelled_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.requires_escalation = TRUE
    ) AS flagged_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status IN ('Resolved', 'Closed')
        AND t.duration_classification = 'Short'
    ) AS short_resolutions,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status IN ('Resolved', 'Closed')
        AND t.duration_classification = 'Medium'
    ) AS medium_resolutions,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status IN ('Resolved', 'Closed')
        AND t.duration_classification = 'Long'
    ) AS long_resolutions,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status IN ('Resolved', 'Closed')
        AND t.duration_classification = 'Flagged'
    ) AS flagged_resolutions,

    ROUND(
        AVG(t.duration_hours) FILTER (
            WHERE t.status IN ('Resolved', 'Closed')
        ),
        2
    ) AS average_resolution_hours,

    ROUND(
        AVG(
            EXTRACT(EPOCH FROM (
                t.first_response_at - t.created_at
            )) / 3600
        ) FILTER (
            WHERE t.first_response_at IS NOT NULL
            AND t.status <> 'Cancelled'
        ),
        2
    ) AS average_response_hours,

    COALESCE(
        ROUND(
            100.0 *
            COUNT(t.ticket_id) FILTER (
                WHERE t.status IN ('Resolved', 'Closed')
            )
            /
            NULLIF(
                COUNT(t.ticket_id) FILTER (
                    WHERE t.status <> 'Cancelled'
                ),
                0
            ),
            2
        ),
        0
    ) AS resolution_rate

FROM departments d

LEFT JOIN vw_ticket_performance t
    ON d.department_id = t.department_id

GROUP BY
    d.department_id,
    d.department_name,
    d.is_active;
