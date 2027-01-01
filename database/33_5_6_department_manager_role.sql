-- Stage 33.5.6: Require a valid department for both department-scoped roles.
-- Apply using the database owner on the local test database first, then the
-- online Neon neondb production branch. Re-running is safe. Existing grants
-- and user records are preserved; re-grant the role to allocate a department.
BEGIN;

-- Require the existing function: CREATE OR REPLACE must not silently create
-- a new function with default privileges if the wrong database is selected.
DO $guard$
BEGIN
    IF to_regprocedure('public.manage_user_role(integer,text,integer,text,text,integer)') IS NULL THEN
        RAISE EXCEPTION 'Existing role management function not found; check the database';
    END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.manage_user_role(p_actor_id integer, p_active_role text, p_target_id integer, p_role_name text, p_action text, p_department_id integer DEFAULT NULL::integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$

DECLARE
    v_role_id INTEGER;
    v_target_department INTEGER;
    v_target_active BOOLEAN;

BEGIN

    -- Validate requested action.

    IF p_action IS NULL
        OR p_action NOT IN ('grant', 'revoke') THEN

        RAISE EXCEPTION 'Invalid role management action'
            USING ERRCODE = '22023';

    END IF;


    -- Lock the relevant user accounts.

    PERFORM u.user_id
    FROM public.users u
    WHERE u.user_id IN (p_actor_id, p_target_id)
    ORDER BY u.user_id
    FOR UPDATE;


    -- Verify the administrator's account.

    IF NOT EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.user_id = p_actor_id
        AND u.is_active = TRUE
    ) THEN

        RAISE EXCEPTION 'Administrator account unavailable'
            USING ERRCODE = '42501';

    END IF;


    -- Verify that the administrator actually holds
    -- the selected active role.

    IF NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        INNER JOIN public.roles r
            ON ur.role_id = r.role_id
        WHERE ur.user_id = p_actor_id
        AND r.role_name = p_active_role
    ) THEN

        RAISE EXCEPTION 'Active role is not authorised'
            USING ERRCODE = '42501';

    END IF;


    -- Enforce the permission hierarchy.

    IF p_active_role = 'Super Administrator' THEN

        IF p_role_name IS NULL OR p_role_name NOT IN (
            'Service Administrator',
            'IT Personnel',
            'IT Department Manager',
            'Head of IT'
        ) THEN

            RAISE EXCEPTION 'This role cannot be modified'
                USING ERRCODE = '42501';

        END IF;

    ELSIF p_active_role = 'Service Administrator' THEN

        IF p_role_name IS DISTINCT FROM 'IT Personnel' THEN

            RAISE EXCEPTION
                'Service Administrators can only manage IT Personnel rights'
                USING ERRCODE = '42501';

        END IF;

        -- Prevent Service Administrators from
        -- modifying other privileged accounts.

        IF EXISTS (
            SELECT 1
            FROM public.user_roles ur
            INNER JOIN public.roles r
                ON ur.role_id = r.role_id
            WHERE ur.user_id = p_target_id
            AND r.role_name IN (
                'Super Administrator',
                'Service Administrator',
                'IT Department Manager',
                'Head of IT'
            )
        ) THEN

            RAISE EXCEPTION
                'Only the Super Administrator can modify this account'
                USING ERRCODE = '42501';

        END IF;

    ELSE

        RAISE EXCEPTION 'Access denied'
            USING ERRCODE = '42501';

    END IF;


    -- Retrieve the target account.

    SELECT
        department_id,
        is_active

    INTO
        v_target_department,
        v_target_active

    FROM public.users
    WHERE user_id = p_target_id;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'User account not found'
            USING ERRCODE = 'P0002';

    END IF;


    -- Determine the requested role ID.

    SELECT role_id
    INTO v_role_id
    FROM public.roles
    WHERE role_name = p_role_name;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Role does not exist'
            USING ERRCODE = '22023';

    END IF;


    -- Record the administrator responsible
    -- for the following database changes.

    PERFORM pg_catalog.set_config(
        'app.user_id',
        p_actor_id::TEXT,
        TRUE
    );


    IF p_action = 'grant' THEN

        IF v_target_active IS DISTINCT FROM TRUE THEN

            RAISE EXCEPTION
                'Cannot grant a role to an inactive account'
                USING ERRCODE = '22023';

        END IF;


        -- IT Personnel and IT Department Managers must belong to a department.

        IF p_role_name IN ('IT Personnel', 'IT Department Manager') THEN

            IF p_department_id IS NULL THEN

                RAISE EXCEPTION
                    'Select a department for the IT Personnel or IT Department Manager account'
                    USING ERRCODE = '22023';

            END IF;


            IF NOT EXISTS (
                SELECT 1
                FROM public.departments
                WHERE department_id = p_department_id
                AND is_active = TRUE
            ) THEN

                RAISE EXCEPTION 'Invalid or inactive department'
                    USING ERRCODE = '22023';

            END IF;


            -- Prevent transfers while unresolved
            -- tickets remain assigned.

            IF v_target_department IS DISTINCT FROM p_department_id
                AND EXISTS (
                    SELECT 1
                    FROM public.tickets
                    WHERE assigned_to = p_target_id
                    AND status NOT IN (
                        'Resolved',
                        'Closed',
                        'Cancelled'
                    )
                ) THEN

                RAISE EXCEPTION
                    'Reassign outstanding tickets before changing department'
                    USING ERRCODE = '55000';

            END IF;


            UPDATE public.users
            SET department_id = p_department_id
            WHERE user_id = p_target_id
            AND department_id IS DISTINCT FROM p_department_id;

        END IF;


        -- Grant the additional role.

        INSERT INTO public.user_roles (
            user_id,
            role_id,
            granted_by,
            granted_at
        )
        VALUES (
            p_target_id,
            v_role_id,
            p_actor_id,
            CURRENT_TIMESTAMP
        )
        ON CONFLICT (user_id, role_id)
        DO NOTHING;


    ELSIF p_action = 'revoke' THEN


        -- Prevent removing technician rights while
        -- outstanding tickets remain assigned.

        IF p_role_name = 'IT Personnel'
            AND EXISTS (
                SELECT 1
                FROM public.tickets
                WHERE assigned_to = p_target_id
                AND status NOT IN (
                    'Resolved',
                    'Closed',
                    'Cancelled'
                )
            ) THEN

            RAISE EXCEPTION
                'Reassign outstanding tickets before removing IT Personnel rights'
                USING ERRCODE = '55000';

        END IF;


        DELETE FROM public.user_roles
        WHERE user_id = p_target_id
        AND role_id = v_role_id;

    END IF;


    RETURN pg_catalog.jsonb_build_object(
        'success', TRUE,
        'user_id', p_target_id,
        'role_name', p_role_name,
        'action', p_action
    );

END;

$$;

COMMIT;
