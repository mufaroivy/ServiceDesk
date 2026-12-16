const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool } = require('../config/db');

async function createAdmin() {
    try {
        const email = process.argv[2];

        if (
            !email ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            console.log(
                'Usage: node scripts/createAdmin.js email'
            );
            return;
        }

        const normalizedEmail = email.toLowerCase();

        const existing = await pool.query(`
            SELECT user_id
            FROM users
            WHERE LOWER(email) = $1
        `, [normalizedEmail]);

        if (existing.rows.length > 0) {
            console.log('An account already uses this email.');
            return;
        }

        const role = await pool.query(`
            SELECT role_id
            FROM roles
            WHERE role_name = 'Service Administrator'
        `);

        if (role.rows.length === 0) {
            throw new Error(
                'Service Administrator role not found'
            );
        }

        // Generate a strong random initial password
        const password = crypto
            .randomBytes(18)
            .toString('hex');

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const employeeNumber = 'ADM-' +
            crypto.randomBytes(6).toString('hex');

        await pool.query(`
            INSERT INTO users (
                first_name,
                last_name,
                email,
                password_hash,
                employee_number,
                role_id
            )
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [
            'Service',
            'Administrator',
            normalizedEmail,
            passwordHash,
            employeeNumber,
            role.rows[0].role_id
        ]);

        console.log('Administrator created successfully!');
        console.log('Email:', normalizedEmail);
        console.log('Initial password:', password);
        console.log(
            'Store your password securely.'
        );

    } catch (error) {
        console.error(
            'Administrator creation failed:',
            error.message
        );

        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

createAdmin();
