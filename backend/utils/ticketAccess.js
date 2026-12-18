function getTicketAccess(user, alias = 't') {

    const role = user.active_role || user.role_name;

    switch (role) {

        case 'Service Administrator':
            return {
                condition: 'TRUE',
                values: []
            };

        case 'Requester':
            return {
                condition: `${alias}.requester_id = $1`,
                values: [user.user_id]
            };

        case 'IT Personnel':
            return {
                condition: `${alias}.assigned_to = $1`,
                values: [user.user_id]
            };

        default:
            return {
                condition: 'FALSE',
                values: []
            };
    }
}

module.exports = {
    getTicketAccess
};