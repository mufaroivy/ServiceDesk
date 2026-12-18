BEGIN;

INSERT INTO roles (role_name, description)
SELECT
    'Super Administrator',
    'Controls system permissions, role management and administration.'
WHERE NOT EXISTS (
    SELECT 1
    FROM roles
    WHERE role_name = 'Super Administrator'
);

INSERT INTO roles (role_name, description)
SELECT
    'Head of IT',
    'Oversees IT operations and performance across all departments.'
WHERE NOT EXISTS (
    SELECT 1
    FROM roles
    WHERE role_name = 'Head of IT'
);

COMMIT;