'use strict';

const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX_ATTEMPTS = 3;
const SUPER_EMAIL = 'mufaromuzunze7@gmail.com';
const POLL_MS = 5000;
const LEASE_MINUTES = 5;

function normalizeEmail(value) {
    return String(value || '').trim().toLowerCase();
}

function realEmail(value) {
    const email = normalizeEmail(value);
    if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) return false;
    const domain = email.split('@').at(-1);
    const reserved = ['example.com','example.net','example.org','localhost'];
    if (reserved.some(item => domain === item || domain.endsWith('.' + item))) return false;
    return !/\.(example|test|invalid|localhost|local)$/.test(domain);
}

function readConfig(env) {
    if (env.EMAIL_ENABLED !== 'true') throw new Error('Set EMAIL_ENABLED=true to start the email worker.');
    const sender = normalizeEmail(env.EMAIL_SMTP_USER);
    const password = String(env.EMAIL_SMTP_APP_PASSWORD || '').replace(/\s/g, '');
    if (!realEmail(sender) || !/^[a-zA-Z0-9]{16}$/.test(password)) {
        throw new Error('Configure EMAIL_SMTP_USER and the 16-character Google app password in backend/.env.');
    }
    const allow = new Set(String(env.EMAIL_ALLOWED_RECIPIENTS || '').split(',').map(normalizeEmail).filter(Boolean));
    if (!allow.size || [...allow].some(email => !realEmail(email) || email === SUPER_EMAIL)) {
        throw new Error('Set EMAIL_ALLOWED_RECIPIENTS to verified real test addresses. The Super Administrator is excluded.');
    }
    const activation = String(env.EMAIL_DELIVERY_START_AT || '');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(activation)) {
        throw new Error('Set EMAIL_DELIVERY_START_AT to the UTC timestamp returned by pgAdmin.');
    }
    const at = new Date(activation);
    if (!Number.isFinite(at.getTime()) || at.getTime() > Date.now() + 60000) {
        throw new Error('EMAIL_DELIVERY_START_AT must be a valid UTC timestamp that is not in the future.');
    }
    const url = new URL(env.EMAIL_APP_URL || 'http://localhost:3000');
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) ||
        url.username || url.password || url.search || url.hash) {
        throw new Error('EMAIL_APP_URL must be HTTPS or the local development URL without credentials.');
    }
    return { sender, password, allow, at: at.toISOString(), appUrl: url.origin + '/tickets' };
}

function sameId(left, right) {
    return left != null && right != null && String(left) === String(right);
}

// Re-check against authoritative database values immediately before SMTP.
function suppressionReason(row, config) {
    if (!row || !row.user_id || !row.reference_number) return 'Recipient or ticket unavailable';
    if (!row.is_active || !row.email_notifications_enabled) return 'Recipient notifications disabled or account inactive';
    const current = normalizeEmail(row.current_email);
    const queued = normalizeEmail(row.recipient_email);
    if (row.is_super || current === SUPER_EMAIL || queued === SUPER_EMAIL) return 'Super Administrator excluded';
    if (!realEmail(current) || !realEmail(queued)) return 'Dummy or invalid recipient address';
    if (current !== queued) return 'Recipient email changed; original notification suppressed';
    if (!config.allow.has(current)) return 'Recipient not in approved test allowlist';
    const requester = sameId(row.recipient_id, row.requester_id);
    const assigned = sameId(row.recipient_id, row.assigned_to) && row.is_it;
    if (!requester && !assigned) return 'Recipient no longer has requester or assigned IT access';
    return null;
}

