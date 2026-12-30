// Stage 31: authenticated read-only Help Centre. Never query Gemini or expose ticket data.
const { pool } = require('../config/db');

async function getHelpCentre(req, res) {
    try {
        const [departments, categories, articles] = await Promise.all([
            pool.query(`SELECT department_id, department_name, description
                        FROM public.departments WHERE is_active = TRUE
                        ORDER BY department_name, department_id`),
            pool.query(`SELECT c.category_id, c.category_name, c.description,
                                d.department_id, d.department_name
                        FROM public.categories c
                        LEFT JOIN public.departments d ON d.department_id = c.department_id AND d.is_active = TRUE
                        WHERE c.is_active = TRUE AND (c.department_id IS NULL OR d.department_id IS NOT NULL)
                        ORDER BY c.category_name, c.category_id`),
            pool.query(`SELECT a.article_id, a.title, a.content, a.symptoms,
                                c.category_id, c.category_name, d.department_id, d.department_name
                        FROM public.knowledge_articles a
                        LEFT JOIN public.categories c ON c.category_id = a.category_id AND c.is_active = TRUE
                        LEFT JOIN public.departments d ON d.department_id = c.department_id AND d.is_active = TRUE
                        WHERE a.is_published = TRUE
                          AND (a.category_id IS NULL OR
                               (c.category_id IS NOT NULL AND (c.department_id IS NULL OR d.department_id IS NOT NULL)))
                        ORDER BY a.title, a.article_id`)
        ]);
        return res.json({
            success: true,
            data: { departments: departments.rows, categories: categories.rows, articles: articles.rows }
        });
    } catch (error) {
        console.error('Help Centre query failed:', error.code || 'unknown');
        return res.status(500).json({ success: false, message: 'Help Centre is temporarily unavailable.' });
    }
}
module.exports = { getHelpCentre };
