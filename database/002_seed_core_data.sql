-- ============================================
-- Project: Service Desk
-- Script: 002_seed_core_data.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Populate foundational tables
-- ============================================

BEGIN;

-- Insert application roles

INSERT INTO roles (role_name, description)
VALUES
(
    'Requester',
    'Submits tickets and tracks their progress'
),
(
    'Service Administrator',
    'Reviews, assigns and monitors IT tickets'
),
(
    'IT Personnel',
    'Investigates and resolves assigned tickets'
),
(
    'IT Department Manager',
    'Monitors departmental performance and workload'
);

-- Insert IT departments

INSERT INTO departments (department_name, description)
VALUES
(
    'Applications Development & Support',
    'Software installation, application errors,
    system access, software updates and application support'
),
(
    'Networks',
    'Printer issues, laptop issues, internet connectivity,
    Wi-Fi, VPN and network troubleshooting'
),
(
    'Infrastructure & Systems Administration',
    'Server management, backups, storage and system availability'
),
(
    'Cybersecurity',
    'Security incidents, phishing, malware and suspicious activity'
),
(
    'Database Management',
    'Database errors, data corrections, database access
    and query-related issues'
),
(
    'Cloud Services',
    'Cloud platforms, Microsoft 365 and cloud infrastructure'
),
(
    'Digital, Data & Automation',
    'Power BI, dashboards, data analysis, process automation
    and artificial intelligence solutions'
);

COMMIT;
