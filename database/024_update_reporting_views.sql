BEGIN;


-- ==========================================
-- 1. SERVICE DESK QUEUE
-- ==========================================

CREATE OR REPLACE VIEW public.vw_service_desk_queue AS

SELECT
    p.*,
    t.description,
    t.requester_id,
    t.category_id

FROM public.vw_ticket_performance p

INNER JOIN public.tickets t
    ON p.ticket_id = t.ticket_id

WHERE t.status NOT IN (
    'Resolved',
    'Closed',
    'Cancelled'
)
AND (
    t.ticket_type IS NULL
    OR t.priority IS NULL
    OR t.department_id IS NULL
    OR t.assigned_to IS NULL
);



-- ==========================================
-- 2. DEPARTMENT STAFF AND PERFORMANCE
-- ==========================================

CREATE OR REPLACE VIEW
public.vw_department_staff_summary AS

WITH department_staff AS (

    SELECT
        u.department_id,
        COUNT(DISTINCT u.user_id) AS active_technicians

    FROM public.users u

    INNER JOIN public.user_roles ur
        ON u.user_id = ur.user_id

    INNER JOIN public.roles r
        ON ur.role_id = r.role_id

    WHERE u.is_active = TRUE
    AND r.role_name = 'IT Personnel'

    GROUP BY u.department_id

)

SELECT
    p.*,
    COALESCE(
        s.active_technicians, 0
    ) AS active_technicians

FROM public.vw_department_performance p

LEFT JOIN department_staff s
    ON p.department_id = s.department_id;



-- ==========================================
-- 3. INDIVIDUAL TECHNICIAN PERFORMANCE
-- ==========================================

CREATE OR REPLACE VIEW
public.vw_technician_performance AS

SELECT
    u.user_id AS technician_id,

    CONCAT(
        u.first_name, ' ', u.last_name
    ) AS technician_name,

    u.department_id,
    d.department_name,
    u.is_active,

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
        WHERE t.status = 'In Progress'
    ) AS in_progress_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.status = 'Pending'
    ) AS pending_tickets,

    COUNT(t.ticket_id) FILTER (
        WHERE t.requires_escalation = TRUE
    ) AS flagged_tickets,

    ROUND(
        AVG(t.duration_hours) FILTER (
            WHERE t.status IN ('Resolved', 'Closed')
        ),
        2
    ) AS average_resolution_hours,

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

FROM public.users u

LEFT JOIN public.departments d
    ON u.department_id = d.department_id

LEFT JOIN public.vw_ticket_performance t
    ON u.user_id = t.assigned_to

WHERE EXISTS (
    SELECT 1
    FROM public.user_roles ur

    INNER JOIN public.roles r
        ON ur.role_id = r.role_id

    WHERE ur.user_id = u.user_id
    AND r.role_name = 'IT Personnel'
)

GROUP BY
    u.user_id,
    u.first_name,
    u.last_name,
    u.department_id,
    d.department_name,
    u.is_active;


COMMIT;