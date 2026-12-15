// PostgreSQL database configuration

require('dotenv').config();

const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,

    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
});

// Handle unexpected database connection errors
pool.on('error', (error) => {
    console.error('Database pool error:', error.message);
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
    console.table(result.rows);
}

module.exports = {
    pool,
    testConnection
};