function safeMessage(row, config) {
    // Do not forward historical message/subject fields: they may contain internal data.
    const event = String(row.notification_type || '').toLowerCase().trim();
    let label = 'Ticket update';
    let body = 'There is new activity on your Service Desk ticket.';
    if (event.includes('submitted') || event.includes('created')) {
        label = 'Ticket received';
        body = 'Your ticket has been received by the Service Desk and is awaiting review or processing.';
    } else if (event.includes('assign')) {
        label = 'Assignment update';
        body = sameId(row.assigned_to, row.recipient_id) && !sameId(row.requester_id, row.recipient_id)
            ? 'A ticket has been assigned to you. Sign in to see the assignment and supporting information.'
            : 'The Service Desk has updated the handling of your ticket.';
    } else if (event.includes('reopen')) {
        label = 'Ticket reopened';
        body = 'A ticket has been reopened. Sign in to view the latest activity.';
    } else if (event.includes('escalation')) {
        label = 'Escalation update';
        body = 'The Service Desk has updated the escalation request. Sign in to see the feedback.';
    } else if (event.includes('reply') || event.includes('comment') || event.includes('message')) {
        label = 'New reply';
        body = 'There is a new public reply on your ticket. Sign in to view the message and any attachments.';
    } else if (event.includes('resolv')) {
        label = 'Resolution update';
        body = 'A resolution update is available. Sign in to see the latest feedback.';
    } else if (event.includes('clos')) {
        label = 'Closure update';
        body = 'A closure update is available. Sign in to see the current ticket status.';
    } else if (event.includes('status') || event.includes('progress')) {
        label = 'Status update';
        body = 'Your ticket status has been updated.';
    }
    const ref = /^[a-zA-Z0-9_-]{1,50}$/.test(String(row.reference_number))
        ? row.reference_number : 'Service Desk ticket';
    const statuses = ['New','Assigned','In Progress','Pending','Resolved','Closed','Reopened','Cancelled'];
    const status = statuses.includes(row.status) ? row.status : 'See ticket';
    return {
        from: { name: 'Service Desk', address: config.sender },
        to: normalizeEmail(row.current_email),
        subject: ref + ' | ' + label,
        text: [
            'Hello,', '', body, '', 'Ticket reference: ' + ref,
            'Current status: ' + status, '', 'Track your ticket: ' + config.appUrl, '',
            'Sign in to read the full details. For your privacy, internal notes, attachments,',
            'priority and department are not included in this email.', '',
            'Kind regards,', 'IT Service Desk', '', 'This is an automated notification.'
        ].join('\n'),
        messageId: '<servicedesk-notification-' + row.notification_id + '@' + config.sender.split('@').at(-1) + '>'
    };
}

function safeSmtpError(error) {
    const code = /^[A-Z0-9_-]{1,40}$/.test(String(error?.code || '')) ? error.code : 'SMTP_ERROR';
    const response = Number(error?.responseCode);
    return code + (Number.isInteger(response) && response >= 400 && response < 600 ? ' (SMTP ' + response + ')' : '');
}

function retryDecision(error, attempts) {
    // Retry explicit temporary SMTP rejections. A connection loss during DATA
    // is ambiguous, so do not automatically repeat that send.
    const code = Number(error?.responseCode);
    if (Number.isInteger(code) && code >= 400 && code < 500 && attempts < MAX_ATTEMPTS) {
        return { status: 'Pending', delaySeconds: attempts === 1 ? 60 : 300,
            reason: 'Temporary rejection: ' + safeSmtpError(error) };
    }
    return { status: 'Failed', delaySeconds: 0,
        reason: code >= 400 && code < 600
            ? 'SMTP rejected or retry limit reached: ' + safeSmtpError(error)
            : 'Delivery outcome uncertain; review before retrying: ' + safeSmtpError(error) };
}

async function claim(pool, config) {
    const token = randomUUID();
    const result = await pool.query(`
        WITH candidate AS (
            SELECT notification_id
            FROM public.notifications
            WHERE delivery_status = 'Pending' AND attempts < $1::INTEGER
              AND created_at >= $2::TIMESTAMPTZ
              AND next_attempt_at <= CURRENT_TIMESTAMP
            ORDER BY created_at, notification_id
            LIMIT 1 FOR UPDATE SKIP LOCKED
        )
        UPDATE public.notifications n
        SET delivery_status = 'Processing', attempts = n.attempts + 1,
            processing_token = $3::UUID, processing_started_at = CURRENT_TIMESTAMP,
            error_message = NULL
        FROM candidate c
        WHERE n.notification_id = c.notification_id
        RETURNING n.notification_id, n.attempts, n.processing_token
    `, [MAX_ATTEMPTS, config.at, token]);
    return result.rows[0] || null;
}

