const express = require('express');

const {
    getDepartments,
    getCategories,
    searchHelpCentre
} = require('../controllers/referenceController');

const router = express.Router();

router.get('/departments', getDepartments);

router.get('/categories', getCategories);

router.get('/help-centre', searchHelpCentre);

module.exports = router;