const express = require('express');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    exportTickets
} = require('../controllers/ticketExportController');

const router = express.Router();

router.get(
    '/',
    authenticate,
    authorize(
        'Service Administrator',
        'IT Personnel',
        'IT Department Manager',
        'Head of IT'
    ),
    exportTickets
);

module.exports = router;