async function readRecipient(pool, job) {
    const result = await pool.query(`
        SELECT n.notification_id, n.ticket_id, n.recipient_id, n.recipient_email,
            n.notification_type, n.attempts,
            u.user_id, u.email AS current_email, u.is_active, u.email_notifications_enabled,
            t.reference_number, t.status, t.requester_id, t.assigned_to,
            EXISTS (
                SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.role_id = ur.role_id
                WHERE ur.user_id = u.user_id AND r.role_name = 'Super Administrator'
            ) AS is_super,
            EXISTS (
                SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.role_id = ur.role_id
                WHERE ur.user_id = u.user_id AND r.role_name = 'IT Personnel'
            ) AS is_it
        FROM public.notifications n
        LEFT JOIN public.users u ON u.user_id = n.recipient_id
        LEFT JOIN public.tickets t ON t.ticket_id = n.ticket_id
        WHERE n.notification_id = $1::BIGINT AND n.processing_token = $2::UUID
            AND n.delivery_status = 'Processing'
    `, [job.notification_id, job.processing_token]);
    return result.rows[0] || null;
}

async function finish(pool, job, outcome) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(`
            UPDATE public.notifications
            SET delivery_status = $3::VARCHAR, error_message = $4::TEXT,
                next_attempt_at = CASE WHEN $3::VARCHAR = 'Pending'
                    THEN CURRENT_TIMESTAMP + ($5::INTEGER * INTERVAL '1 second') ELSE next_attempt_at END,
                sent_at = CASE WHEN $3::VARCHAR = 'Sent' THEN CURRENT_TIMESTAMP ELSE sent_at END,
                smtp_message_id = CASE WHEN $3::VARCHAR = 'Sent' THEN $6::TEXT ELSE smtp_message_id END,
                processing_token = NULL, processing_started_at = NULL
            WHERE notification_id = $1::BIGINT AND processing_token = $2::UUID
                AND delivery_status = 'Processing'
            RETURNING ticket_id, recipient_id
        `, [job.notification_id, job.processing_token, outcome.status, outcome.reason || null,
            outcome.delaySeconds || 0, outcome.messageId || null]);
        if (result.rowCount !== 1) throw new Error('Notification claim no longer valid.');
        const action = {Sent:'EMAIL_SENT',Skipped:'EMAIL_SKIPPED',Failed:'EMAIL_FAILED',Pending:'EMAIL_RETRY_SCHEDULED'}[outcome.status];
        await client.query(`
            INSERT INTO public.audit_logs(user_id,action,entity_type,entity_id,details)
            VALUES (NULL,$1::VARCHAR,'notification',$2::BIGINT,$3::JSONB)
        `, [action, job.notification_id, JSON.stringify({
            ticket_id: result.rows[0].ticket_id, recipient_id: result.rows[0].recipient_id,
            outcome: outcome.status, attempts: job.attempts, reason: outcome.reason || null
        })]);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

async function processJob(pool, transporter, job, config) {
    const row = await readRecipient(pool, job);
    if (!row) return;
    const reason = suppressionReason(row, config);
    if (reason) {
        await finish(pool, job, {status:'Skipped',reason});
        console.log('Notification ' + job.notification_id + ': Skipped (' + reason + ')');
        return;
    }
    let info;
    try {
        info = await transporter.sendMail(safeMessage(row, config));
    } catch (error) {
        const outcome = retryDecision(error, job.attempts);
        await finish(pool, job, outcome);
        console.log('Notification ' + job.notification_id + ': ' + outcome.status + ' (' + outcome.reason + ')');
        return;
    }
    const accepted = Array.isArray(info.accepted) &&
        info.accepted.some(email => normalizeEmail(email) === normalizeEmail(row.current_email));
    if (!accepted) {
        await finish(pool, job, {status:'Failed',reason:'SMTP did not confirm acceptance; review before retrying'});
        console.log('Notification ' + job.notification_id + ': Failed (SMTP acceptance not confirmed)');
        return;
    }
    // If DB finalisation fails after SMTP acceptance, leave Processing. A stale
    // record is later marked uncertain rather than re-sent automatically.
    await finish(pool, job, {status:'Sent',messageId:info.messageId || null});
    console.log('Notification ' + job.notification_id + ': Sent (accepted by SMTP)');
}

