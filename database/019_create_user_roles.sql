BEGIN;

-- Create the many-to-many relationship
CREATE TABLE public.user_roles (
    user_id INTEGER NOT NULL,
    role_id INTEGER NOT NULL,
    granted_by INTEGER,
    granted_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_user_roles
        PRIMARY KEY (user_id, role_id),

    CONSTRAINT fk_user_roles_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_user_roles_role
        FOREIGN KEY (role_id)
        REFERENCES public.roles(role_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_user_roles_granted_by
        FOREIGN KEY (granted_by)
        REFERENCES public.users(user_id)
        ON DELETE RESTRICT
);

-- Preserve every existing user's current role
INSERT INTO public.user_roles (user_id, role_id)
SELECT user_id, role_id
FROM public.users
ON CONFLICT (user_id, role_id) DO NOTHING;

-- Give every existing account normal Requester rights
INSERT INTO public.user_roles (user_id, role_id)
SELECT u.user_id, r.role_id
FROM public.users u
CROSS JOIN public.roles r
WHERE r.role_name = 'Requester'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- Improve performance when searching users by role
CREATE INDEX idx_user_roles_role_id
ON public.user_roles(role_id);

-- Allow the Express database account to read roles
GRANT SELECT ON public.user_roles
TO service_desk_app;

COMMIT;