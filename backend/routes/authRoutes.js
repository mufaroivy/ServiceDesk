const express = require('express');

const {
    register,
    login,
    getProfile
} = require('../controllers/authController');

const {
    updateProfile,
    changePassword
} = require('../controllers/profileController');

const {
    authenticate
} = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);

router.post('/login', login);

router.get('/me', authenticate, getProfile);

router.patch('/profile', authenticate, updateProfile);

router.patch('/password', authenticate, changePassword);

module.exports = router;