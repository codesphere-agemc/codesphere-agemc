// Reads other websites slowly and by their rules: robots.txt is checked first,
// and requests to one site run one at a time with a pause between them.

const AGENT = 'StudentOpportunitiesBot';
const USER_AGENT = `Mozilla/5.0 (compatible; ${AGENT}/1.0)`;
const TIMEOUT_MS = 30000;
const MAX_BYTES = 20 * 1024 * 1024;
const PAUSE_MS = 1000;
const MAX_PAUSE_MS = 15000;

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// The rules for us: the group naming our agent, or else the "*" group.
function parseRobots(text) {
  const groups = [];
  let group = null;
  let inAgents = false;
  for (const raw of String(text || '').split(/\r\n|\r|\n/)) {
    const match = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2];
    if (key === 'user-agent') {
      if (!inAgents) groups.push(group = { agents: [], rules: [], delay: 0 });
      group.agents.push(value.toLowerCase());
      inAgents = true;
      continue;
    }
    inAgents = false;
    if (!group) continue;
    if ((key === 'allow' || key === 'disallow') && value) group.rules.push({ allow: key === 'allow', path: value });
    if (key === 'crawl-delay' && Number(value) > 0) group.delay = Number(value) * 1000;
  }
  const ours = groups.filter((g) => g.agents.includes(AGENT.toLowerCase()));
  const picked = ours.length ? ours : groups.filter((g) => g.agents.includes('*'));
  return { rules: picked.flatMap((g) => g.rules), delay: Math.max(0, ...picked.map((g) => g.delay)) };
}

const toPattern = (path) => {
  const end = path.endsWith('$');
  const body = (end ? path.slice(0, -1) : path).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${body}${end ? '$' : ''}`);
};

// The longest matching rule wins; on a tie, allow does.
function isAllowed(rules, path) {
  const hits = rules.filter((rule) => toPattern(rule.path).test(path));
  hits.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return hits[0]?.allow ?? true;
}

// One reader per refresh, so robots.txt is read again each time.
function createReader({ fetchImpl = fetch, pause = PAUSE_MS, retryAfter = 5000 } = {}) {
  const sites = new Map();

  const request = (url, accept) => fetchImpl(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const siteOf = (origin) => {
    if (!sites.has(origin)) sites.set(origin, { queue: Promise.resolve() });
    return sites.get(origin);
  };

  async function readRobots(origin) {
    const response = await request(`${origin}/robots.txt`, 'text/plain');
    if (response.status >= 500) throw new Error(`robots.txt: HTTP ${response.status}`);
    // No robots.txt means no rules (RFC 9309).
    return parseRobots(response.ok ? await response.text() : '');
  }

  const robotsFor = (origin) => (siteOf(origin).robots ??= readRobots(origin));

  async function checkAllowed(url) {
    const { origin, pathname, search } = new URL(url);
    const { rules, delay } = await robotsFor(origin);
    if (!isAllowed(rules, pathname + search)) throw new Error('robots.txt does not allow this page');
    return delay;
  }

  async function read(url, accept) {
    const response = await request(url, accept);
    // Sent on to another site: its rules count too.
    if (response.url && new URL(response.url).origin !== new URL(url).origin) await checkAllowed(response.url);
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.retry = response.status === 429 || response.status >= 500;
      throw error;
    }
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('The page is too large');
    const text = await response.text();
    if (text.length > MAX_BYTES) throw new Error('The page is too large');
    return text;
  }

  async function visit(url, accept) {
    const delay = await checkAllowed(url);
    const wait = Math.min(Math.max(pause, delay), MAX_PAUSE_MS);
    await sleep(wait);
    try {
      return await read(url, accept);
    } catch (error) {
      if (error.retry === false || /robots\.txt|too large/.test(error.message)) throw error;
      await sleep(Math.max(wait, retryAfter));
      return read(url, accept);
    }
  }

  function get(url, accept = 'text/html') {
    const site = siteOf(new URL(url).origin);
    const result = site.queue.then(() => visit(url, accept));
    site.queue = result.catch(() => {});
    return result;
  }

  return { getText: get, getJson: async (url) => JSON.parse(await get(url, 'application/json')) };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', bull: '•', rupee: '₹', euro: '€', pound: '£' };
const decode = (text) => text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
  const number = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return number > 0 && number < 0x110000 ? String.fromCodePoint(number) : ' ';
});

// What a reader sees on the page, one line per block. Comments go first:
// some official pages keep the dates of old rounds in them.
function htmlToText(html) {
  return decode(String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(?:br|hr|\/?(?:p|div|li|ul|ol|tr|h[1-6]|section|article|header|footer|table|dt|dd))\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\s]*/g, '\n')
    .trim();
}

module.exports = { createReader, htmlToText, isAllowed, parseRobots };
