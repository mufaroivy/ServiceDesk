// PostgreSQL database configuration

require('dotenv').config();

const { Pool } = require('pg');

const tlsSetting = process.env.DB_SSL || 'false';
if (!['true', 'false'].includes(tlsSetting)) {
    throw new Error('DB_SSL must be true or false');
}
const useTLS = tlsSetting === 'true';

const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    // Neon requires TLS; validate the database server certificate.
    // Never disable verification of the database server's certificate.
    ssl: useTLS ? { rejectUnauthorized: true } : false,

    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: useTLS ? 15000 : 5000
});

// Handle unexpected database connection errors
pool.on('error', (error) => {
    console.error('Database pool error:', error.code || 'DB_ERROR');
});

// Verify database connectivity
async function testConnection() {
    const result = await pool.query(`
        SELECT
            current_database() AS database_name,
            current_user AS username,
            inet_server_port() AS port,
            CURRENT_TIMESTAMP AS connected_at
    `);

    console.log('PostgreSQL connection successful!');
    if (process.env.NODE_ENV !== 'production') {
        console.table(result.rows);
    }
}

module.exports = {
    pool,
    testConnection
};
