function getTicketAccess(user, alias = 't') {
    switch (user.role_name) {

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

        case 'IT Department Manager':
            if (!user.department_id) {
                return {
                    condition: 'FALSE',
                    values: []
                };
            }

            return {
                condition: `${alias}.department_id = $1`,
                values: [user.department_id]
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
