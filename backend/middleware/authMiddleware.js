const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const {
    getDefaultRole,
    isValidRole,
    hasRole
} = require('../utils/roles');


// Verify the user's authentication token
async function authenticate(req, res, next) {

    const authorization = req.headers.authorization;

    if (
        !authorization ||
        !authorization.startsWith('Bearer ')
    ) {
        return res.status(401).json({
            success: false,
            message: 'Authentication required'
        });
    }

    const token = authorization.split(' ')[1];

    let decoded;

    try {

        decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );

        const userId = Number(decoded.sub);

        if (
            !Number.isInteger(userId) ||
            userId < 1 ||
            userId > 2147483647
        ) {
            throw new Error('Invalid user identifier');
        }

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token'
        });

    }

    try {

        const result = await pool.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name,
                u.email,
                u.department_id,
                u.is_active,
u.phone_number,
u.employee_number,
u.session_version,
u.email_notifications_enabled,

                ARRAY(
                    SELECT r.role_name
                    FROM public.user_roles ur

                    INNER JOIN public.roles r
                        ON ur.role_id = r.role_id

                    WHERE ur.user_id = u.user_id

                    ORDER BY r.role_name
                ) AS roles

            FROM public.users u
            WHERE u.user_id = $1

        `, [Number(decoded.sub)]);

        const user = result.rows[0];

        if (!user || !user.is_active) {
            return res.status(401).json({
                success: false,
                message: 'Account unavailable'
            });
        }

        if (decoded.session_version !== user.session_version) {

    return res.status(401).json({
        success: false,
        message: 'Session expired. Please sign in again.'
    });

}

        // Read the role selected by the user
        const requestedRole = req.get('X-Active-Role');

        const activeRole =
            requestedRole === undefined
                ? getDefaultRole(user.roles)
                : requestedRole;

        // Verify that the selected role was actually granted
        if (
            !isValidRole(activeRole) ||
            !hasRole(user.roles, activeRole)
        ) {
            return res.status(403).json({
                success: false,
                message: 'You are not authorized to use this role'
            });
        }

        req.user = {
            ...user,
            active_role: activeRole,

            // Maintain compatibility with existing controllers
            role_name: activeRole
        };

        next();

    } catch (error) {

        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: 'Authentication failed'
        });
    }

}


// Check whether the active role is authorized
function authorize(...allowedRoles) {

    return (req, res, next) => {

        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        if (!allowedRoles.includes(req.user.active_role)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied'
            });
        }

        next();
    };

}


module.exports = {
    authenticate,
    authorize
};