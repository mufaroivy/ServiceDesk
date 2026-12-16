const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

// Verify the user's authentication token
async function authenticate(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization ||
        !authorization.startsWith('Bearer ')) {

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
                r.role_name
            FROM users u
            INNER JOIN roles r
                ON u.role_id = r.role_id
            WHERE u.user_id = $1
        `, [decoded.sub]);

        if (
            result.rows.length === 0 ||
            !result.rows[0].is_active
        ) {
            return res.status(401).json({
                success: false,
                message: 'Account unavailable'
            });
        }

        req.user = result.rows[0];

        next();

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Authentication failed'
        });
    }
}

// Verify whether the user has an authorized role
function authorize(...allowedRoles) {
    return (req, res, next) => {

        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        if (!allowedRoles.includes(req.user.role_name)) {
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
