const { pool } = require('../config/db');

// Retrieve active IT departments
async function getDepartments(req, res) {
    try {
        const result = await pool.query(`
            SELECT
                department_id,
                department_name,
                description
            FROM departments
            WHERE is_active = TRUE
            ORDER BY department_name
        `);

        res.status(200).json({
            success: true,
            count: result.rowCount,
            data: result.rows
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve departments'
        });
    }
}

// Retrieve active ticket categories
async function getCategories(req, res) {
    try {
        const result = await pool.query(`
            SELECT *
            FROM vw_help_centre
            ORDER BY category_name
        `);

        res.status(200).json({
            success: true,
            count: result.rowCount,
            data: result.rows
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve categories'
        });
    }
}

// Search the Help Centre
async function searchHelpCentre(req, res) {
    try {
        const search = req.query.search || '';

        if (typeof search !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Invalid search parameter'
            });
        }

        const result = await pool.query(`
            SELECT *
            FROM vw_help_centre
            WHERE category_name ILIKE $1
               OR description ILIKE $1
               OR department_name ILIKE $1
            ORDER BY category_name
        `, [`%${search}%`]);

        res.status(200).json({
            success: true,
            count: result.rowCount,
            data: result.rows
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            success: false,
            message: 'Help Centre search failed'
        });
    }
}

module.exports = {
    getDepartments,
    getCategories,
    searchHelpCentre
};
