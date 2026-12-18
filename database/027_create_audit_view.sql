BEGIN;

CREATE OR REPLACE VIEW public.vw_audit_trail AS

SELECT
    a.log_id,
    a.user_id,

    CASE
        WHEN actor.user_id IS NOT NULL THEN
            CONCAT(actor.first_name, ' ', actor.last_name)
        ELSE 'System / Unauthenticated'
    END AS performed_by,

    actor.email AS actor_email,
    actor.employee_number AS actor_employee_number,

    a.action,
    a.entity_type,
    a.entity_id,

    CASE
        WHEN target.user_id IS NOT NULL THEN
            CONCAT(target.first_name, ' ', target.last_name)
        ELSE NULL
    END AS affected_user,

    target.employee_number AS affected_employee_number,

    t.reference_number AS ticket_reference,

    a.details,
    a.created_at

FROM public.audit_logs a

LEFT JOIN public.users actor
    ON a.user_id = actor.user_id

LEFT JOIN public.users target
    ON a.entity_id = target.user_id
    AND a.entity_type IN ('users', 'user_roles')

LEFT JOIN public.tickets t
    ON a.entity_id = t.ticket_id
    AND a.entity_type IN ('ticket', 'tickets');


GRANT SELECT
ON public.vw_audit_trail
TO service_desk_app;

COMMIT;