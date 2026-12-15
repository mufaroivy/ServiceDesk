SELECT
    'Twelve database tables' AS test_name,
    COUNT(*) = 12 AS passed
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_type = 'BASE TABLE'

UNION ALL

SELECT
    'Four database views',
    COUNT(*) = 4
FROM information_schema.views
WHERE table_schema = 'public'

UNION ALL

SELECT
    'Seven departments in performance report',
    COUNT(*) = 7
FROM vw_department_performance

UNION ALL

SELECT
    'Can manage users',
    has_table_privilege(
        current_user, 'users', 'INSERT'
    )

UNION ALL

SELECT
    'Can record ticket assignments',
    has_table_privilege(
        current_user, 'ticket_assignments', 'INSERT'
    )

UNION ALL

SELECT
    'Can queue email notifications',
    has_table_privilege(
        current_user, 'notifications', 'INSERT'
    )

UNION ALL

SELECT
    'Can record status history',
    has_table_privilege(
        current_user, 'ticket_status_history', 'INSERT'
    )

UNION ALL

SELECT
    'Can record audit logs',
    has_table_privilege(
        current_user, 'audit_logs', 'INSERT'
    )

UNION ALL

SELECT
    'Cannot delete audit logs',
    NOT has_table_privilege(
        current_user, 'audit_logs', 'DELETE'
    )

UNION ALL

SELECT
    'Cannot create tables',
    NOT has_schema_privilege(
        current_user, 'public', 'CREATE'
    );