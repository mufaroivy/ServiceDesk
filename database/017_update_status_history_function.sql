CREATE OR REPLACE FUNCTION record_ticket_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    actor_id INTEGER;
BEGIN

    actor_id := NULLIF(
        current_setting('app.user_id', TRUE),
        ''
    )::INTEGER;

    IF TG_OP = 'INSERT' THEN

        INSERT INTO ticket_status_history (
            ticket_id,
            previous_status,
            new_status,
            changed_by
        )
        VALUES (
            NEW.ticket_id,
            NULL,
            NEW.status,
            actor_id
        );

    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN

        INSERT INTO ticket_status_history (
            ticket_id,
            previous_status,
            new_status,
            changed_by,
            notes
        )
        VALUES (
            NEW.ticket_id,
            OLD.status,
            NEW.status,
            actor_id,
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