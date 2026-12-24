// Text of the public "/coding-club" page. Used twice: by pages/CodingClub.jsx
// in the browser, and by vite.config.js, which writes the same text into plain
// HTML at build time so search engines can read it without running the app.
// Keep this file free of imports that need a browser.

export const COLLEGE = 'Alipurduar Government Engineering and Management College';

export const CLUB = {
  path: '/coding-club',
  title: 'AGEMC Coding Club, Alipurduar | CodeSphere',
  description: `CodeSphere is the student coding club at ${COLLEGE} (AGEMC): events, hackathons, projects and placement practice.`,
  heading: 'The coding club at AGEMC',
  intro: `CodeSphere is the student coding club at ${COLLEGE} (AGEMC) in Alipurduar, West Bengal. Students learn to code together, build projects and prepare for placements.`,
};

export const ACTIVITIES = [
  { title: 'Events and hackathons', text: 'Workshops, contests and hackathons for students.' },
  { title: 'Projects and open source', text: 'Guided projects based on real local problems, build challenges, and a public GitHub organisation where first-time contributors are welcome.' },
  { title: 'Aptitude and placement practice', text: 'Topic-wise questions with solutions, timed mock tests and a five-question daily challenge.', to: '/aptitude', link: 'Practise aptitude' },
  { title: 'Recruitments and interviews', text: 'Open roles, internships and interview drives shared with the community.', to: '/recruitments', link: 'See open roles' },
];

export const FAQ = [
  { q: 'What is AGEMC?', a: `AGEMC is short for ${COLLEGE}, a government engineering college in Alipurduar, West Bengal. Some people also type it as AGMC.` },
  { q: 'Does AGEMC have a coding club?', a: 'Yes. CodeSphere is the student coding club at AGEMC. It runs events, hackathons, projects and a practice platform on this website.' },
  { q: 'Do I need to know coding before I join?', a: 'No. Beginners are welcome. Seniors help juniors, and the study guides and guided projects start from the basics.' },
  { q: 'How do I join CodeSphere?', a: 'Create a free account on this website, then follow the club on Instagram and LinkedIn for announcements.' },
  { q: 'Is this the official college website?', a: 'No. This is the website of the student coding club. For admissions, fees and college notices, visit the official college website.', href: 'https://agemc.ac.in/', link: 'Go to agemc.ac.in' },
];

export const PROFILES = [
  { name: 'Instagram', icon: 'bi-instagram', handle: '@codesphereagemc', url: 'https://www.instagram.com/codesphereagemc/' },
  { name: 'LinkedIn', icon: 'bi-linkedin', handle: 'codesphereagemc', url: 'https://www.linkedin.com/company/codesphereagemc/' },
  { name: 'GitHub', icon: 'bi-github', handle: 'codesphere-agemc', url: 'https://github.com/codesphere-agemc' },
  { name: 'Threads', icon: 'bi-threads', handle: '@codesphereagemc', url: 'https://www.threads.net/@codesphereagemc' },
];
