-- ============================================
-- Project: Service Desk
-- Script: 006_create_help_centre_view.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Provide department guidance for users
-- ============================================

CREATE OR REPLACE VIEW vw_help_centre AS
SELECT
    c.category_id,
    c.category_name,
    c.description,
    d.department_id,
    d.department_name
FROM categories c
INNER JOIN departments d
    ON c.department_id = d.department_id
WHERE c.is_active = TRUE
    AND d.is_active = TRUE;