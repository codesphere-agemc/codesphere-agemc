// Internships & Professors (/internships-professors): public information, so
// no sign-in. Filled by utils/opportunities.js.
//   /internships?q&field&year&mode&sort&page
//   /professors?q&field&institute&btech&page
const express = require('express');
const { handle } = require('../utils/handle');
const { list } = require('../utils/opportunities');

const router = express.Router();

router.get('/internships', handle('Could not load the internships. Try again.', (req) => list('internships', req.query)));
router.get('/professors', handle('Could not load the professors. Try again.', (req) => list('professors', req.query)));

module.exports = router;
