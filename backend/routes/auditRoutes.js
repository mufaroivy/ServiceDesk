const express = require('express');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    getAuditLogs,
    downloadAuditLogs
} = require('../controllers/auditController');

const router = express.Router();

router.use(
    authenticate,
    authorize(
        'Super Administrator',
        'Service Administrator'
    )
);

router.get('/export', downloadAuditLogs);

router.get('/', getAuditLogs);

module.exports = router;