-- ============================================
-- Project: Service Desk
-- Script: 001_create_core_tables.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Create foundational database tables
-- ============================================

CREATE TABLE roles (
    role_id INTEGER GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    role_name VARCHAR(50) NOT NULL UNIQUE,

    description TEXT,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);
-- Create IT departments table

CREATE TABLE departments (
    department_id INTEGER GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    department_name VARCHAR(100) NOT NULL UNIQUE,

    description TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);
