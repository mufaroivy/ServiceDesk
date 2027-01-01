const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value) {
    if (typeof value !== 'string') return '';
    const email = value.trim().toLowerCase();
    return email.length <= 255 && EMAIL.test(email) ? email : '';
}

function getResetConfig(env = process.env) {
    if (env.PASSWORD_RESET_EMAIL_ENABLED !== 'true') return null;
    try {
        const url = new URL(env.PASSWORD_RESET_APP_URL);
        const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        const production = env.NODE_ENV === 'production';
        if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
            (url.protocol !== 'https:' && !(local && !production && url.protocol === 'http:')) ||
            (production && local)) return null;
        const apiKey = (env.RESEND_API_KEY || '').trim();
        const from = (env.PASSWORD_RESET_FROM_EMAIL || '').trim();
        const raw = (env.PASSWORD_RESET_ALLOWED_RECIPIENTS || '').trim();
        const allowed = raw === '*' ? '*' : raw.split(',').map(normalizeEmail).filter(Boolean);
        if (!apiKey || !from || (allowed !== '*' && !allowed.length)) return null;
        return { origin: url.origin, apiKey, from, allowed };
    } catch {
        return null;
    }
}

function isEligibleRecipient(email, config) {
    const domain = email.split('@')[1] || '';
    if (!domain || domain === 'example.com' || domain === 'example.org' ||
        domain === 'example.net' || /\.(example|invalid|test|localhost)$/.test(domain)) return false;
    return config.allowed === '*' || config.allowed.includes(email);
}

async function sendResetEmail(config, email, token, fetchImpl = fetch) {
    // Fragment stays out of ordinary HTTP request URLs and server access logs.
    const link = config.origin + '/reset-password#token=' + encodeURIComponent(token);
    const result = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: 'Bearer ' + config.apiKey,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            from: config.from,
            to: [email],
            subject: 'Reset your Service Desk password',
            text: 'Use this link within 15 minutes to reset your Service Desk password:\n\n' +
                link + '\n\nIf you did not request this change, ignore this email.'
        }),
        signal: AbortSignal.timeout(4500)
    });
    if (!result.ok) throw new Error('RESET_EMAIL_DELIVERY_FAILED');
}

module.exports = { normalizeEmail, getResetConfig, isEligibleRecipient, sendResetEmail };
