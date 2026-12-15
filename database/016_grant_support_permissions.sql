-- ============================================
-- Project: Service Desk
-- Purpose: Grant application access
-- ============================================

BEGIN;

-- User authentication and account management

GRANT SELECT, INSERT, UPDATE
ON users
TO service_desk_app;


-- Department and category management

GRANT INSERT, UPDATE
ON departments, categories
TO service_desk_app;


-- Assignment management

GRANT SELECT, INSERT, UPDATE
ON ticket_assignments
TO service_desk_app;


-- Historical records

GRANT SELECT, INSERT
ON ticket_status_history,
   ticket_comments,
   attachments,
   audit_logs
TO service_desk_app;


-- Email and knowledge base management

GRANT SELECT, INSERT, UPDATE
ON notifications,
   knowledge_articles
TO service_desk_app;


-- Reporting

GRANT SELECT
ON vw_department_performance
TO service_desk_app;


-- Identity sequences

GRANT USAGE, SELECT ON SEQUENCE
    users_user_id_seq,
    departments_department_id_seq,
    categories_category_id_seq,
    ticket_assignments_assignment_id_seq,
    ticket_status_history_history_id_seq,
    ticket_comments_comment_id_seq,
    notifications_notification_id_seq,
    knowledge_articles_article_id_seq,
    attachments_attachment_id_seq,
    audit_logs_log_id_seq
TO service_desk_app;

COMMIT;
