BEGIN;

-- Allow tickets to be submitted before classification
ALTER TABLE public.tickets
ALTER COLUMN ticket_type DROP NOT NULL;

-- Allow the Service Administrator to set priority later
ALTER TABLE public.tickets
ALTER COLUMN priority DROP NOT NULL;

-- Remove automatic Medium priority
ALTER TABLE public.tickets
ALTER COLUMN priority DROP DEFAULT;

-- Require classification before progressing a ticket
ALTER TABLE public.tickets
ADD CONSTRAINT chk_ticket_classification
CHECK (
    status IN ('New', 'Cancelled')
    OR (
        ticket_type IS NOT NULL
        AND priority IS NOT NULL
    )
);

COMMIT;