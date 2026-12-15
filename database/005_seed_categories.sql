-- ============================================
-- Project: Service Desk
-- Script: 005_seed_categories.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Populate ticket categories
-- ============================================

BEGIN;

-- Networks Department

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Printer Issues',
     'Printer offline, printing errors or connection problems'),

    ('Laptop Issues',
     'Laptop hardware problems or device malfunction'),

    ('Internet Connectivity',
     'Unable to access the internet'),

    ('Wi-Fi Issues',
     'Wireless network connection problems'),

    ('VPN Issues',
     'Unable to connect to the company VPN'),

    ('Network Hardware',
     'Network cables, switches and connectivity equipment')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name = 'Networks';


-- Applications Development & Support

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Software Installation',
     'Request installation of approved software'),

    ('Application Errors',
     'Application crashes, bugs or unexpected errors'),

    ('System Access',
     'Request access to an enterprise application'),

    ('Software Updates',
     'Request an application update or patch'),

    ('Application Enhancement',
     'Request improvements to an existing application')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name =
    'Applications Development & Support';


-- Infrastructure & Systems Administration

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Server Failure',
     'Server unavailable or experiencing failures'),

    ('Backup Issues',
     'Failed backups or data restoration requests'),

    ('Storage Issues',
     'Server storage capacity or availability problems'),

    ('System Configuration',
     'Request changes to server or system configuration')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name =
    'Infrastructure & Systems Administration';


-- Cybersecurity

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Phishing Emails',
     'Report suspicious or fraudulent emails'),

    ('Malware',
     'Suspected virus or malicious software infection'),

    ('Suspicious Activity',
     'Report unusual account or system activity'),

    ('Security Incident',
     'Report a suspected information security breach')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name = 'Cybersecurity';


-- Database Management

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Database Errors',
     'Database connection failures or query errors'),

    ('Database Access',
     'Request authorized access to a database'),

    ('Data Corrections',
     'Request correction of inaccurate database records')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name = 'Database Management';


-- Cloud Services

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Microsoft 365 Issues',
     'Issues with Microsoft 365 applications'),

    ('Cloud Storage',
     'Cloud file storage and synchronization issues'),

    ('Cloud Infrastructure',
     'Issues involving cloud-hosted resources')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name = 'Cloud Services';


-- Digital, Data & Automation

INSERT INTO categories (
    category_name,
    description,
    department_id
)
SELECT
    v.category_name,
    v.description,
    d.department_id
FROM (
    VALUES
    ('Dashboard Development',
     'Request creation or modification of dashboards'),

    ('Data Analysis',
     'Request data analysis and business insights'),

    ('Process Automation',
     'Request automation of repetitive business processes')
) AS v(category_name, description)
CROSS JOIN departments d
WHERE d.department_name = 'Digital, Data & Automation';

COMMIT;