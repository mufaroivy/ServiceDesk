const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

// Register a new employee account
async function register(req, res) {
    try {
        const {
            first_name,
            last_name,
            email,
            password,
            employee_number
        } = req.body || {};

        const requiredFields = [
            first_name,
            last_name,
            email,
            password,
            employee_number
        ];

        if (requiredFields.some(
            value => typeof value !== 'string' ||
            !value.trim()
        )) {
            return res.status(400).json({
                success: false,
                message: 'All required fields must be completed'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            normalizedEmail
        )) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address'
            });
        }

        if (
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Password must have at least 8 characters and at most 72 bytes'
            });
        }

        if (
            first_name.trim().length > 50 ||
            last_name.trim().length > 50 ||
            normalizedEmail.length > 255 ||
            employee_number.trim().length > 50
        ) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields exceed the allowed length'
            });
        }

        // All self-registered users become Requesters
        const roleResult = await pool.query(`
            SELECT role_id
            FROM roles
            WHERE role_name = $1
        `, ['Requester']);

        if (roleResult.rows.length === 0) {
            return res.status(500).json({
                success: false,
                message: 'Requester role is not configured'
            });
        }

        const roleId = roleResult.rows[0].role_id;

        // Hash the password before storing it
        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const result = await pool.query(`
            INSERT INTO users (
                first_name,
                last_name,
                email,
                password_hash,
                employee_number,
                role_id
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING
                user_id,
                first_name,
                last_name,
                email,
                employee_number
        `, [
            first_name.trim(),
            last_name.trim(),
            normalizedEmail,
            passwordHash,
            employee_number.trim(),
            roleId
        ]);

        res.status(201).json({
            success: true,
            message: 'Account created successfully',
            user: {
                ...result.rows[0],
                role_name: 'Requester'
            }
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Email or employee number already registered'
            });
        }

        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Registration failed'
        });
    }
}


// Authenticate an existing user
async function login(req, res) {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        if (Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const result = await pool.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name,
                u.email,
                u.password_hash,
                u.department_id,
                u.is_active,
                r.role_name
            FROM users u
            INNER JOIN roles r
                ON u.role_id = r.role_id
            WHERE LOWER(u.email) = $1
        `, [email.trim().toLowerCase()]);

        if (
            result.rows.length === 0 ||
            !result.rows[0].is_active
        ) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const user = result.rows[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            {},
            process.env.JWT_SECRET,
            {
                subject: String(user.user_id),
                algorithm: 'HS256',
                expiresIn:
                    process.env.JWT_EXPIRES_IN || '8h'
            }
        );

        await pool.query(`
            UPDATE users
            SET last_login = CURRENT_TIMESTAMP
            WHERE user_id = $1
        `, [user.user_id]);

        res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                user_id: user.user_id,
                first_name: user.first_name,
                last_name: user.last_name,
                email: user.email,
                role_name: user.role_name,
                department_id: user.department_id
            }
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
}


// Retrieve the currently authenticated user
function getProfile(req, res) {
    res.status(200).json({
        success: true,
        user: req.user
    });
}

module.exports = {
    register,
    login,
    getProfile
};
