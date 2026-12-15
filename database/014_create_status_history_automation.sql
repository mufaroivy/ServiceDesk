-- ============================================
-- Project: Service Desk
-- Purpose: Automatically record status changes
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION record_ticket_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF TG_OP = 'INSERT' THEN

        INSERT INTO ticket_status_history (
            ticket_id,
            previous_status,
            new_status
        )
        VALUES (
            NEW.ticket_id,
            NULL,
            NEW.status
        );

    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN

        INSERT INTO ticket_status_history (
            ticket_id,
            previous_status,
            new_status,
            notes
        )
        VALUES (
            NEW.ticket_id,
            OLD.status,
            NEW.status,
            CASE
                WHEN NEW.status = 'Resolved'
                    THEN NEW.resolution_notes
                ELSE NULL
            END
        );

    END IF;

    RETURN NEW;

END;
$$;


CREATE TRIGGER trg_ticket_status_history
AFTER INSERT OR UPDATE OF status ON tickets
FOR EACH ROW
EXECUTE FUNCTION record_ticket_status();

COMMIT;
