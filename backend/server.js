require('dotenv').config();

const express = require('express');

const {
    pool,
    testConnection
} = require('./config/db');

const referenceRoutes = require('./routes/referenceRoutes');
const authRoutes = require('./routes/authRoutes');
const ticketRoutes = require('./routes/ticketRoutes');

const app = express();

const PORT = Number(process.env.PORT || 5000);
// Keep local development on loopback. Render explicitly sets BIND_HOST.
const BIND_HOST = process.env.BIND_HOST || '127.0.0.1';

// Middleware
app.use(express.json());

// API home route
app.get('/', (req, res) => {
    res.json({
        application: 'Service Desk',
        version: '1.0.0',
        status: 'Running'
    });
});

// Database health check
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');

        res.status(200).json({
            success: true,
            server: 'Running',
            database: 'Connected'
        });

    } catch (error) {
        console.error(error.message);

        res.status(503).json({
            success: false,
            server: 'Running',
            database: 'Unavailable'
        });
    }
});

// Reference data routes
app.use('/api', referenceRoutes);
app.use('/api/auth', authRoutes);
app.use(
    '/api/audit-logs',
    require('./routes/auditRoutes')
);
app.use('/api/ticket-exports', require('./routes/ticketExportRoutes'));
app.use('/api/user-management', require('./routes/userManagementRoutes'));
app.use('/api/tickets', ticketRoutes);

// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found'
    });
});

// Start the backend after verifying the database
async function startServer() {
    try {
        if (
            !process.env.JWT_SECRET ||
            process.env.JWT_SECRET.length < 32
        ) {
            throw new Error('JWT_SECRET is missing or insufficiently secure');
        }
        if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
            throw new Error('PORT must be a valid TCP port');
        }
        if (!['127.0.0.1', '0.0.0.0'].includes(BIND_HOST)) {
            throw new Error('BIND_HOST must be 127.0.0.1 or 0.0.0.0');
        }
        if (BIND_HOST === '0.0.0.0') {
            if (process.env.NODE_ENV !== 'production') {
                throw new Error('Public hosting requires NODE_ENV=production');
            }
            if (process.env.DB_SSL !== 'true') {
                throw new Error('Cloud hosting requires DB_SSL=true');
            }
        }

        await testConnection();

        const server = app.listen(PORT, BIND_HOST, () => {
            console.log(`Service Desk API listening on ${BIND_HOST}:${PORT}`);
        });

        server.on('error', error => {
            console.error('HTTP server failed:', error.code || 'LISTEN_ERROR');
            process.exit(1);
        });
    } catch (error) {
        console.error('Failed to start server:');
        console.error(error.message);

        process.exit(1);
    }
}

startServer();
