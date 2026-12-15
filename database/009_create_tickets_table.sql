-- ============================================
-- Project: Service Desk
-- Script: 009_create_tickets_table.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Implement ticket management
-- ============================================

BEGIN;

CREATE TABLE tickets (

    ticket_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    reference_number VARCHAR(50) NOT NULL UNIQUE,

    ticket_type VARCHAR(20) NOT NULL,

    title VARCHAR(200) NOT NULL,

    description TEXT NOT NULL,

    requester_id INTEGER NOT NULL,

    category_id INTEGER NOT NULL,

    department_id INTEGER,

    assigned_to INTEGER,

    priority VARCHAR(20) NOT NULL DEFAULT 'Medium',

    status VARCHAR(20) NOT NULL DEFAULT 'New',

    resolution_notes TEXT,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    assigned_at TIMESTAMPTZ,

    first_response_at TIMESTAMPTZ,

    resolved_at TIMESTAMPTZ,

    closed_at TIMESTAMPTZ,

    CONSTRAINT fk_ticket_requester
        FOREIGN KEY (requester_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_ticket_category
        FOREIGN KEY (category_id)
        REFERENCES categories(category_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_ticket_department
        FOREIGN KEY (department_id)
        REFERENCES departments(department_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_ticket_technician
        FOREIGN KEY (assigned_to)
        REFERENCES users(user_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_ticket_type
        CHECK (ticket_type IN (
            'Incident',
            'Service Request'
        )),

    CONSTRAINT chk_ticket_priority
        CHECK (priority IN (
            'Low',
            'Medium',
            'High',
            'Critical'
        )),

    CONSTRAINT chk_ticket_status
        CHECK (status IN (
            'New',
            'Assigned',
            'In Progress',
            'Pending',
            'Resolved',
            'Closed',
            'Reopened',
            'Cancelled'
        )),

    CONSTRAINT chk_ticket_resolution_time
        CHECK (
            resolved_at IS NULL
            OR resolved_at >= created_at
        ),

    CONSTRAINT chk_ticket_closure_time
        CHECK (
            closed_at IS NULL
            OR closed_at >= created_at
        ),

    CONSTRAINT chk_resolved_ticket
        CHECK (
            status NOT IN ('Resolved', 'Closed')
            OR (
                resolved_at IS NOT NULL
                AND resolution_notes IS NOT NULL
                AND LENGTH(TRIM(resolution_notes)) > 0
            )
        ),

    CONSTRAINT chk_closed_ticket
        CHECK (
            status != 'Closed'
            OR (
                closed_at IS NOT NULL
                AND closed_at >= resolved_at
            )
        )
);

-- Indexes for ticket searches and reports

CREATE INDEX idx_tickets_requester
ON tickets(requester_id);

CREATE INDEX idx_tickets_department
ON tickets(department_id);

CREATE INDEX idx_tickets_assigned_to
ON tickets(assigned_to);

CREATE INDEX idx_tickets_status
ON tickets(status);

CREATE INDEX idx_tickets_priority
ON tickets(priority);

CREATE INDEX idx_tickets_created_at
ON tickets(created_at);

COMMIT;
