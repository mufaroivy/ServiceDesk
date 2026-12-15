-- ============================================
-- Project: Service Desk
-- Script: 008_grant_reference_data_permissions.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Authorize application read access
-- ============================================

GRANT USAGE ON SCHEMA public
TO service_desk_app;

GRANT SELECT ON TABLE
    roles,
    departments,
    categories
TO service_desk_app;

GRANT SELECT ON
    vw_help_centre,
    vw_department_summary
TO service_desk_app;