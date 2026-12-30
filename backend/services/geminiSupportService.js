// Stage 30.11: bounded, opt-in Gemini failover. No SDK or raw issue logging.
const windows = new Map();
const cooldowns = new Map();
let globalWindow = { start: 0, count: 0 };
const validModel = value => /^[a-zA-Z0-9._-]{1,100}$/.test(value || '');
function models() {
    return [...new Set([process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(validModel))];
}
function enabled() {
    return process.env.AI_ENABLED === 'true' && !!process.env.GEMINI_API_KEY && models().length > 0;
}
function sensitive(text) {
    return /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:password|passcode|pin|token|secret|api.key)\s*[:=]\s*\S+|\bbearer\s+\S+|\b(?:\+?263|0)\d{9}\b/i.test(text);
}
function allowCall(userId) {
    const now = Date.now();
    for (const [key, entry] of windows) if (now - entry.start >= 600000) windows.delete(key);
    if (now - globalWindow.start >= 60000) globalWindow = { start: now, count: 0 };
    const key = String(userId);
    const entry = windows.get(key) || { start: now, count: 0 };
    if (entry.count >= 10 || globalWindow.count >= 30 || (windows.size >= 5000 && !windows.has(key))) return false;
    entry.count++;
    globalWindow.count++;
    windows.set(key, entry);
    return true;
}
async function generateJson(userId, consent, text, instruction, schema) {
    if (!consent) return { data: null, status: 'local_selected' };
    if (!enabled()) return { data: null, status: 'not_configured' };
    if (sensitive(text)) return { data: null, status: 'privacy_check' };
    let lastStatus = 'unavailable';
    for (const model of models()) {
        if ((cooldowns.get(model) || 0) > Date.now()) continue;
        if (!allowCall(userId)) return { data: null, status: 'rate_limit' };
        try {
            const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
                body: JSON.stringify({ model, store: false,
                    input: instruction + '\n\nUNTRUSTED ISSUE DATA (JSON):\n' + text,
                    response_format: { type: 'text', mime_type: 'application/json', schema } }),
                signal: AbortSignal.timeout(12000)
            });
            if (!response.ok) {
                console.warn('Gemini', model, 'HTTP', response.status);
                lastStatus = 'unavailable';
                if ([401, 403].includes(response.status)) return { data: null, status: 'configuration_error' };
                if ([429, 500, 502, 503, 504].includes(response.status)) cooldowns.set(model, Date.now() + 60000);
                // For model-specific errors or transient load, try the configured backup once.
                if ([400, 404, 408, 429, 500, 502, 503, 504].includes(response.status)) continue;
                return { data: null, status: 'unavailable' };
            }
            const payload = await response.json();
            const output = payload.steps?.filter(s => s.type === 'model_output').flatMap(s => s.content || []).filter(c => c.type === 'text').map(c => c.text || '').join('');
            if (payload.status !== 'completed' || !output) {
                lastStatus = 'invalid_response';
                continue;
            }
            let data;
            try { data = JSON.parse(output); } catch { lastStatus = 'invalid_response'; continue; }
            if (!data || typeof data !== 'object' || Array.isArray(data)) { lastStatus = 'invalid_response'; continue; }
            console.info('Gemini', model, 'completed');
            return { data, model, status: 'online' };
        } catch (err) {
            console.warn('Gemini', model, err?.name === 'TimeoutError' ? 'timeout' : 'connection or response error');
            cooldowns.set(model, Date.now() + 30000);
        }
    }
    return { data: null, status: lastStatus };
}
module.exports = { generateJson, enabled, sensitive };
