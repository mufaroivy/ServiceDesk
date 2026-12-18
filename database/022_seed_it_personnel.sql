BEGIN;

-- Enable password hashing utilities
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Add email notification preferences
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS email_notifications_enabled
BOOLEAN NOT NULL DEFAULT TRUE;


-- Prepare fictional IT personnel
CREATE TEMP TABLE demo_seed_credentials
ON COMMIT PRESERVE ROWS AS

WITH personnel (
    department_id,
    first_name,
    last_name
) AS (
    VALUES

    -- Applications Development & Support
    (1, 'Amanda', 'Zhou'),
    (1, 'Peter', 'Ndlovu'),
    (1, 'Rudo', 'Mlambo'),
    (1, 'Kevin', 'Mutasa'),
    (1, 'Tanaka', 'Phiri'),

    -- Networks
    (2, 'Tawanda', 'Moyo'),
    (2, 'Brian', 'Dube'),
    (2, 'Tariro', 'Ncube'),
    (2, 'Kelvin', 'Banda'),
    (2, 'Nyasha', 'Sibanda'),

    -- Infrastructure & Systems Administration
    (3, 'Michael', 'Dube'),
    (3, 'Simba', 'Moyo'),
    (3, 'Linda', 'Ncube'),
    (3, 'David', 'Chirwa'),
    (3, 'Tinashe', 'Kaseke'),

    -- Cybersecurity
    (4, 'Ashley', 'Moyo'),
    (4, 'Nigel', 'Dube'),
    (4, 'Rutendo', 'Ndlovu'),
    (4, 'Sean', 'Banda'),
    (4, 'Tatenda', 'Zulu'),

    -- Database Management
    (5, 'Natasha', 'Dube'),
    (5, 'Blessing', 'Moyo'),
    (5, 'Daniel', 'Zhou'),
    (5, 'Sharon', 'Ncube'),
    (5, 'Jason', 'Phiri'),

    -- Cloud Services
    (6, 'Ryan', 'Mlambo'),
    (6, 'Anesu', 'Banda'),
    (6, 'Michelle', 'Dube'),
    (6, 'Victor', 'Ncube'),
    (6, 'Nicole', 'Moyo'),

    -- Digital, Data & Automation
    (7, 'Tadiwa', 'Zhou'),
    (7, 'Faith', 'Ndlovu'),
    (7, 'Ethan', 'Moyo'),
    (7, 'Kudzai', 'Dube'),
    (7, 'Melissa', 'Phiri')

),
numbered_personnel AS (
    SELECT
        department_id,
        first_name,
        last_name,
        LOWER(
            first_name || last_name || '@example.com'
        ) AS email,
        'DEMO-IT-' ||
        LPAD(
            ROW_NUMBER() OVER (
                ORDER BY department_id, first_name, last_name
            )::TEXT,
            3,
            '0'
        ) AS employee_number
    FROM personnel
)

SELECT
    p.*,
    gen_random_uuid()::TEXT AS initial_password
FROM numbered_personnel p
WHERE NOT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE LOWER(u.email) = p.email
);


-- Insert fictional personnel into the users table
INSERT INTO public.users (
    first_name,
    last_name,
    email,
    password_hash,
    employee_number,
    role_id,
    department_id,
    is_active,
    email_notifications_enabled
)
SELECT
    p.first_name,
    p.last_name,
    p.email,
    crypt(
        p.initial_password,
        gen_salt('bf', 10)
    ),
    p.employee_number,
    r.role_id,
    p.department_id,
    TRUE,
    FALSE
FROM demo_seed_credentials p
CROSS JOIN public.roles r
WHERE r.role_name = 'IT Personnel';


-- Assign Requester and IT Personnel roles
INSERT INTO public.user_roles (
    user_id,
    role_id
)
SELECT
    u.user_id,
    r.role_id
FROM public.users u
INNER JOIN demo_seed_credentials p
    ON u.email = p.email
CROSS JOIN public.roles r
WHERE r.role_name IN (
    'Requester',
    'IT Personnel'
)
ON CONFLICT (user_id, role_id) DO NOTHING;


-- Disable real email delivery for fictional accounts
UPDATE public.users
SET email_notifications_enabled = FALSE
WHERE LOWER(email) LIKE '%@example.com';


COMMIT;