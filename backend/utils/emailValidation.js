// Common email syntax checks. No external lookup or ownership verification.
function normalizeEmail(value) {
    if (typeof value !== 'string') return '';
    const email = value.trim().toLowerCase();
    if (email.length > 254) return '';
    const parts = email.split('@');
    if (parts.length !== 2) return '';
    const [local, domain] = parts;
    if (!local || local.length > 64 ||
        !/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/.test(local) ||
        local.startsWith('.') || local.endsWith('.') || local.includes('..')) return '';
    const labels = domain.split('.');
    if (labels.length < 2 || labels.some(label =>
        !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return '';
    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(labels[labels.length-1])) return '';
    return email;
}
module.exports = { normalizeEmail };
