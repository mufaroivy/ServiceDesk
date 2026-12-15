-- ============================================
-- Project: Service Desk
-- Purpose: Authorize ticket management operations
-- ============================================

BEGIN;

GRANT SELECT, INSERT, UPDATE
ON tickets
TO service_desk_app;

GRANT USAGE, SELECT
ON SEQUENCE tickets_ticket_id_seq
TO service_desk_app;

GRANT SELECT
ON vw_ticket_performance
TO service_desk_app;

GRANT EXECUTE
ON FUNCTION classify_ticket_duration(INTERVAL)
TO service_desk_app;

COMMIT;