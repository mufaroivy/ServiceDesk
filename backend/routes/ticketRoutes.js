const express = require('express');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    createTicket,
    getTickets,
    getTicketById,
    assignTicket,
    updateTicketStatus,
    addComment,
    getTicketHistory
} = require('../controllers/ticketController');

const router = express.Router();

// All ticket operations require authentication
router.use(authenticate);

// Submit a ticket
router.post(
    '/',
    authorize('Requester', 'Service Administrator'),
    createTicket
);

// Retrieve accessible tickets
router.get('/', getTickets);

// Retrieve a specific ticket
router.get('/:id', getTicketById);

// Assign a ticket
router.patch(
    '/:id/assign',
    authorize('Service Administrator'),
    assignTicket
);

// Update ticket status
router.patch(
    '/:id/status',
    authorize(
        'Requester',
        'Service Administrator',
        'IT Personnel'
    ),
    updateTicketStatus
);

// Add ticket comments
router.post('/:id/comments', addComment);

// Retrieve ticket history
router.get('/:id/history', getTicketHistory);

module.exports = router;
