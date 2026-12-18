BEGIN;

-- Generate permanent ticket reference numbers
CREATE OR REPLACE FUNCTION
public.generate_ticket_reference()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    -- New tickets must enter the Service Desk queue
    IF NEW.status IS DISTINCT FROM 'New'
        OR NEW.ticket_type IS NOT NULL
        OR NEW.priority IS NOT NULL
        OR NEW.department_id IS NOT NULL
        OR NEW.assigned_to IS NOT NULL
    THEN
        RAISE EXCEPTION
        'New tickets must enter the unclassified Service Desk queue';
    END IF;

    -- Generate a reference independent of ticket type
    NEW.reference_number :=
        'SD-' ||
        TO_CHAR(
            NEW.created_at AT TIME ZONE 'Africa/Harare',
            'YYYY'
        ) ||
        '-' ||
        LPAD(
            NEW.ticket_id::TEXT,
            GREATEST(
                6,
                LENGTH(NEW.ticket_id::TEXT)
            ),
            '0'
        );

    RETURN NEW;

END;
$$;


-- Prevent changes to an existing ticket reference
CREATE OR REPLACE FUNCTION
public.prevent_ticket_reference_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF NEW.reference_number IS DISTINCT FROM
       OLD.reference_number
    THEN
        RAISE EXCEPTION
        'Ticket reference numbers cannot be changed';
    END IF;

    RETURN NEW;

END;
$$;


-- Create the reference protection trigger
CREATE TRIGGER trg_protect_ticket_reference
BEFORE UPDATE OF reference_number
ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION
public.prevent_ticket_reference_change();

COMMIT;