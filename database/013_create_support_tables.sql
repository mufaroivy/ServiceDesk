-- ============================================
-- Project: Service Desk
-- Script: 013_create_support_tables.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Create supporting service desk tables
-- ============================================

BEGIN;

-- 1. Ticket assignment history

CREATE TABLE ticket_assignments (
    assignment_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES tickets(ticket_id),

    department_id INTEGER NOT NULL
        REFERENCES departments(department_id),

    assigned_to INTEGER
        REFERENCES users(user_id),

    assigned_by INTEGER NOT NULL
        REFERENCES users(user_id),

    assignment_notes TEXT,

    assigned_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    ended_at TIMESTAMPTZ,

    CHECK (
        ended_at IS NULL
        OR ended_at >= assigned_at
    )
);


-- 2. Ticket status history

CREATE TABLE ticket_status_history (
    history_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES tickets(ticket_id),

    previous_status VARCHAR(20),

    new_status VARCHAR(20) NOT NULL,

    changed_by INTEGER
        REFERENCES users(user_id),

    notes TEXT,

    changed_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);


-- 3. Ticket comments

CREATE TABLE ticket_comments (
    comment_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES tickets(ticket_id),

    user_id INTEGER NOT NULL
        REFERENCES users(user_id),

    comment_text TEXT NOT NULL,

    is_internal BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CHECK (LENGTH(TRIM(comment_text)) > 0)
);


-- 4. Email notification queue

CREATE TABLE notifications (
    notification_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES tickets(ticket_id),

    recipient_id INTEGER NOT NULL
        REFERENCES users(user_id),

    recipient_email VARCHAR(255) NOT NULL,

    notification_type VARCHAR(50) NOT NULL,

    subject VARCHAR(255) NOT NULL,

    message TEXT NOT NULL,

    delivery_status VARCHAR(20) NOT NULL
        DEFAULT 'Pending',

    attempts INTEGER NOT NULL DEFAULT 0,

    error_message TEXT,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    sent_at TIMESTAMPTZ,

    CHECK (delivery_status IN (
        'Pending',
        'Processing',
        'Sent',
        'Failed'
    )),

    CHECK (attempts >= 0)
);


-- 5. Knowledge base articles

CREATE TABLE knowledge_articles (
    article_id INTEGER GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    category_id INTEGER
        REFERENCES categories(category_id),

    title VARCHAR(200) NOT NULL,

    content TEXT NOT NULL,

    created_by INTEGER
        REFERENCES users(user_id),

    is_published BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);


-- 6. Ticket attachments

CREATE TABLE attachments (
    attachment_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    ticket_id BIGINT NOT NULL
        REFERENCES tickets(ticket_id),

    uploaded_by INTEGER NOT NULL
        REFERENCES users(user_id),

    file_name VARCHAR(255) NOT NULL,

    file_path TEXT NOT NULL,

    file_type VARCHAR(100),

    file_size BIGINT,

    uploaded_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CHECK (file_size IS NULL OR file_size >= 0)
);


-- 7. System audit logs

CREATE TABLE audit_logs (
    log_id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    user_id INTEGER
        REFERENCES users(user_id),

    action VARCHAR(100) NOT NULL,

    entity_type VARCHAR(50) NOT NULL,

    entity_id BIGINT,

    details JSONB,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);


-- Indexes for efficient retrieval

CREATE INDEX idx_assignments_ticket
ON ticket_assignments(ticket_id);

CREATE INDEX idx_assignments_department
ON ticket_assignments(department_id);

CREATE INDEX idx_status_history_ticket
ON ticket_status_history(ticket_id);

CREATE INDEX idx_comments_ticket
ON ticket_comments(ticket_id);

CREATE INDEX idx_notifications_status
ON notifications(delivery_status);

CREATE INDEX idx_articles_category
ON knowledge_articles(category_id);

CREATE INDEX idx_attachments_ticket
ON attachments(ticket_id);

CREATE INDEX idx_audit_logs_created
ON audit_logs(created_at);


-- Prevent multiple current assignments for one ticket

CREATE UNIQUE INDEX idx_current_ticket_assignment
ON ticket_assignments(ticket_id)
WHERE ended_at IS NULL;


-- Automatically update knowledge article timestamps

CREATE TRIGGER trg_articles_updated_at
BEFORE UPDATE ON knowledge_articles
FOR EACH ROW
EXECUTE FUNCTION update_modified_timestamp();

COMMIT;
