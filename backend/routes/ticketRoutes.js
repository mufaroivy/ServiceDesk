const express = require('express');
const { getHelpCentre } = require('../controllers/helpCentreController');
const { getAssistantReply, getAiRecommendation } = require('../controllers/ticketAiController');
const {
    getManagementDashboard,
    exportManagementDashboard
} = require('../controllers/managementDashboardController');
const { batchUploadMiddleware } = require('../services/ticketAttachmentService');
const {
    getDepartmentDashboard,
    exportDepartmentDashboard
} = require('../controllers/departmentDashboardController');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    getSubmissionCategories,
    createTicket,
    getTickets,
    getTicketById
} = require('../controllers/ticketController');

const {
    getAssignmentOptions,
    assignTicket
} = require('../controllers/ticketAssignmentController');

const {
    updateTicketStatus,
    addComment,
    getTicketHistory
} = require('../controllers/ticketLifecycleController');

const {
    uploadMiddleware,
    addAttachment,
    sendMessageWithAttachments,
    getAttachments,
    downloadAttachment,
    getEscalations,
    requestEscalation,
    reviewEscalation
} = require('../controllers/ticketExtrasController');

const router = express.Router();

const ticketParticipants = authorize(
    'Requester',
    'IT Personnel',
    'Service Administrator'
);

router.use(authenticate);


// Published knowledge and department guide (all authenticated roles).
router.get('/help-centre', getHelpCentre);

// Submission categories

router.get(
    '/categories',
    authorize(
        'Requester',
        'Service Administrator'
    ),
    getSubmissionCategories
);


// Stage 30: assistant and private advisory classification
router.post('/assistant', authorize('Requester', 'Service Administrator'), getAssistantReply);
router.get('/:id/ai-recommendation', authorize('Service Administrator'), getAiRecommendation);

// Create ticket

router.post(
    '/',
    authorize(
        'Requester',
        'Service Administrator'
    ),
    batchUploadMiddleware,
    createTicket
);


// Ticket list

router.get(
    '/',
    getTickets
);


// IT Personnel: current department aggregate and personal assignments.
router.get(
    '/department-dashboard',
    authorize('IT Personnel'),
    getDepartmentDashboard
);

router.get(
    '/department-dashboard/export',
    authorize('IT Personnel'),
    exportDepartmentDashboard
);

// Management reporting is independent of ticket-detail access.
const reportRoles = authorize(
    'IT Department Manager', 'Head of IT', 'Service Administrator'
);

router.get('/management-dashboard', reportRoles, getManagementDashboard);
router.get('/management-dashboard/export', reportRoles, exportManagementDashboard);

// Assignment options

router.get(
    '/:id/assignment-options',
    authorize('Service Administrator'),
    getAssignmentOptions
);


// History and conversation

router.get(
    '/:id/history',
    ticketParticipants,
    getTicketHistory
);

router.post(
    '/:id/comments',
    ticketParticipants,
    addComment
);


// Send one message with its supporting files.
router.post(
    '/:id/messages',
    ticketParticipants,
    batchUploadMiddleware,
    sendMessageWithAttachments
);

// Ticket attachments

router.get(
    '/:id/attachments',
    ticketParticipants,
    getAttachments
);

router.post(
    '/:id/attachments',
    ticketParticipants,
    uploadMiddleware,
    addAttachment
);

router.get(
    '/:id/attachments/:attachmentId/download',
    ticketParticipants,
    downloadAttachment
);


// Escalation requests

router.get(
    '/:id/escalations',
    authorize(
        'Requester',
        'Service Administrator'
    ),
    getEscalations
);

router.post(
    '/:id/escalations',
    authorize('Requester'),
    requestEscalation
);

router.patch(
    '/:id/escalations/:escalationId',
    authorize('Service Administrator'),
    reviewEscalation
);


// Individual ticket

router.get(
    '/:id',
    getTicketById
);


// Assign or reassign

router.patch(
    '/:id/assign',
    authorize('Service Administrator'),
    assignTicket
);


// Update status

router.patch(
    '/:id/status',
    ticketParticipants,
    updateTicketStatus
);

module.exports = router;