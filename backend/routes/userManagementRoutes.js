const express = require('express');

const {
    authenticate,
    authorize
} = require('../middleware/authMiddleware');

const {
    getUsers,
    manageUserRole
} = require('../controllers/userManagementController');

const router = express.Router();

router.use(
    authenticate,
    authorize(
        'Super Administrator',
        'Service Administrator'
    )
);

router.get('/', getUsers);

router.patch(
    '/:userId/roles',
    manageUserRole
);

module.exports = router;