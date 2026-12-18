BEGIN;


-- Automatically grant Requester rights to new users
CREATE OR REPLACE FUNCTION public.add_requester_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN

    INSERT INTO public.user_roles (
        user_id,
        role_id
    )
    SELECT
        NEW.user_id,
        r.role_id
    FROM public.roles r
    WHERE r.role_name = 'Requester'

    ON CONFLICT (user_id, role_id) DO NOTHING;

    RETURN NEW;

END;
$$;


-- Execute automatically whenever an account is created
CREATE TRIGGER trg_add_requester_role
AFTER INSERT
ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.add_requester_role();


-- Restrict direct execution of the trigger function
REVOKE ALL
ON FUNCTION public.add_requester_role()
FROM PUBLIC;


-- Allow no more than one Super Administrator
DO $$
DECLARE
    super_admin_role_id INTEGER;
BEGIN

    SELECT role_id
    INTO STRICT super_admin_role_id
    FROM public.roles
    WHERE role_name = 'Super Administrator';

    EXECUTE format(
        'CREATE UNIQUE INDEX uq_single_super_admin
         ON public.user_roles (role_id)
         WHERE role_id = %s',
        super_admin_role_id
    );

END;
$$;


-- Grant read access to the new reporting views
GRANT SELECT
ON public.vw_service_desk_queue
TO service_desk_app;

GRANT SELECT
ON public.vw_department_staff_summary
TO service_desk_app;

GRANT SELECT
ON public.vw_technician_performance
TO service_desk_app;


-- Allow the application to retrieve user roles
GRANT SELECT
ON public.user_roles
TO service_desk_app;


-- Do not allow unrestricted role modifications
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
ON public.user_roles
FROM service_desk_app, PUBLIC;


COMMIT;