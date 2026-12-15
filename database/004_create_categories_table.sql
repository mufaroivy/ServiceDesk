-- ============================================
-- Project: Service Desk
-- Script: 004_create_categories_table.sql
-- Developer: Mufaro Faith Muzunze
-- Purpose: Create ticket categories
-- ============================================

CREATE TABLE categories (

    category_id INTEGER GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    category_name VARCHAR(100) NOT NULL UNIQUE,

    description TEXT,

    department_id INTEGER NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_category_department
        FOREIGN KEY (department_id)
        REFERENCES departments(department_id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_categories_department
ON categories(department_id);