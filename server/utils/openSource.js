// GitHub contributions to the CodeSphere repo: pull requests and commits per
// author, matched to CodeSphere members by their connected GitHub account or
// the GitHub link on their profile.
//
// Every merged pull request earns XP_PER_MERGED_PR: double the biggest reward
// for solving a problem (a Hard daily bug gives 30 XP). That XP counts in total
// XP, the weekly board and the half-year race (by the date it was merged).

const User = require('../models/User');

const OS_REPO = process.env.OPEN_SOURCE_REPO || 'codesphere-agemc/codesphere-agemc';
const XP_PER_MERGED_PR = 60;
const CACHE_MS = 10 * 60 * 1000;
const MAX_PAGES = 10;
// Totals elsewhere wait at most this long for a cold GitHub fetch.
const QUICK_WAIT_MS = 3000;

let cache = null; // { at, pulls, contributors }
let inflight = null;

// Reads every page of a GitHub list endpoint (up to MAX_PAGES).
async function fetchAllPages(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'CodeSphere-Leaderboard', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const items = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await fetch(
      `https://api.github.com/repos/${OS_REPO}/${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`,
      { headers, signal: AbortSignal.timeout(10000) },
    );
    if (response.status === 204) break; // empty repo
    if (!response.ok) throw new Error(`GitHub responded ${response.status}`);
    const batch = await response.json();
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

function refresh() {
  if (!inflight) {
    inflight = Promise.all([
      fetchAllPages('pulls?state=all'),
      // Commits per author on the default branch.
      fetchAllPages('contributors').catch(() => []),
    ])
      .then(([pulls, contributors]) => {
        cache = { at: Date.now(), pulls, contributors };
        return cache;
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

/**
 * Pull requests and contributors, cached for 10 minutes.
 * wait: true waits for GitHub (and throws if it fails with nothing cached);
 * otherwise a cold fetch is awaited for at most QUICK_WAIT_MS, and stale or
 * empty data is used rather than an error.
 */
async function githubData({ wait = false } = {}) {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  // Test runs never call GitHub (see setGithubDataForTests).
  if (process.env.OPEN_SOURCE_OFFLINE === '1') return cache || { at: 0, pulls: [], contributors: [] };
  const pending = refresh();
  if (wait) {
    try {
      return await pending;
    } catch (error) {
      if (cache) return { ...cache, stale: true };
      throw error;
    }
  }
  pending.catch((error) => console.error('GitHub contributions refresh failed:', error.message));
  if (cache) return cache; // stale while the refresh runs
  const timeout = new Promise((resolve) => { setTimeout(resolve, QUICK_WAIT_MS, null).unref(); });
  const fresh = await Promise.race([pending.catch(() => null), timeout]);
  return fresh || { at: 0, pulls: [], contributors: [] };
}

// "https://github.com/Asha-R/" -> "asha-r"
function githubHandle(value) {
  const match = String(value || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]+)/i)
    || String(value || '').trim().match(/^@?([A-Za-z0-9-]+)$/);
  return match ? match[1].toLowerCase() : '';
}

// GitHub login (lower case) -> member, for every member who linked GitHub.
function membersByLogin(users) {
  const byLogin = new Map();
  users.forEach((u) => {
    const handles = [u.githubConnection?.login?.toLowerCase(), githubHandle(u.github)].filter(Boolean);
    handles.forEach((h) => { if (!byLogin.has(h)) byLogin.set(h, u); });
  });
  return byLogin;
}

const loadMembers = () => User.find({ role: 'user' })
  .select('name username profileImage github githubConnection')
  .lean();

/**
 * XP from merged pull requests per member: Map(userId -> { xp, mergedPRs }).
 * since/until (until exclusive) limit it to PRs merged in that window.
 */
async function openSourceXp({ since = null, until = null, userIds = null } = {}) {
  const [{ pulls }, users] = await Promise.all([githubData(), loadMembers()]);
  const wanted = userIds ? new Set(userIds.map(String)) : null;
  const byLogin = membersByLogin(users);
  const result = new Map();
  pulls.forEach((pr) => {
    if (!pr.merged_at || !pr.user?.login || pr.user.type === 'Bot') return;
    const merged = new Date(pr.merged_at);
    if ((since && merged < since) || (until && merged >= until)) return;
    const member = byLogin.get(pr.user.login.toLowerCase());
    if (!member) return;
    const id = String(member._id);
    if (wanted && !wanted.has(id)) return;
    const entry = result.get(id) || { xp: 0, mergedPRs: 0 };
    entry.mergedPRs += 1;
    entry.xp += XP_PER_MERGED_PR;
    result.set(id, entry);
  });
  return result;
}

/**
 * Every merged pull request: { ready, list: [{ user, at }] }, `user` being the
 * member's id or null. ready is false when GitHub hasn't answered yet.
 */
async function mergedPulls() {
  const [{ pulls, at }, users] = await Promise.all([githubData(), loadMembers()]);
  const byLogin = membersByLogin(users);
  return {
    ready: at > 0 || process.env.OPEN_SOURCE_OFFLINE === '1',
    list: pulls
      .filter((pr) => pr.merged_at && pr.user?.login && pr.user.type !== 'Bot')
      .map((pr) => ({ user: String(byLogin.get(pr.user.login.toLowerCase())?._id || '') || null, at: new Date(pr.merged_at) })),
  };
}

// Rows for the open-source board, ranked by XP (merged PRs).
async function openSourceBoard() {
  const [{ pulls, contributors, at, stale }, users] = await Promise.all([githubData({ wait: true }), loadMembers()]);
  const userByLogin = membersByLogin(users);

  const byAuthor = new Map();
  const blank = (login) => ({ github: login, mergedPRs: 0, openPRs: 0, totalPRs: 0, commits: 0, lastMergedAt: null });
  pulls.forEach((pr) => {
    const login = pr.user?.login;
    if (!login || pr.user.type === 'Bot') return;
    const key = login.toLowerCase(); // one row per person whatever the case
    const entry = byAuthor.get(key) || blank(login);
    entry.totalPRs += 1;
    if (pr.merged_at) {
      entry.mergedPRs += 1;
      if (!entry.lastMergedAt || pr.merged_at > entry.lastMergedAt) entry.lastMergedAt = pr.merged_at;
    } else if (pr.state === 'open') {
      entry.openPRs += 1;
    }
    byAuthor.set(key, entry);
  });
  contributors.forEach((c) => {
    if (!c.login || c.type === 'Bot') return;
    const key = c.login.toLowerCase();
    const entry = byAuthor.get(key) || blank(c.login);
    entry.commits = c.contributions || 0;
    byAuthor.set(key, entry);
  });

  const rows = [...byAuthor.values()]
    .map((entry) => {
      const user = userByLogin.get(entry.github.toLowerCase());
      return {
        ...entry,
        id: user ? String(user._id) : null,
        name: user?.name || entry.github,
        username: user?.username || '',
        avatar: user?.profileImage?.url || '',
        onCodeSphere: Boolean(user),
        xp: entry.mergedPRs * XP_PER_MERGED_PR,
      };
    })
    .filter((row) => row.totalPRs > 0 || row.commits > 0)
    .sort((a, b) => b.xp - a.xp || b.commits - a.commits || b.totalPRs - a.totalPRs || a.github.localeCompare(b.github));
  return { rows, at, stale: Boolean(stale) };
}

// Tests only: use fixed GitHub data instead of calling GitHub.
function setGithubDataForTests(data) {
  cache = data ? { at: Date.now(), contributors: [], ...data } : null;
}

module.exports = {
  OS_REPO,
  XP_PER_MERGED_PR,
  githubData,
  githubHandle,
  openSourceXp,
  mergedPulls,
  openSourceBoard,
  setGithubDataForTests,
};
