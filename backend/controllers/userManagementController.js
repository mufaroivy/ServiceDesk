const { pool } = require('../config/db');

const SUPER_ADMIN = 'Super Administrator';
const SERVICE_ADMIN = 'Service Administrator';
const DEPARTMENT_ROLES = new Set(['IT Personnel', 'IT Department Manager']);

const MANAGEABLE_ROLES = [
    'Service Administrator',
    'IT Personnel',
    'IT Department Manager',
    'Head of IT'
];

function getManageableRoles(activeRole) {
    return activeRole === SUPER_ADMIN
        ? MANAGEABLE_ROLES
        : ['IT Personnel'];
}

async function getUsers(req, res) {
    try {
        const activeRole = req.user.role_name;

        const search = String(
            req.query.search || ''
        ).trim().slice(0, 255);

        const role = String(req.query.role || '');

        const page = Math.max(
            1,
            Math.min(
                100000,
                parseInt(req.query.page, 10) || 1
            )
        );

        const pageSize = 25;
        const offset = (page - 1) * pageSize;

        const conditions = [];
        const values = [];

        if (search) {
            values.push(`%${search}%`);

            conditions.push(`
                CONCAT_WS(
                    ' ',
                    u.first_name,
                    u.last_name,
                    u.email,
                    u.employee_number
                ) ILIKE $${values.length}
            `);
        }

        if (role) {
            values.push(role);

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM public.user_roles ur
                    INNER JOIN public.roles r
                        ON ur.role_id = r.role_id
                    WHERE ur.user_id = u.user_id
                    AND r.role_name = $${values.length}
                )
            `);
        }

        if (req.query.department_id) {
            const departmentId = Number(
                req.query.department_id
            );

            if (
                !Number.isInteger(departmentId) ||
                departmentId < 1 ||
                departmentId > 2147483647
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid department'
                });
            }

            values.push(departmentId);

            conditions.push(`
                u.department_id = $${values.length}
            `);
        }

        // Service Administrators cannot manage
        // other privileged accounts.

        if (activeRole === SERVICE_ADMIN) {
            conditions.push(`
                NOT EXISTS (
                    SELECT 1
                    FROM public.user_roles ur
                    INNER JOIN public.roles r
                        ON ur.role_id = r.role_id
                    WHERE ur.user_id = u.user_id
                    AND r.role_name IN (
                        'Super Administrator',
                        'Service Administrator',
                        'IT Department Manager',
                        'Head of IT'
                    )
                )
            `);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const result = await pool.query(`
            SELECT
                u.user_id,
                u.first_name,
                u.last_name,
                u.email,
                u.employee_number,
                u.department_id,
                u.is_active,
                d.department_name,

                ARRAY(
                    SELECT r.role_name
                    FROM public.user_roles ur
                    INNER JOIN public.roles r
                        ON ur.role_id = r.role_id
                    WHERE ur.user_id = u.user_id
                    ORDER BY r.role_name
                ) AS roles

            FROM public.users u

            LEFT JOIN public.departments d
                ON u.department_id = d.department_id

            ${where}

            ORDER BY
                u.first_name,
                u.last_name,
                u.user_id

            LIMIT $${values.length + 1}
            OFFSET $${values.length + 2}

        `, [...values, pageSize + 1, offset]);

        const departments = await pool.query(`
            SELECT
                department_id,
                department_name
            FROM public.departments
            WHERE is_active = TRUE
            ORDER BY department_name
        `);

        return res.json({
            success: true,
            users: result.rows.slice(0, pageSize),
            departments: departments.rows,
            manageableRoles: getManageableRoles(activeRole),
            page,
            hasMore: result.rows.length > pageSize
        });

    } catch (error) {
        console.error(
            'User management error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve registered users'
        });
    }
}

async function manageUserRole(req, res) {
    try {
        const targetId = Number(req.params.userId);

        const {
            role_name,
            action,
            department_id
        } = req.body || {};

        const activeRole = req.user.role_name;

        if (
            !Number.isInteger(targetId) ||
            targetId < 1 ||
            targetId > 2147483647
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID'
            });
        }

        if (!['grant', 'revoke'].includes(action)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid role management action'
            });
        }

        if (
            !getManageableRoles(activeRole)
                .includes(role_name)
        ) {
            return res.status(403).json({
                success: false,
                message: 'You cannot modify this role'
            });
        }

        let departmentId = null;

        if (
            action === 'grant' &&
            DEPARTMENT_ROLES.has(role_name)
        ) {
            departmentId = Number(department_id);

            if (
                !['string', 'number'].includes(typeof department_id) ||
                !Number.isInteger(departmentId) ||
                departmentId < 1 ||
                departmentId > 2147483647
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Please select a valid department'
                });
            }
        }

        await pool.query(`
            SELECT public.manage_user_role(
                $1::INTEGER,
                $2::TEXT,
                $3::INTEGER,
                $4::TEXT,
                $5::TEXT,
                $6::INTEGER
            )
        `, [
            req.user.user_id,
            activeRole,
            targetId,
            role_name,
            action,
            departmentId
        ]);

        return res.json({
            success: true,
            message: action === 'grant'
                ? 'Role and applicable department saved successfully.'
                : 'Role revoked successfully.'
        });

    } catch (error) {
        console.error(
            'Role management error:',
            error.message
        );

        const statusCodes = {
            '42501': 403,
            '22023': 400,
            'P0002': 404,
            '55000': 409
        };

        const status = statusCodes[error.code] || 500;

        return res.status(status).json({
            success: false,
            message: status === 500
                ? 'Unable to update user permissions'
                : error.message
        });
    }
}

module.exports = {
    getUsers,
    manageUserRole
};