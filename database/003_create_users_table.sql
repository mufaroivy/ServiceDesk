-- ============================================
-- Project: Service Desk
-- Script: 003_create_users_table.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Create user accounts and relationships
-- ============================================

CREATE TABLE users (

    user_id INTEGER GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    first_name VARCHAR(50) NOT NULL,

    last_name VARCHAR(50) NOT NULL,

    email VARCHAR(255) NOT NULL UNIQUE,

    password_hash TEXT NOT NULL,

    employee_number VARCHAR(50) NOT NULL UNIQUE,

    phone_number VARCHAR(25),

    role_id INTEGER NOT NULL,

    department_id INTEGER,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    last_login TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_role
        FOREIGN KEY (role_id)
        REFERENCES roles(role_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_user_department
        FOREIGN KEY (department_id)
        REFERENCES departments(department_id)
        ON DELETE RESTRICT

);

-- Prevent duplicate emails with different capitalization

CREATE UNIQUE INDEX idx_users_email_lower
ON users (LOWER(email));

-- Improve searches by role and department

CREATE INDEX idx_users_role
ON users(role_id);

CREATE INDEX idx_users_department
ON users(department_id);
