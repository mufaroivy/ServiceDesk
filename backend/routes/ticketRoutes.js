const express = require('express');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    getSubmissionCategories,
    createTicket,
    getTickets,
    getTicketById,
    assignTicket,
    updateTicketStatus,
    addComment,
    getTicketHistory
} = require('../controllers/ticketController');

const router = express.Router();

router.use(authenticate);

// Categories for submitting tickets

router.get(
    '/categories',
    authorize('Requester', 'Service Administrator'),
    getSubmissionCategories
);

// Create a ticket

router.post(
    '/',
    authorize('Requester', 'Service Administrator'),
    createTicket
);

// Retrieve accessible tickets

router.get('/', getTickets);

// Retrieve one ticket

router.get('/:id', getTicketById);

// Assign or reassign tickets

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

// Add comments

router.post(
    '/:id/comments',
    authorize(
        'Requester',
        'Service Administrator',
        'IT Personnel'
    ),
    addComment
);

// Retrieve ticket history

router.get(
    '/:id/history',
    getTicketHistory
);

module.exports = router;