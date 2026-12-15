-- ============================================
-- Project: Service Desk
-- Script: 010_create_ticket_automation.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Automate references and timestamps
-- ============================================

BEGIN;

-- Function to generate unique ticket references

CREATE OR REPLACE FUNCTION generate_ticket_reference()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    prefix TEXT;
    reference_year TEXT;
BEGIN

    IF NEW.ticket_type = 'Incident' THEN
        prefix := 'INC';
    ELSE
        prefix := 'REQ';
    END IF;

    reference_year := TO_CHAR(
        NEW.created_at AT TIME ZONE 'Africa/Harare',
        'YYYY'
    );

    NEW.reference_number :=
        prefix || '-' ||
        reference_year || '-' ||
        LPAD(
            NEW.ticket_id::TEXT,
            GREATEST(6, LENGTH(NEW.ticket_id::TEXT)),
            '0'
        );

    RETURN NEW;
END;
$$;

-- Automatically generate reference before insertion

CREATE TRIGGER trg_generate_ticket_reference
BEFORE INSERT ON tickets
FOR EACH ROW
EXECUTE FUNCTION generate_ticket_reference();


-- Function to maintain modification timestamps

CREATE OR REPLACE FUNCTION update_modified_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


-- Apply automatic timestamps to relevant tables

CREATE TRIGGER trg_tickets_updated_at
BEFORE UPDATE ON tickets
FOR EACH ROW
EXECUTE FUNCTION update_modified_timestamp();

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_modified_timestamp();

CREATE TRIGGER trg_departments_updated_at
BEFORE UPDATE ON departments
FOR EACH ROW
EXECUTE FUNCTION update_modified_timestamp();

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW
EXECUTE FUNCTION update_modified_timestamp();

COMMIT;