async function reconcile(pool, config) {
    // Do not send historic records from before explicit activation.
    // Never automatically resend a stale Processing row: SMTP may already have accepted it.
    const result = await pool.query(`
        WITH old AS (
            UPDATE public.notifications SET delivery_status = 'Skipped',
                error_message = 'Before email activation; not sent',
                processing_token = NULL, processing_started_at = NULL
            WHERE delivery_status = 'Pending' AND created_at < $1::TIMESTAMPTZ
            RETURNING notification_id
        ), stale AS (
            UPDATE public.notifications SET delivery_status = 'Failed',
                error_message = 'Delivery outcome unknown after interrupted worker; manual review required',
                processing_token = NULL, processing_started_at = NULL
            WHERE delivery_status = 'Processing' AND (
                processing_started_at IS NULL OR
                processing_started_at < CURRENT_TIMESTAMP - ($2::INTEGER * INTERVAL '1 minute')
            )
            RETURNING notification_id
        ), exhausted AS (
            UPDATE public.notifications SET delivery_status = 'Failed',
                error_message = 'Retry limit reached'
            WHERE delivery_status = 'Pending' AND created_at >= $1::TIMESTAMPTZ AND attempts >= $3::INTEGER
            RETURNING notification_id
        ), audit AS (
            INSERT INTO public.audit_logs(user_id,action,entity_type,entity_id)
            SELECT NULL::INTEGER, 'EMAIL_SKIPPED', 'notification', notification_id FROM old
            UNION ALL SELECT NULL::INTEGER, 'EMAIL_FAILED', 'notification', notification_id FROM stale
            UNION ALL SELECT NULL::INTEGER, 'EMAIL_FAILED', 'notification', notification_id FROM exhausted
            RETURNING log_id
        )
        SELECT (SELECT COUNT(*) FROM old) AS skipped,
               (SELECT COUNT(*) FROM stale) AS interrupted,
               (SELECT COUNT(*) FROM exhausted) AS exhausted,
               (SELECT COUNT(*) FROM audit) AS audited
    `, [config.at, LEASE_MINUTES, MAX_ATTEMPTS]);
    const counts = result.rows[0];
    if (counts && Number(counts.audited)) console.log('Queue reconciliation: ' +
        counts.skipped + ' historical skipped, ' + counts.interrupted + ' interrupted, ' + counts.exhausted + ' exhausted.');
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    require('dotenv').config({path:path.resolve(__dirname,'../.env')});
    const config = readConfig(process.env);
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
        host:'smtp.gmail.com', port:465, secure:true,
        auth:{user:config.sender,pass:config.password},
        connectionTimeout:20000, greetingTimeout:20000, socketTimeout:60000,
        logger:false, debug:false
    });
    try {
        await transporter.verify();
    } catch(error) {
        console.error('SMTP verification failed: ' + safeSmtpError(error));
        process.exitCode = 1;
        return;
    }
    console.log('SMTP connection and authentication verified.');
    if (process.argv.includes('--verify')) {
        console.log('Verification only: no emails were sent and no queue records were changed.');
        return;
    }

    const { pool } = require('../config/db');
    let stopping = false;
    const stop = () => { stopping = true; console.log('Stopping after the current operation...'); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    try {
        await reconcile(pool, config);
        console.log('Email worker running in allowlist-only mode. Polling every 5 seconds.');
        let nextReconcile = Date.now() + 60000;
        while (!stopping) {
            if (Date.now() >= nextReconcile) {
                await reconcile(pool, config);
                nextReconcile = Date.now() + 60000;
            }
            const job = await claim(pool, config);
            if (job) {
                await processJob(pool, transporter, job, config);
                if (!stopping) await sleep(1000);
            } else if (!stopping) {
                await sleep(POLL_MS);
            }
        }
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    main().catch(error => {
        // Configuration and database errors are local diagnostic output. Never print
        // raw SMTP authentication errors or the app password.
        console.error('Email worker stopped: ' + (error?.code ? safeSmtpError(error) : error.message));
        process.exitCode = 1;
    });
}

module.exports = { realEmail, readConfig, suppressionReason, safeMessage, retryDecision, claim, processJob };
