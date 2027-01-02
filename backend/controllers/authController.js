const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { normalizeEmail } = require('../utils/emailValidation');
const { pool } = require('../config/db');
const { ROLES, getDefaultRole } = require('../utils/roles');
const {
    validatePassword
} = require('../utils/passwordValidator');


// Register a new user
async function register(req, res) {
    try {
        const {
            first_name,
            last_name,
            email,
            confirm_email,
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
            value =>
                typeof value !== 'string' ||
                !value.trim()
        )) {
            return res.status(400).json({
                success: false,
                message: 'All required fields must be completed'
            });
        }

        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address'
            });
        }

        // Older clients may omit confirmation during a staggered deployment.
        // Confirmation checks spelling only; it is not proof of inbox ownership.
        if (confirm_email !== undefined && normalizeEmail(confirm_email) !== normalizedEmail) {
            return res.status(400).json({success: false, message: 'Email addresses do not match'});
        }

        const passwordErrors = validatePassword(password);

if (passwordErrors.length > 0) {
    return res.status(400).json({
        success: false,
        message: passwordErrors[0],
        errors: passwordErrors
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

        // Registration always grants Requester rights
        const roleResult = await pool.query(`
            SELECT role_id
            FROM public.roles
            WHERE role_name = $1
        `, [ROLES.REQUESTER]);

        if (roleResult.rows.length === 0) {
            return res.status(500).json({
                success: false,
                message: 'Requester role is not configured'
            });
        }

        const roleId = roleResult.rows[0].role_id;

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const emailNotificationsEnabled =
            !normalizedEmail.endsWith('@example.com');

        const result = await pool.query(`
            INSERT INTO public.users (
                first_name,
                last_name,
                email,
                password_hash,
                employee_number,
                role_id,
                email_notifications_enabled
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING
                user_id,
                first_name,
                last_name,
                email,
                employee_number,
                department_id,
                email_notifications_enabled
        `, [
            first_name.trim(),
            last_name.trim(),
            normalizedEmail,
            passwordHash,
            employee_number.trim(),
            roleId,
            emailNotificationsEnabled
        ]);

        // PostgreSQL automatically adds the Requester
        // role to user_roles through our trigger

        return res.status(201).json({
            success: true,
            message: 'Account created successfully',
            user: {
                ...result.rows[0],
                roles: [ROLES.REQUESTER],
                role_name: ROLES.REQUESTER,
                active_role: ROLES.REQUESTER
            }
        });

    } catch (error) {

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Email or employee number already registered'
            });
        }

        console.error('Registration failed:', error.code || 'REGISTRATION_ERROR');

        return res.status(500).json({
            success: false,
            message: 'Registration failed'
        });
    }
}


// Record failed login attempts
async function recordFailedLogin(userId = null) {

    await pool.query(`
        INSERT INTO public.audit_logs (
            user_id,
            action,
            entity_type,
            entity_id,
            details
        )
        VALUES (
            NULL,
            'auth.login_failed',
            'users',
            $1,
            jsonb_build_object(
                'result', 'failed'
            )
        )
    `, [userId]);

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

        const normalizedEmail = normalizeEmail(email);
        if (!normalizedEmail) return res.status(400).json({success: false, message: 'Enter a valid email address'});

        if (Buffer.byteLength(password, 'utf8') > 72) {

            await recordFailedLogin();

            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Retrieve all the roles assigned to this account
        const result = await pool.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name,
                u.email,
                u.password_hash,
                u.department_id,
               u.is_active,
u.phone_number,
u.employee_number,
u.session_version,
u.email_notifications_enabled,

                ARRAY(
                    SELECT r.role_name
                    FROM public.user_roles ur

                    INNER JOIN public.roles r
                        ON ur.role_id = r.role_id

                    WHERE ur.user_id = u.user_id

                    ORDER BY r.role_name
                ) AS roles

            FROM public.users u
            WHERE LOWER(u.email) = $1

        `, [normalizedEmail]);

        const user = result.rows[0];

        if (!user || !user.is_active) {

            await recordFailedLogin(
                user ? user.user_id : null
            );

            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {

            await recordFailedLogin(user.user_id);

            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const activeRole = getDefaultRole(user.roles);

        if (!activeRole) {
            return res.status(403).json({
                success: false,
                message: 'Account has no valid assigned role'
            });
        }

        // Generate authentication token
        const token = jwt.sign(
    { session_version: user.session_version },
            process.env.JWT_SECRET,
            {
                subject: String(user.user_id),
                algorithm: 'HS256',
                expiresIn:
                    process.env.JWT_EXPIRES_IN || '8h'
            }
        );

        // Update last login and record audit event
        await pool.query(`
            WITH updated_user AS (
                UPDATE public.users
                SET last_login = CURRENT_TIMESTAMP
                WHERE user_id = $1
                RETURNING user_id
            )
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                entity_id,
                details
            )
            SELECT
                user_id,
                'auth.login_success',
                'users',
                user_id,
                jsonb_build_object(
                    'active_role', $2::TEXT
                )
            FROM updated_user

        `, [user.user_id, activeRole]);

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                user_id: user.user_id,
                first_name: user.first_name,
                last_name: user.last_name,
                email: user.email,
                department_id: user.department_id,
                phone_number: user.phone_number,
                employee_number: user.employee_number,
                email_notifications_enabled:
                    user.email_notifications_enabled,

                roles: user.roles,
                active_role: activeRole,

                // Preserve compatibility with existing screens
                role_name: activeRole
            }
        });

    } catch (error) {

        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
}


// Retrieve the authenticated user
function getProfile(req, res) {

    return res.status(200).json({
        success: true,
        user: req.user
    });

}


module.exports = {
    register,
    login,
    getProfile
};