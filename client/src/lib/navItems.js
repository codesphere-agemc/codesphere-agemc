import { APP_COMING_SOON } from './appStatus';

// Top-level links and grouped sections (Learn / Discover / Community).
export const navItems = [
  { label: 'Home', path: '/' },
  {
    label: 'Learn',
    children: [
      { label: 'Coding Playground', path: '/playground', icon: 'bi-terminal', description: 'Code in 70+ languages in your browser' },
      { label: 'Reverse Coding', path: '/reverse-coding', icon: 'bi-arrow-repeat', description: 'See the output, rebuild the code' },
      { label: 'Materials', path: '/materials', icon: 'bi-journal-bookmark', description: 'Study guides and resources' },
      { label: 'Aptitude', path: '/aptitude', icon: 'bi-calculator', description: 'Placement aptitude: practice, mock tests, progress' },
      { label: 'Interview Experiences', path: '/interviews', icon: 'bi-chat-square-quote', description: 'What students were asked, round by round' },
    ],
  },
  {
    label: 'Discover',
    children: [
      { label: 'Project Hub', path: '/projects', icon: 'bi-rocket-takeoff', description: 'Build, import from GitHub and showcase' },
      { label: 'Hackathons', path: '/hackathons', icon: 'bi-trophy', description: 'Club hackathons + live ones from the web' },
      { label: 'Events', path: '/events', icon: 'bi-calendar-event', description: 'Workshops, talks and meetups' },
      { label: 'Tech News', path: '/news', icon: 'bi-newspaper', description: 'The weekly CodeSphere Tech Brief' },
      { label: 'Open Source', path: '/open-source', icon: 'bi-github', description: 'Contribute and find programs' },
      { label: 'Android App', path: '/app', icon: 'bi-phone', description: APP_COMING_SOON ? 'Coming soon' : 'Get CodeSphere on your phone' },
    ],
  },
  {
    label: 'Community',
    children: [
      { label: 'Discussion Forum', path: '/forum', icon: 'bi-chat-dots', description: 'Ask, share and discuss anything' },
      { label: 'Leaderboard', path: '/leaderboard', icon: 'bi-trophy', description: 'XP, streaks and badges' },
      { label: 'Results', path: '/results', icon: 'bi-clipboard-data', description: 'Hackathon, interview and contest scorecards' },
      { label: 'Recruitment & Interviews', path: '/recruitments', icon: 'bi-person-badge', description: 'Join a club or team: apply in one click' },
      { label: 'Internships & Professors', path: '/internships-professors', icon: 'bi-briefcase', description: 'Open internships, and who researches what' },
      { label: 'Alumni', path: '/alumni', icon: 'bi-mortarboard', description: 'Where past members are now, and questions to them' },
      { label: 'Team', path: '/team', icon: 'bi-people', description: 'The people behind CodeSphere' },
    ],
  },
  { label: 'Contact Us', path: '/contact' },
];
