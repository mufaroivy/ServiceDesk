const ROLES = Object.freeze({
    SUPER_ADMIN: "Super Administrator",
    SERVICE_ADMIN: "Service Administrator",
    IT_PERSONNEL: "IT Personnel",
    IT_MANAGER: "IT Department Manager",
    HEAD_OF_IT: "Head of IT",
    REQUESTER: "Requester"
});


const ROLE_PRIORITY = Object.freeze([
    ROLES.SUPER_ADMIN,
    ROLES.SERVICE_ADMIN,
    ROLES.HEAD_OF_IT,
    ROLES.IT_MANAGER,
    ROLES.IT_PERSONNEL,
    ROLES.REQUESTER
]);


function isValidRole(role) {
    return Object.values(ROLES).includes(role);
}


function getDefaultRole(userRoles) {
    if (!Array.isArray(userRoles)) {
        return null;
    }

    return ROLE_PRIORITY.find(
        role => userRoles.includes(role)
    ) || null;
}


function hasRole(userRoles, requiredRole) {
    return Array.isArray(userRoles)
        && userRoles.includes(requiredRole);
}


module.exports = {
    ROLES,
    ROLE_PRIORITY,
    isValidRole,
    getDefaultRole,
    hasRole
};