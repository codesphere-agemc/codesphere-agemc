// Words and formats shared by the admin Analytics page and the home cards.

export const STATUS = {
  good: { icon: 'bi-check-circle-fill', label: 'Healthy' },
  warning: { icon: 'bi-exclamation-triangle-fill', label: 'Busy' },
  critical: { icon: 'bi-x-octagon-fill', label: 'Needs attention' },
};

export const SECTION_NAMES = {
  home: 'Home page', events: 'Events', hackathons: 'Hackathons', projects: 'Projects', forum: 'Forum', aptitude: 'Aptitude',
  'reverse-coding': 'Reverse Coding', playground: 'Playground', materials: 'Study Guide', news: 'Tech News', leaderboard: 'Leaderboard',
  'open-source': 'Open Source', team: 'Team', updates: 'Updates', recruitments: 'Recruitment', results: 'Results', host: 'Host an event',
  contact: 'Contact', user: 'Profiles and dashboard', other: 'Other pages',
};

export const EMAIL_KINDS = { codes: 'Sign-up and reset codes', announcements: 'Announcements and events', reminders: 'Reminders', contact: 'Contact form' };

export const JOBS = {
  news: 'Collect tech news',
  hackathons: 'Collect hackathons',
  projects: 'Refresh project details from GitHub',
  'daily-practice': 'Daily practice email',
  'aptitude-daily': 'Aptitude reminder in the app',
  'bug-daily': 'Daily bug reminder in the app',
  'hunt-clue': 'Lost Commit clue notification',
  'section-spotlight': 'Weekly spotlight email',
};

// "good" when plenty is left; "critical" when announcements can no longer be sent.
export function quotaLevel(quota) {
  if (quota.bulkLeft <= 0) return 'critical';
  return quota.limit && quota.left < quota.limit * 0.4 ? 'warning' : 'good';
}

export const dayLabel = (day, options = { day: 'numeric', month: 'short' }) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { ...options, timeZone: 'Asia/Kolkata' });
export const clock = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
export const duration = (ms) => (ms === null || ms === undefined ? 'No data yet' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
