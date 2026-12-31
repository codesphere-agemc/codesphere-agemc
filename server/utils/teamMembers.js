// Who is left out of the rankings (leaderboards and the half-year race are for
// students): confirmed alumni (utils/alumni.js) and the people who run CodeSphere. A member is on the team if they are on
// the Team page, or have the Admin staff role. The Team page isn't linked to
// accounts, so people are matched by full name, GitHub or LinkedIn. Their XP,
// badges and profile are not affected. RANKED_ANYWAY lists the exceptions.
const User = require('../models/User');
const CoreMember = require('../models/CoreMember');

const nameKey = (name) => String(name || '').toLowerCase()
  .replace(/^\s*(prof|dr|mr|mrs|ms)\b\.?\s*/, '')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
  .trim();
const handle = (pattern) => (link) => (pattern.exec(String(link || ''))?.[1] || '').toLowerCase();
const githubKey = handle(/github\.com\/([\w-]+)/i);
const linkedinKey = handle(/linkedin\.com\/in\/([^/?#\s]+)/i);

// On the Team page, but ranked like any student (names as on the Team page).
const RANKED_ANYWAY = new Set(['Prokash Ghosh'].map(nameKey));

// Does this account belong to one of these Team page entries?
function accountMatcher(team) {
  const keys = (list) => new Set(list.filter(Boolean));
  const names = keys(team.map((m) => nameKey(m.name)));
  const githubs = keys(team.map((m) => githubKey(m.githubLink)));
  const linkedins = keys(team.map((m) => linkedinKey(m.linkedinLink)));
  return (u) => names.has(nameKey(u.name))
    || githubs.has(githubKey(u.github))
    || githubs.has(String(u.githubConnection?.login || '').toLowerCase())
    || linkedins.has(linkedinKey(u.linkedin));
}

/** Set of user ids (strings) that are never ranked. */
async function teamMemberIds() {
  const [team, users] = await Promise.all([
    CoreMember.find().select('name githubLink linkedinLink').lean(),
    User.find().select('name github linkedin githubConnection.login staffRoles yearOfStudy').lean(),
  ]);
  const isRanked = (m) => RANKED_ANYWAY.has(nameKey(m.name));
  const onTeam = accountMatcher(team.filter((m) => !isRanked(m)));
  const rankedAnyway = accountMatcher(team.filter(isRanked));
  return new Set(users
    .filter((u) => u.yearOfStudy === 'Alumni' || (!rankedAnyway(u) && ((u.staffRoles || []).includes('admin') || onTeam(u))))
    .map((u) => String(u._id)));
}

module.exports = { teamMemberIds };
