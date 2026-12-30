function serializeTicket(user, ticket) {

    const role =
        user.active_role || user.role_name;

    if (role !== 'Requester') {
        return ticket;
    }

    return {
        ticket_id: ticket.ticket_id,
        reference_number: ticket.reference_number,
        title: ticket.title,
        description: ticket.description,
        category_id: ticket.category_id,
        category_name: ticket.category_name,
        status: ticket.status,
        created_at: ticket.created_at,
        updated_at: ticket.updated_at,
        resolved_at: ticket.resolved_at,
        closed_at: ticket.closed_at,
        resolution_summary:
            ticket.resolution_summary || null
    };
}

module.exports = {
    serializeTicket
};