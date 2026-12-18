const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { validatePassword } = require('../utils/passwordValidator');


// Verify current password before changing account details
async function withAccount(req, res, operation) {

    const { current_password } = req.body || {};

    if (
        typeof current_password !== 'string' ||
        !current_password ||
        Buffer.byteLength(current_password, 'utf8') > 72
    ) {
        return res.status(400).json({
            success: false,
            message: 'Enter your current password'
        });
    }

    let client;

    try {

        client = await pool.connect();

        await client.query('BEGIN');

        const result = await client.query(`
            SELECT *
            FROM public.users
            WHERE user_id = $1
            FOR UPDATE
        `, [req.user.user_id]);

        const account = result.rows[0];

        if (
            !account ||
            !account.is_active ||
            account.session_version !== req.user.session_version
        ) {
            await client.query('ROLLBACK');

            return res.status(401).json({
                success: false,
                message: 'Account or session unavailable'
            });
        }

        const passwordMatches = await bcrypt.compare(
            current_password,
            account.password_hash
        );

        if (!passwordMatches) {

            await client.query('ROLLBACK');

            return res.status(401).json({
                success: false,
                message: 'Current password is incorrect'
            });
        }

        await client.query(`
            SELECT set_config('app.user_id', $1, TRUE)
        `, [String(account.user_id)]);

        const response = await operation(client, account);

        await client.query('COMMIT');

        return res.status(200).json({
            success: true,
            ...response
        });

    } catch (error) {

        if (client) {
            await client.query('ROLLBACK');
        }

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Email address is already registered'
            });
        }

        if (error.status) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: 'Account update failed'
        });

    } finally {

        if (client) {
            client.release();
        }

    }

}


// Update personal information
async function updateProfile(req, res) {

    const {
        first_name,
        last_name,
        email,
        phone_number = ''
    } = req.body || {};

    if (
        [first_name, last_name, email, phone_number]
            .some(value => typeof value !== 'string')
        || !first_name.trim()
        || !last_name.trim()
        || !email.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: 'Complete all required fields'
        });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid email address'
        });
    }

    if (
        first_name.trim().length > 50 ||
        last_name.trim().length > 50 ||
        normalizedEmail.length > 255 ||
        phone_number.trim().length > 25
    ) {
        return res.status(400).json({
            success: false,
            message: 'One or more fields are too long'
        });
    }

    return withAccount(req, res, async (client, account) => {

        const emailChanged =
            account.email.toLowerCase() !== normalizedEmail;

        if (
            emailChanged &&
            (
                process.env.NODE_ENV === 'production' ||
                req.user.roles.includes('Super Administrator')
            )
        ) {
            const error = new Error(
                'Email changes for this account require administrator verification'
            );

            error.status = 403;
            throw error;
        }

        const result = await client.query(`
            UPDATE public.users

            SET
                first_name = $1,
                last_name = $2,
                email = $3,
                phone_number = $4,
                email_notifications_enabled =
                    CASE
                        WHEN $6::BOOLEAN THEN FALSE
                        ELSE email_notifications_enabled
                    END

            WHERE user_id = $5

            RETURNING
                user_id,
                first_name,
                last_name,
                email,
                phone_number,
                employee_number,
                department_id,
                email_notifications_enabled

        `, [
            first_name.trim(),
            last_name.trim(),
            normalizedEmail,
            phone_number.trim() || null,
            account.user_id,
            emailChanged
        ]);

        await client.query(`
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                entity_id,
                details
            )
            VALUES (
    $1::INTEGER,
    'profile.updated',
    'users',
    $1::INTEGER,
    jsonb_build_object(
        'email_changed', $2::BOOLEAN
    )
)
        `, [account.user_id, emailChanged]);

        return {
            message: emailChanged
                ? 'Profile updated. Email notifications require verification.'
                : 'Profile updated successfully',

            user: result.rows[0]
        };
    });

}


// Change the account password
async function changePassword(req, res) {

    const {
        current_password,
        new_password,
        confirm_password
    } = req.body || {};

    const errors = validatePassword(new_password);

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            message: errors[0],
            errors
        });
    }

    if (new_password !== confirm_password) {

        return res.status(400).json({
            success: false,
            message: 'Passwords do not match'
        });
    }

    if (new_password === current_password) {

        return res.status(400).json({
            success: false,
            message: 'Choose a different password'
        });
    }

    return withAccount(req, res, async (client, account) => {

        const passwordHash = await bcrypt.hash(
            new_password,
            12
        );

        await client.query(`
            UPDATE public.users

            SET
                password_hash = $1,
                session_version = session_version + 1

            WHERE user_id = $2

        `, [
            passwordHash,
            account.user_id
        ]);

        await client.query(`
            INSERT INTO public.audit_logs (
                user_id,
                action,
                entity_type,
                entity_id,
                details
            )
            VALUES (
    $1::INTEGER,
    'auth.password_changed',
    'users',
    $1::INTEGER,
    jsonb_build_object(
        'sessions_revoked', TRUE
    )
)
        `, [account.user_id]);

        return {
            message: 'Password changed. Please sign in again.'
        };
    });

}


module.exports = {
    updateProfile,
    changePassword
};