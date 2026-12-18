async function queueTicketNotification(
    client,
    ticket,
    notificationType,
    message,
    recipientId = ticket.requester_id
) {

    const result = await client.query(`
        SELECT
            u.user_id,
            u.first_name,
            u.email,
            u.is_active,
            u.email_notifications_enabled
        FROM public.users u
        WHERE u.user_id = $1
        AND NOT EXISTS (
            SELECT 1
            FROM public.user_roles ur
            INNER JOIN public.roles r
                ON ur.role_id = r.role_id
            WHERE ur.user_id = u.user_id
            AND r.role_name = 'Super Administrator'
        )
    `, [recipientId]);

    if (result.rows.length === 0) {
        return false;
    }

    const recipient = result.rows[0];

    if (
        !recipient.is_active ||
        !recipient.email_notifications_enabled
    ) {
        return false;
    }

    const email = recipient.email.trim().toLowerCase();

    const domain = email.split('@').pop();

    // Exclude fictional demonstration addresses.

    if (
        domain === 'example.com' ||
        domain === 'example.net' ||
        domain === 'example.org' ||
        domain.endsWith('.example') ||
        domain.endsWith('.example.com') ||
        domain.endsWith('.example.net') ||
        domain.endsWith('.example.org')
    ) {
        return false;
    }

    const subject =
        `${ticket.reference_number} - ${notificationType}`;

    const body = `
Dear ${recipient.first_name},

${message}

Ticket Reference: ${ticket.reference_number}
Subject: ${ticket.title}
Current Status: ${ticket.status}

Sign in to the Service Desk to view your ticket updates.

Kind regards,
IT Service Desk

This is an automated notification.
    `.trim();

    await client.query(`
        INSERT INTO public.notifications (
            ticket_id,
            recipient_id,
            recipient_email,
            notification_type,
            subject,
            message
        )
        VALUES ($1, $2, $3, $4, $5, $6)
    `, [
        ticket.ticket_id,
        recipient.user_id,
        recipient.email,
        notificationType,
        subject,
        body
    ]);

    return true;
}

module.exports = {
    queueTicketNotification
};