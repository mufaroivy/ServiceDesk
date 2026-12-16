async function queueTicketNotification(
    client,
    ticket,
    notificationType,
    message
) {
    const result = await client.query(`
        SELECT
            user_id,
            first_name,
            email
        FROM users
        WHERE user_id = $1
    `, [ticket.requester_id]);

    if (result.rows.length === 0) {
        throw new Error('Ticket requester not found');
    }

    const requester = result.rows[0];

    const subject =
        `${ticket.reference_number} - ${notificationType}`;

    const body = `
Dear ${requester.first_name},

${message}

Ticket Reference: ${ticket.reference_number}
Issue: ${ticket.title}
Current Status: ${ticket.status}
Priority: ${ticket.priority}

Kind regards,
IT Service Desk

This is an automated notification.
    `.trim();

    await client.query(`
        INSERT INTO notifications (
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
        requester.user_id,
        requester.email,
        notificationType,
        subject,
        body
    ]);
}

module.exports = {
    queueTicketNotification
};
