BEGIN;

-- Create a reusable audit logging function
CREATE OR REPLACE FUNCTION public.audit_entity_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    actor_id INTEGER;
    affected_id BIGINT;
    old_values JSONB;
    new_values JSONB;
BEGIN

    -- Identify the authenticated user performing the action
    actor_id := NULLIF(
        current_setting('app.user_id', TRUE),
        ''
    )::INTEGER;


    -- AUDIT TICKET CHANGES
    IF TG_TABLE_NAME = 'tickets' THEN

        affected_id := NEW.ticket_id;

        IF TG_OP = 'UPDATE' THEN

            old_values := jsonb_build_object(
                'reference_number', OLD.reference_number,
                'ticket_type', OLD.ticket_type,
                'priority', OLD.priority,
                'status', OLD.status,
                'department_id', OLD.department_id,
                'assigned_to', OLD.assigned_to
            );

        END IF;

        new_values := jsonb_build_object(
            'reference_number', NEW.reference_number,
            'ticket_type', NEW.ticket_type,
            'priority', NEW.priority,
            'status', NEW.status,
            'department_id', NEW.department_id,
            'assigned_to', NEW.assigned_to
        );


    -- AUDIT ROLE ASSIGNMENTS AND REMOVALS
    ELSIF TG_TABLE_NAME = 'user_roles' THEN

        IF TG_OP = 'INSERT' THEN

            affected_id := NEW.user_id;

            new_values := jsonb_build_object(
                'role_id', NEW.role_id,
                'granted_by', NEW.granted_by,
                'granted_at', NEW.granted_at
            );

        ELSIF TG_OP = 'DELETE' THEN

            affected_id := OLD.user_id;

            old_values := jsonb_build_object(
                'role_id', OLD.role_id,
                'granted_by', OLD.granted_by,
                'granted_at', OLD.granted_at
            );

        END IF;


    -- AUDIT USER ACCOUNT CHANGES
    ELSIF TG_TABLE_NAME = 'users' THEN

        affected_id := NEW.user_id;

        IF TG_OP = 'UPDATE' THEN

            old_values := jsonb_build_object(
                'department_id', OLD.department_id,
                'is_active', OLD.is_active,
                'email_notifications_enabled',
                OLD.email_notifications_enabled
            );

        END IF;

        new_values := jsonb_build_object(
            'department_id', NEW.department_id,
            'is_active', NEW.is_active,
            'email_notifications_enabled',
            NEW.email_notifications_enabled
        );

    END IF;


    -- Do not record updates where tracked values did not change
    IF TG_OP = 'UPDATE'
        AND old_values IS NOT DISTINCT FROM new_values
    THEN
        RETURN NULL;
    END IF;


    -- Insert the audit record
    INSERT INTO public.audit_logs (
        user_id,
        action,
        entity_type,
        entity_id,
        details
    )
    VALUES (
        actor_id,
        LOWER(TG_TABLE_NAME || '.' || TG_OP),
        TG_TABLE_NAME,
        affected_id,
        jsonb_build_object(
            'old_values', old_values,
            'new_values', new_values
        )
    );

    RETURN NULL;

END;
$$;


-- Automatically audit ticket creation and updates
CREATE TRIGGER trg_audit_tickets
AFTER INSERT OR UPDATE OF
    ticket_type,
    priority,
    status,
    department_id,
    assigned_to
ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.audit_entity_changes();


-- Automatically audit role assignments and removals
CREATE TRIGGER trg_audit_user_roles
AFTER INSERT OR DELETE
ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.audit_entity_changes();


-- Automatically audit account changes
CREATE TRIGGER trg_audit_users
AFTER INSERT OR UPDATE OF
    department_id,
    is_active,
    email_notifications_enabled
ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.audit_entity_changes();


-- Improve audit history searches
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
ON public.audit_logs (
    entity_type,
    entity_id
);


-- Improve searches by responsible user
CREATE INDEX IF NOT EXISTS idx_audit_logs_user
ON public.audit_logs (user_id);


-- Prevent normal application access from modifying audit history
REVOKE UPDATE, DELETE, TRUNCATE
ON public.audit_logs
FROM service_desk_app, PUBLIC;

GRANT SELECT, INSERT
ON public.audit_logs
TO service_desk_app;


COMMIT;