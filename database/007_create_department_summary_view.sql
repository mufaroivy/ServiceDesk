-- ============================================
-- Project: Service Desk
-- Script: 007_create_department_summary_view.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Summarize department categories
-- ============================================

CREATE OR REPLACE VIEW vw_department_summary AS
SELECT
    d.department_id,
    d.department_name,
    d.is_active,
    COUNT(c.category_id) AS total_categories,
    COUNT(c.category_id) FILTER (
        WHERE c.is_active = TRUE
    ) AS active_categories
FROM departments d
LEFT JOIN categories c
    ON d.department_id = c.department_id
GROUP BY
    d.department_id,
    d.department_name,
    d.is_active;