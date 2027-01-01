// Internships & Professors (/internships-professors): public information, so
// no sign-in. Filled by utils/opportunities.js.
const express = require('express');
const { handle } = require('../utils/handle');
const { list } = require('../utils/opportunities');

const router = express.Router();

router.get('/internships', handle('Could not load the internships. Try again.', () => list('internships')));
router.get('/professors', handle('Could not load the professors. Try again.', () => list('professors')));

module.exports = router;
