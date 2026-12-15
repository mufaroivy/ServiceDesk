-- ============================================
-- Project: Service Desk
-- Script: 011_create_ticket_performance_view.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Calculate durations and escalation flags
-- ============================================

BEGIN;

-- Reusable duration classification function

CREATE OR REPLACE FUNCTION classify_ticket_duration(
    duration INTERVAL
)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
    SELECT CASE
        WHEN duration IS NULL THEN NULL
        WHEN duration <= INTERVAL '4 hours'
            THEN 'Short'
        WHEN duration <= INTERVAL '24 hours'
            THEN 'Medium'
        WHEN duration <= INTERVAL '168 hours'
            THEN 'Long'
        ELSE 'Flagged'
    END;
$$;


-- Ticket performance view

CREATE OR REPLACE VIEW vw_ticket_performance AS

WITH ticket_durations AS (

    SELECT
        t.*,

        COALESCE(
            t.resolved_at,
            CURRENT_TIMESTAMP
        ) - t.created_at AS elapsed_duration

    FROM tickets t
)

SELECT
    t.ticket_id,
    t.reference_number,
    t.ticket_type,
    t.title,
    t.priority,
    t.status,

    CONCAT(
        u.first_name, ' ', u.last_name
    ) AS requester_name,

    c.category_name,

    t.department_id,
    d.department_name,

    t.assigned_to,

    CASE
        WHEN tech.user_id IS NOT NULL THEN
            CONCAT(
                tech.first_name,
                ' ',
                tech.last_name
            )
        ELSE NULL
    END AS technician_name,

    t.created_at,
    t.assigned_at,
    t.first_response_at,
    t.resolved_at,
    t.closed_at,

    CASE
        WHEN t.status = 'Cancelled' THEN NULL
        ELSE ROUND(
            EXTRACT(
                EPOCH FROM t.elapsed_duration
            ) / 3600,
            2
        )
    END AS duration_hours,

    CASE
        WHEN t.status = 'Cancelled' THEN NULL
        ELSE classify_ticket_duration(
            t.elapsed_duration
        )
    END AS duration_classification,

    CASE
        WHEN t.status NOT IN (
            'Resolved',
            'Closed',
            'Cancelled'
        )
        AND CURRENT_TIMESTAMP - t.created_at
            > INTERVAL '168 hours'
        THEN TRUE
        ELSE FALSE
    END AS requires_escalation

FROM ticket_durations t

INNER JOIN users u
    ON t.requester_id = u.user_id

INNER JOIN categories c
    ON t.category_id = c.category_id

LEFT JOIN departments d
    ON t.department_id = d.department_id

LEFT JOIN users tech
    ON t.assigned_to = tech.user_id;

COMMIT;
