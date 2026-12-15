-- ============================================
-- Project: Service Desk
-- Purpose: Verify reference data and routing
-- ============================================

SELECT
    'Four user roles' AS test_name,
    COUNT(*) = 4 AS passed
FROM roles

UNION ALL

SELECT
    'Seven IT departments',
    COUNT(*) = 7
FROM departments

UNION ALL

SELECT
    'Twenty-eight ticket categories',
    COUNT(*) = 28
FROM categories

UNION ALL

SELECT
    'Printer issues assigned to Networks',
    EXISTS (
        SELECT 1
        FROM vw_help_centre
        WHERE category_name = 'Printer Issues'
        AND department_name = 'Networks'
    )

UNION ALL

SELECT
    'Laptop issues assigned to Networks',
    EXISTS (
        SELECT 1
        FROM vw_help_centre
        WHERE category_name = 'Laptop Issues'
        AND department_name = 'Networks'
    )

UNION ALL

SELECT
    'Software installation assigned to App Support',
    EXISTS (
        SELECT 1
        FROM vw_help_centre
        WHERE category_name = 'Software Installation'
        AND department_name =
            'Applications Development & Support'
    )

UNION ALL

SELECT
    'Digital Data and Automation categories',
    COUNT(*) = 3
FROM vw_help_centre
WHERE department_name =
    'Digital, Data & Automation'

UNION ALL

SELECT
    'Help Centre contains all initial categories',
    COUNT(*) = 28
FROM vw_help_centre

UNION ALL

SELECT
    'Department summary contains all departments',
    COUNT(*) = 7
FROM vw_department_summary;