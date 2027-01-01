const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { withTransaction } = require('../utils/transaction');
const { validatePassword } = require('../utils/passwordValidator');
const { normalizeEmail, getResetConfig, isEligibleRecipient, sendResetEmail } =
    require('../services/passwordResetEmail');

const GENERIC = 'If an eligible account exists, a password reset link will be sent. Check your inbox and spam folder.';
const INVALID = 'This reset link is invalid or has expired. Request a new link.';
const hashToken = value => crypto.createHash('sha256').update(value).digest('hex');
const emailHash = value => crypto.createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');

async function takeLimit(client, key, maximum) {
    const result = await client.query(`
        INSERT INTO public.password_reset_rate_limits AS rate
            (limit_key, window_start, request_count)
        VALUES ($1, CURRENT_TIMESTAMP, 1)
        ON CONFLICT (limit_key) DO UPDATE SET
            window_start = CASE
                WHEN rate.window_start <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                THEN CURRENT_TIMESTAMP ELSE rate.window_start END,
            request_count = CASE
                WHEN rate.window_start <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                THEN 1 ELSE rate.request_count + 1 END
        WHERE rate.window_start <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
           OR rate.request_count < $2
        RETURNING request_count
    `, [key, maximum]);
    return result.rows.length === 1;
}

async function forgotPassword(req, res) {
    const start = Date.now();
    res.set('Cache-Control', 'no-store');
    const config = getResetConfig();
    if (!config) return res.status(503).json({ success: false, message: 'Password recovery is not configured. Contact the Service Desk administrator.' });
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ success: false, message: 'Enter a valid email address.' });

    try {
        const issued = await withTransaction(async client => {
            // Persistent database-backed limits apply even across service restarts.
            if (!await takeLimit(client, 'forgot:global', 120)) return null;
            await client.query(`DELETE FROM public.password_reset_rate_limits
                WHERE limit_key LIKE 'forgot:email:%'
                AND window_start < CURRENT_TIMESTAMP - INTERVAL '1 day'`);
            if (!await takeLimit(client, 'forgot:email:' + emailHash(email), 3)) return null;
            const result = await client.query(`
                SELECT user_id, email, session_version, is_active
                FROM public.users WHERE LOWER(email) = $1 FOR UPDATE
            `, [email]);
            const user = result.rows[0];
            if (!user?.is_active || !isEligibleRecipient(email, config)) return null;
            const token = crypto.randomBytes(32).toString('hex');
            await client.query(`
                INSERT INTO public.password_reset_tokens
                    (user_id, token_hash, email_hash, session_version, expires_at)
                VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
                ON CONFLICT (user_id) DO UPDATE SET
                    token_hash = EXCLUDED.token_hash,
                    email_hash = EXCLUDED.email_hash,
                    session_version = EXCLUDED.session_version,
                    created_at = CURRENT_TIMESTAMP,
                    expires_at = EXCLUDED.expires_at
            `, [user.user_id, hashToken(token), emailHash(email), user.session_version]);
            return { token };
        });
        if (issued) {
            try {
                await sendResetEmail(config, email, issued.token);
            } catch {
                // Do not log recipient, plaintext token, provider body or credentials.
                console.error('Password recovery: email delivery failed');
            }
        }
    } catch {
        console.error('Password recovery: request failed');
        // A generic response avoids revealing whether a particular account exists.
    }
    // Similar response timing for eligible, unknown, limited and undeliverable accounts.
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 5500 - (Date.now() - start))));
    return res.status(200).json({ success: true, message: GENERIC });
}

async function resetPassword(req, res) {
    res.set('Cache-Control', 'no-store');
    const { token, new_password, confirm_password } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        return res.status(400).json({ success: false, message: INVALID });
    }
    const errors = validatePassword(new_password);
    if (errors.length) return res.status(400).json({ success: false, message: errors[0] });
    if (new_password !== confirm_password) return res.status(400).json({ success: false, message: 'Passwords do not match.' });

    try {
        const result = await withTransaction(async client => {
            if (!await takeLimit(client, 'reset:global', 120)) return 'limited';
            const digest = hashToken(token);
            // First find the candidate, then lock the account before the token.
            // Same lock order as issuance and the existing profile controller.
            const candidate = await client.query(`
                SELECT user_id FROM public.password_reset_tokens
                WHERE token_hash = $1 AND expires_at > clock_timestamp()
            `, [digest]);
            if (!candidate.rows.length) return 'invalid';
            const userId = candidate.rows[0].user_id;
            const accountResult = await client.query(`
                SELECT user_id, email, is_active, session_version
                FROM public.users WHERE user_id = $1 FOR UPDATE
            `, [userId]);
            const account = accountResult.rows[0];
            if (!account?.is_active) return 'invalid';
            const tokenResult = await client.query(`
                SELECT email_hash, session_version FROM public.password_reset_tokens
                WHERE user_id = $1 AND token_hash = $2
                    AND expires_at > clock_timestamp() FOR UPDATE
            `, [userId, digest]);
            const record = tokenResult.rows[0];
            if (!record || record.session_version !== account.session_version ||
                record.email_hash !== emailHash(account.email.toLowerCase())) return 'invalid';
            const passwordHash = await bcrypt.hash(new_password, 12);
            await client.query(`SELECT set_config('app.user_id', $1, TRUE)`, [String(userId)]);
            await client.query(`
                UPDATE public.users SET password_hash = $1, session_version = session_version + 1
                WHERE user_id = $2
            `, [passwordHash, userId]);
            await client.query('DELETE FROM public.password_reset_tokens WHERE user_id = $1', [userId]);
            await client.query(`
                INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
                VALUES ($1::integer, 'auth.password_reset', 'users', $1::integer, jsonb_build_object('sessions_revoked', TRUE))
            `, [userId]);
            return 'complete';
        });
        if (result === 'limited') return res.status(429).json({ success: false, message: 'Too many attempts. Try again in 15 minutes.' });
        if (result !== 'complete') return res.status(400).json({ success: false, message: INVALID });
        return res.json({ success: true, message: 'Password reset successfully. Sign in with your new password.' });
    } catch {
        console.error('Password recovery: reset failed');
        return res.status(500).json({ success: false, message: 'Unable to reset password. Try again later.' });
    }
}

module.exports = { forgotPassword, resetPassword };
