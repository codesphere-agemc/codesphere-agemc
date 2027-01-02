// Reads people from official faculty pages, which all look different. The page's
// own structure shows where each person is: the same block repeats, once per
// person, with a name and a professor's title, email or profile link in it.
// Used by scripts/collectProfessors.js. Nothing is guessed: what a page doesn't
// state is left out.

const { parseDocument, DomUtils } = require('htmlparser2');
const { htmlToText } = require('./politeFetch');

const { getOuterHTML, getElementsByTagName } = DomUtils;
const isTag = (node) => node.type === 'tag' || node.type === 'script' || node.type === 'style';
const SKIP = new Set(['script', 'style', 'noscript', 'svg', 'template', 'head', 'nav', 'footer', 'form', 'select', 'iframe']);
// A search box is a form to skip. On ASP.NET sites the whole page is inside one.
const skipped = (el) => SKIP.has(el.name) && !(el.name === 'form' && el.parent?.name === 'body');

// Some pages misspell titles: "Assitant Professor" must not be read as "Professor".
const fixTitles = (text) => text.replace(/[âÂ]€¢/gi, '•').replace(/[âÂ]€™/gi, '’').replace(/\bass?is{0,2}t{0,2}ant\b/gi, 'Assistant').replace(/\bass?o[csi]{1,3}a?te\b/gi, 'Associate').replace(/\bInfrastrucutre\b/g, 'Infrastructure');
const squash = (text) => fixTitles(String(text ?? '').replace(/\s+/g, ' ').trim());
const linesOf = (html) => {
  // Each cell of a table is a line of its own.
  const lines = htmlToText(String(html).replace(/<\/t[dh]>/gi, '\n$&')).split('\n').map(squash).filter(Boolean);
  // "Assistant" above "Professor" is one title, not two.
  return lines.flatMap((line, i) => (/^(?:assistant|associate)$/i.test(line) && /^prof/i.test(lines[i + 1] || '') ? [`${line} ${lines[i + 1]}`] : /^prof/i.test(line) && /^(?:assistant|associate)$/i.test(lines[i - 1] || '') ? [] : [line]));
};

// ---------- Names ----------

const HONORIFIC = /^(?:-?\s*(?:dr|prof|professor|mr|mrs|ms|miss|smt|shri|sri|er|ing|ar|col|maj|capt|lt)\b\.?\s*(?:\((?:mrs|ms|mr|smt)\.?\)\s*)?)+/i;
const NOT_A_NAME = /\b(?:departments?|engineering|sciences?|technolog\w*|research\w*|professors?|institutes?|university|view|profiles?|read|more|e-?mail|phone|office|head|dean|director|faculty|people|learning|systems?|design|computer|computing|electrical|electronics?|communications?|mechanical|civil|chemical|mathematics|physics|chemistry|students?|staff|contact|details?|home|page|website|google|scholar|linkedin|areas?|interests?|publications?|teaching|group|lab|laboratory|centre|center|school|division|education|degree|ph\.?d|m\.?tech|b\.?tech|indian|national|iit|nit|iiit|room|block|building|ext|click|here|download|cv|resume|designation|name|specializ\w*|specialis\w*|expertise|associate|assistant|emeritus|visiting|adjunct|lecturer|scientist|fellow|officer|chair|coordinator|in-?charge|information|management|networks?|processing|power|control|signal|analysis|theory|materials?|artificial|intelligence|data|machine|software|security|vlsi|robotics|energy|awards?|projects?|courses?|news|events?|admissions?|academics?|alumni|careers?|administration|search|filter|all|select|sort|show|next|previous|last|first|menu|toggle|sitemap|wardens?|committee|conven[eo]r|chairperson|chairman|fic|international|hostels?|boys|girls|secretary|registrar|librarian|stay|connected|emeriti|manufacturing|process|processes|production|thermal|follow|us|copyright|quick|links?|personal|web|url|joined|since|experience|qualification|other|members?|new|old|of|the|and|for|in|at|to)\b/i;
const WORD = /^(?:[A-Z]\.?|(?:[A-Z]\.)+[A-Z]?|[A-Z][\p{L}'’.-]*|(?:de|van|von|bin|al|da|di|el)\.?|\(?[A-Z][\p{L}.]*\)?)$/u;

const titleCase = (word) => (/^[A-Z'’-]{4,}$/.test(word) || (/^[A-Z]{3}$/.test(word) && /[AEIOUY]/.test(word.slice(1, 2)))
  ? word.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : word);

// "Dr. (Mrs.) R. LEELA VELUSAMY, Ph.D" -> "R. Leela Velusamy", or '' if it isn't a name.
function nameFrom(given) {
  const text = squash(given).replace(/^(prof|dr)\.?\s*\(\s*(dr|prof)\.?\s*\)/i, '$1. $2. '); // "Prof. (Dr.) A. Sen"
  const rankAt = squash(text).search(/\b(?:associate|assistant|assoc|asst)\b|(?<=\S\s)professor\b/i);
  let name = (rankAt > 3 ? squash(text).slice(0, rankAt) : squash(text)).replace(/^[^\p{L}(]+/u, '').replace(/\s*[,|–—:;/].*$/, '').replace(/\s+-\s.*$/, '').replace(/\s*[([](?:on|under|head|hod|hag|retd|he|she|ex|former|lien|deputation|dr|prof)[^)\]]*[)\]]?.*$/i, '');
  name = name.replace(HONORIFIC, '').replace(/^[^\p{L}(]+/u, '').replace(/[\s.]*\b(?:ph\.?\s?d|hod)\b.*$/i, '').replace(/[^\p{L}.)]+$/u, '').trim();
  if (name.length < 4 || name.length > 48 || NOT_A_NAME.test(name) || /\d|@/.test(name)) return '';
  const spaced = name.replace(/\.(?=\p{L}{2})/gu, '. ').replace(/\s+/g, ' ');
  const words = spaced.split(' ');
  if (words.length > 6 || !words.every((word) => WORD.test(word)) || !words.some((word) => word.replace(/[^\p{L}]/gu, '').length > 2)) return '';
  // One plain word needs the honorific in front to count.
  if (words.length === 1 && !HONORIFIC.test(squash(text))) return '';
  return words.map(titleCase).join(' ');
}

// ---------- Titles ----------

const RANK = /\b(?:(associate|assistant|assoc\.?|asst\.?|asso\.?)\s*(?:prof(?:essor)?\b\.?)|professor\b)(?!s\b)(?:\s*[-,]?\s*\(?\s*(h\.?a\.?g\.?)\b)?/i;
const NOT_REGULAR = /\b(?:emerit\w+|visiting|adjunct|honorary|hon\.?|guest|former|retired|superannuated|ad-?hoc|temporary|contract\w*|affiliate|distinguished visiting|professor of practice|inspire|post-?doc\w*|deceased|late|resigned|ex-)\b/i;

// The official title, or '' when it isn't a regular professor's.
// Someone listed with a job that isn't a professor's.
const OTHER_JOB = /^[-–\s]*(?:(?:dst |serb )?(?:adjunct|visiting|temporary|guest|honorary|inspire|contract\w*|ad-?hoc|ramanujan(?: fellow)?|emeritus)\s+(?:faculty|fellow)\b|faculty on contract\b|ramanujan fellows?\b|post[- ]?doctoral (?:fellow|researcher|associate)|(?:senior |junior |chief |principal |sr\.? )*(?:techni(?:cian|cal (?:assistant|officer|superintendent|staff))|(?:research|data|project) (?:scientist|associate|engineer)|scientific officer|lab(?:oratory)? (?:assistant|attendant|engineer)|(?:teaching|research) (?:assistant|fellow)|mechanic|instructor)\b)/i;

function titleFrom(text) {
  const match = squash(text).match(RANK);
  if (!match) return '';
  const around = squash(text).slice(Math.max(0, match.index - 40), match.index + match[0].length + 30);
  if (NOT_REGULAR.test(around)) return '';
  const rank = (match[1] || '').toLowerCase();
  if (/^asst|^assi/.test(rank)) return 'Assistant Professor';
  if (rank) return 'Associate Professor';
  return match[2] ? 'Professor (HAG)' : 'Professor';
}

// ---------- Contact ----------

const AT = /\s*(?:@|\[\s*at\s*\]|\(\s*at\s*\)|\{\s*at\s*\}|<\s*at\s*>|\[\s*@\s*\]|\s+at\s+|_at_|\[a\])\s*/i;
const DOT = /\s*(?:\.|\[\s*dot\s*\]|\(\s*dot\s*\)|\{\s*dot\s*\}|\s+dot\s+|_dot_|\[\s*\.\s*\])\s*/i;
const EMAIL = new RegExp(`([a-z0-9][\\w.+-]{1,40})${AT.source}((?:[a-z0-9-]+${DOT.source}){1,4}(?:in|edu|org|com))\\b`, 'gi');

// Institute addresses only, never Gmail and the like. An address the page
// disguises ("name [at] iitx.ac.in") stays disguised.
// domain: "a.ac.in", or "a.ac.in|a.edu.in" for an institute that uses two.
function emailsFrom(html, text, domain) {
  const found = new Map();
  const add = (user, host, plain) => {
    const place = host.replace(new RegExp(DOT.source, 'gi'), '.').toLowerCase();
    if (!domain.split('|').some((one) => place === one || place.endsWith(`.${one}`))) return;
    const name = user.replace(/^(?:e-?mail|mail|id)[:\s-]*/i, '').toLowerCase();
    const key = `${name}@${place}`;
    if (!found.has(key) || plain) found.set(key, plain ? key : `${name} [at] ${place}`);
  };
  for (const [, address] of String(html).matchAll(/mailto:\s*([^"'?>\s]+@[^"'?>\s]+)/gi)) {
    const [user, host] = decodeURIComponentSafe(address).split('@');
    if (host) add(user.trim(), host.trim(), true);
  }
  for (const match of String(text).matchAll(EMAIL)) add(match[1], match[2], match[0].includes('@') && !/[[({]/.test(match[0]));
  return [...found.values()];
}

function decodeURIComponentSafe(text) {
  try { return decodeURIComponent(text); } catch { return text; }
}

// Office landlines only. A ten-digit mobile number may be personal, so it is never kept.
function officePhone(lines) {
  for (const line of lines) {
    if (!/\b(?:phone|tel|telephone|office|off|ph|contact|ext|extn|intercom)\b|☎|\(O\)/i.test(line)) continue;
    if (/\b(?:res|residence|home|mobile|mob|cell|whatsapp|fax)\b|\(R\)|\(M\)/i.test(line)) continue;
    const match = line.match(/(?:\(?\+?\s?91\)?[\s-]*(?:\(0\)[\s-]*)?)?\(?\b0?\d{2,5}\)?[\s-]+\d{3,4}[\s-]?\d{3,4}\b(?:\s*(?:ext|extn|x)\.?\s*[-:]?\s*\d{2,5})?/i);
    // "34 3789-3803" without a 0 or +91 in front is a journal's volume and pages.
    if (match && !/^\s*(?:[(+0]|91\b)/.test(match[0])) continue;
    // "(+91)-660-3275" has lost its area code, and "2019-2022" is when, not where.
    if (!match || /^91\)|\b(?:19|20)\d\d\s?-\s?(?:19|20)\d\d\b|^\((?:19|20)\d\d\)/.test(match[0])) continue;
    const digits = match[0].replace(/(?:ext|extn|x).*$/i, '').replace(/\D/g, '').replace(/^0+/, '').replace(/^91(?=\d{9,})/, '').replace(/^0+/, '');
    if (digits.length < 9 || digits.length > 11 || /^[6-9]\d{9}$/.test(digits) && !/^(?:6\d{2}|7\d{2,3}|8\d{1,3}|9[0-5]\d)[\s)-]/.test(match[0].replace(/^\+?\s?91[\s-]*/, '').replace(/^\(?0?/, ''))) continue;
    return squash(match[0]);
  }
  return '';
}

// ---------- Research interests ----------

const INTERESTS = /^(?:my\s+|broad\s+|main\s+|major\s+|current\s+|primary\s+)*(?:research\s+(?:interests?|areas?|fields?|domains?|focus|topics?|specializations?)(?:\s*(?:\/|&|and)\s*(?:areas?|expertise|interests?))?|areas?\s+of\s+(?:research\s+)?(?:interests?|research|speciali[sz]ations?|expertise)(?:\s*(?:\/|&|and)\s*\w+)?|fields?\s+of\s+(?:interests?|speciali[sz]ations?|research)|speciali[sz]ations?|interests?|expertise|research)\s*(?:\(s\))?\s*(?:[:\-–—]+\s*(.*)|$)/i;
const NEXT_LABEL = /^(?:refereed|future plans?|research activit\w*|achievements?|memberships?|list of|no\.? of|number of|e-?mail|phone|office|contact|tel|address|website|web ?page|home ?page|education\w*|academic|qualifications?|publications?|biograph\w*|about|teaching|courses?|projects?|awards?|honou?rs?|experience|employment|students?|ph\.?d|view|read more|know more|profile|links?|google scholar|orcid|scopus|linkedin|designation|professional|current|responsibilit\w*|administrative|room|department|books?|patents?|news|group|people|lab\w*|member\w*|sponsored|consultancy|recent|selected|journals?|conferences?|openings?|join|vidwan|research (?:group|guidance|supervision|scholars?|projects?|experience|publications?|profile|statement|id)|dr\.|prof\.)\b/i;
const JUNK = /^(?:n\/?a|nil|null|none|joined .*|research activities|future plans?\b.*|india|areas? of (?:current )?(?:interests?|research)|.*\bjournal papers?|home|location|address|if you .*|.*…|nptel.*|to know more.*|research (?:groups?|labs?|cent(?:er|re)s?|facilit\w*|publications?|highlights?|projects?|scholars?|areas?|interests?|&).*|department of .*|publications?|-+|etc\.?|and|click here.*|more.*|view.*|read.*|show.*|to be updated.*|not available.*|.*@.*|https?:.*|www\..*|.*~.*|.*[[(]\s*at\s*[\])].*|(?:personal |home ?|web ?)(?:website|page|site).*|website|(?:[\w-]+\.)+(?:ac|com|io|org|in|edu|net|ernet)\b.*)$/i;

// Short topics, in the page's words.
// Where they studied or worked, or a note to students, in the middle of a list of topics.
const NOT_A_TOPIC = /\d{4}|^(?:for|if|see|please)\s|^contacts?$|^\[|\b(?:year of|roll no|ranked among|lakhs?)\b|\bsubjects? of interest\b|https?:|www\.|\{at\}|\bvisit\b|^(?:undefined|null|nan|areas?|research|centres?\/labs?|cvest|explore|quick links|ip\/? ?publications?|upcoming .*|personal|projects?|research collaborations?)$|\b(?:universit(?:y|ies)|institutes?|ph\.?\s?d|m\.?\s?tech|b\.?\s?tech|curriculum vitae|professors?|govt|departments?|faculty|official address|superannuated|kunj|secured)\b/i;
// Home addresses and personal numbers, which some pages print. Never kept: a list with one in it is dropped whole.
const PERSONAL = /\b(?:residen(?:ce|tial)|permanent address|home address|postal address|house no|flat no|h\.?\s?no\b|apartments?|kunj|vihar|enclave|pin ?code|mob(?:ile)?\s*(?:no|number|ph)|whatsapp)\b|\bmob(?:ile)?\s*[:.]|\b[6-9]\d{9}\b|(?:^|\D)\d{6}(?:\D|$)/i;
function splitTopics(whole, max = 8) {
  if (PERSONAL.test(whole)) return [];
  const topics = [];
  // "M achine L earning": letters a page styles one by one. Once may be real ("C programming").
  const text = (String(whole).match(/\b[A-Z] [a-z]{2,}/g) || []).length > 1 ? String(whole).replace(/\b([B-HJ-Z]) (?=[a-z]{2,})/g, '$1') : String(whole);
  const pieces = text.replace(/\((?:[^)]*)\)/g, (inner) => inner.replace(/,/g, '\u0001'))
    .split(/\s*(?:[;•●▪·|\n]|,(?!\d)|\.(?=\s+[A-Z]|$)|\s\/\s|\d[.)]\s)\s*/);
  for (const piece of pieces) {
    const topic = squash(piece.replace(/\u0001/g, ',')).replace(/^["“”']+|["“”']+$/g, '').replace(/^(?:other |main |research )*(?:areas?|interests?|topics?|fields?)(?: of (?:interest|research))?\s*(?::|\bare\b|\binclude\b)\s*/i, '').replace(/^(?:and|&|[-–—*:►➢✓>]+)\s+/i, '').replace(/^[-–—*:►➢✓>\s]+|[\s.,:;–—-]+$/g, '').replace(/(?:\s+(?:and|or|of|for|the|in|with|to|&))+$/i, '');
    if (topic.length < 2 || topic.length > 90 || topic.split(' ').length > 12 || JUNK.test(topic) || NOT_A_TOPIC.test(topic) || !/\p{L}{2}/u.test(topic)) continue;
    const shown = topic[0].toUpperCase() + topic.slice(1);
    if (!topics.some((t) => t.toLowerCase() === shown.toLowerCase())) topics.push(shown);
    if (topics.length >= max) break;
  }
  // Pieces of a sentence, not topics.
  return topics.some((topic) => /^(?:with|where|which|dr|his|her|he|she|our|this|these|such|that|it|we|i|my|also|including|work|in order|to|has|have|is|are)(?=\s|$)/i.test(topic)) ? [] : topics;
}

// The topics after a "Research interests" label. Prose is not cut into topics.
// site: lines that belong to the site's menus. name: whose page it is.
function interestsFrom(lines, { site = new Set(), name = '' } = {}) {
  const notTheirs = (line) => site.has(line) || (name && line.toLowerCase().includes(name.toLowerCase()));
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(INTERESTS);
    if (!match || lines[i].length > 700) continue;
    // "Research" with the rest of a menu, or their name, after it is no label.
    if (!squash(match[1]) && (i + 1 >= lines.length || notTheirs(lines[i + 1]))) continue;
    const rest = squash(match[1]);
    const taken = rest ? [rest] : [];
    for (let j = i + 1; j < lines.length && taken.length < 14; j += 1) {
      if (notTheirs(lines[j]) || NEXT_LABEL.test(lines[j]) || titleFrom(lines[j]) || INTERESTS.test(lines[j])) break;
      // After text on the label's own line, only a list that clearly goes on.
      if (rest && !/[,;]$/.test(taken.at(-1))) break;
      if (lines[j].length > 400) { if (!taken.length) taken.push(lines[j]); break; }
      taken.push(lines[j]);
    }
    const text = taken.join('\n');
    // Sentences ("My research focuses on ...") are not a list of topics.
    if (/\b(?:I am|my |I work|we |focus(?:es)? on|is to|has been|includes?)\b/i.test(text)) {
      const listed = text.match(/\b(?:includ(?:es?|ing)|interests? (?:are|lie) in|areas? of|focus(?:es)? on|work(?:s|ing)? (?:on|in))\s+(?:the (?:areas?|fields?) of\s+)?([^.\n]{8,260})/i);
      // "Design and analysis of circuits" is one topic.
      const topics = listed ? splitTopics(listed[1].replace(/(?<!\b(?:design(?:ing)?|develop(?:ment|ing)|analy(?:sis|[sz]ing)|model(?:l?ing)?|simulation|implement(?:ation|ing)|synthesis|optimi[sz]ation|characteri[sz]ation|fabrication|testing|planning|operation|monitoring|theory|applied|pure))\s+and\s+/gi, ', ')) : [];
      if (topics.length >= 2) return topics;
      continue;
    }
    const topics = splitTopics(text);
    if (topics.length) return topics;
  }
  return [];
}

// ---------- Blocks that repeat once per person ----------

const classKey = (el) => (el.attribs?.class || '').split(/\s+/).filter((c) => c && !/\d|^(?:odd|even|first|last|active|show|wow|animated|aos-\w+|fade\w*)$/i.test(c)).sort().join('.');

function* walk(node) {
  for (const child of node.children || []) {
    if (!isTag(child) || skipped(child)) continue;
    yield child;
    yield* walk(child);
  }
}

const NAME_CLASS = /(?:^|[-_ ])(?:name|title|heading|faculty-?name)(?:$|[-_ ])/i;
function nameIn(el) {
  const inner = [...walk(el)];
  const own = (e) => squash(DomUtils.textContent(e));
  const ordered = [
    ...inner.filter((e) => /^h[1-6]$/.test(e.name)),
    ...inner.filter((e) => NAME_CLASS.test(e.attribs.class || '') || e.attribs.itemprop === 'name'),
    ...inner.filter((e) => ['a', 'strong', 'b', 'u'].includes(e.name)),
  ];
  for (const e of ordered) {
    const text = own(e);
    if (text.length > 90) continue;
    const name = nameFrom(text);
    if (name) return name;
  }
  for (const line of linesOf(getOuterHTML(el)).slice(0, 8)) {
    const name = line.length <= 90 && nameFrom(line);
    if (name) return name;
  }
  return '';
}

const SOCIAL = /(?:facebook|twitter|x|instagram|youtube|linkedin|orcid|scopus|researchgate|webofscience|publons|dblp|github|wikipedia|goo|maps|irins|semanticscholar|vidwan\.inflibnet)\.(?:com|org|gl|co|net|ac|gov)|scholar\.google|google\.com\/(?:scholar|maps)|\.uni-trier\.|\.(?:pdf|docx?|jpe?g|png|gif|webp)(?:$|[?#])/i;

function linksIn(el, base) {
  const links = [];
  for (const a of [...(el.name === 'a' ? [el] : []), ...getElementsByTagName('a', el)]) {
    const href = squash(a.attribs.href);
    if (!href || /^(?:#|javascript:|mailto:|tel:)|\/cdn-cgi\//i.test(href)) continue;
    let url;
    try { url = new URL(href, base); } catch { continue; }
    if (/^https?:$/.test(url.protocol)) links.push({ url: url.href, text: squash(DomUtils.textContent(a)) });
  }
  return links;
}

const cleanLink = (url) => url.replace(/#.*$/, '');

// Some cards give topics without a label. Only a line that is clearly topics
// counts, and a cut-off last one ("Data Structures...") is left out.
const NOT_TOPICS = /@|\d{4}|https?:|www\.|\b(?:i|my|he|she|his|her|we|our|you|is|was|were|are|has|had|have|joined|received|awards?|awarded|university|institutes?|college|department|dept|school|building|block|room|floor|campus|ph\.?d|m\.?tech|b\.?tech|degree|head|dean|chair|fellow\w*|member|president|officer|director|vice|ltd|company|profile|courses?|lab|laboratory|centre|center|journal|conference|editor|student|students|visiting|adjunct|emeritus|honorary)\b/i;
const RESEARCH_WORDS = /\b(?:\w*mechanics|thermo\w*|fluids?|heat transfer|materials?|manufactur\w*|structur\w*|geotech\w*|hydro\w*|optimi[sz]ation|logic|theor\w*|networks?|languages?|security|computing|control|graphics|quantum|architectures?|verification|energy|combustion|tribology|vibrations?|catalysis|polymers?|remote sensing)\b/i;
function looseTopics(lines) {
  const at = lines.findIndex((line) => RANK.test(line));
  let cut = [];
  for (const line of at < 0 ? [] : lines.slice(at + 1)) {
    const text = line.replace(/\s*read more$/i, '');
    if (text.length < 8 || text.length > 420 || RANK.test(text) || NOT_TOPICS.test(text)) continue;
    const isCut = /(?:\.{3}|…)$/.test(text);
    const topics = BARE.test(text) ? [] : splitTopics(text.replace(/\s*(?:\.{3}|…)$/, ''));
    const clear = Object.values(TOPICS).some((pattern) => pattern.test(text)) || (topics.length > 1 && RESEARCH_WORDS.test(text));
    if (!topics.length || !clear) continue;
    if (!isCut) return topics;
    cut = cut.length ? cut : topics.slice(0, -1);
  }
  return cut;
}

// Still on the page, but no longer working there.
const RETIRED = /\b(?:superannuated|retired|former (?:faculty|professor)(?! (?:of|at|in|i+t|nit)\b)|ex-?professor)\b/i;

// Working somewhere else for now: "Professor (on lien as Director, NIT Warangal)".
// "On lien from IIT Goa" is the other way round: this is where they work now.
const AWAY = /(?:^|\(|\bcurrently\b.{0,20})\s*(?:on|under) (?:lien|deputation)\b(?! from)/i;

// A visiting or former member's card shows an address at the place they work.
const ANYONE = /@(?:[\w-]+\.)*(?:gmail|yahoo|hotmail|outlook|live|rediffmail|protonmail|icloud|ieee|acm|googlemail|ymail)\./i;
function worksElsewhere(lines, domain, formerDomain = '') {
  const emails = lines.join('\n').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || [];
  const group = [domain, formerDomain].filter(Boolean).map((one) => one.replace(/\.(?:ac|edu|res)?\.?in$|\.edu$/, '')).join('|');
  return emails.length > 0 && emails.every((email) => !ANYONE.test(email) && !new RegExp(`\\b(?:${group})\\b`, 'i').test(email.split('@')[1]));
}

// A title that names some other institution: "Professor, Clemson University".
// Affiliates are listed this way, and so are directors on loan to another institute.
const OTHER_POST = /\b(?:professor|director)\b.*\b(?:IIT|IIIT|NIT|IISc|universit\w+|business school|college)\b/i;
const PAST_POST = /\bph\.?\s?d\b|\bex\b|\bformer|\bexperience\b|\bworked\b|\bfrom\b|\badjunct\b|\bvisiting\b/i;
function postElsewhere(lines, institute) {
  const plain = (text) => ` ${text.toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  const posts = lines.filter((line) => line.length < 170 && OTHER_POST.test(line) && !PAST_POST.test(line));
  return posts.length > 0 && !posts.some((line) => plain(line).includes(plain(institute)));
}

// Everyone on a faculty page: [{ name, title, email, phone, interests, profile, homepage, linkedin }].
// title is '' when the page doesn't give it next to the name.
function readPeople(html, { url, domain, mailDomain, card, name: nameAt } = {}) {
  const doc = parseDocument(String(html).replace(/<!--[\s\S]*?-->/g, ' '));
  const groups = new Map();
  const here = cleanLink(url);
  const consider = (el) => {
    const outer = getOuterHTML(el);
    if (outer.length > 60000) return null;
    const lines = linesOf(outer);
    const text = lines.join('\n');
    if (text.length < 8 || text.length > 9000) return null;
    const emails = emailsFrom(outer, text, [domain, mailDomain].filter(Boolean).join('|'));
    const ranks = lines.filter((line) => line.length < 160 && RANK.test(line)).length;
    const links = linksIn(el, url).filter((link) => cleanLink(link.url) !== here);
    if (!emails.length && !ranks && !links.length) return null;
    if (emails.length > 3 || ranks > 4) return null;
    const found = nameAt ? nameFrom([...walk(el)].filter((e) => matches(e, nameAt)).slice(0, 1).flatMap((e) => linesOf(getOuterHTML(e))).join(' ').replace(/\s*\b(?:view )?(?:profile|pdf|cv)\b.*$/i, '')) : nameIn(el);
    return found ? { name: found, el, lines, emails, ranks, links, strong: Boolean(emails.length || ranks || links.some((link) => /^(?:view |full |see )*(?:profile|details)\b/i.test(link.text))) } : null;
  };
  for (const el of walk(doc)) {
    if (!['div', 'li', 'tr', 'td', 'article', 'section', 'a', 'p', 'dl', 'figure', 'span', 'table', 'tbody', 'ul'].includes(el.name)) continue;
    const key = card ? (matches(el, card) ? 'card' : '') : `${el.name}.${classKey(el) || `<${el.parent?.name}.${el.parent ? classKey(el.parent) : ''}`}`;
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(el);
  }
  // The best group: most different people, then the fullest blocks.
  const scored = [...groups].filter(([, els]) => card || els.length >= 3).map(([key, els]) => {
    const people = els.map(consider).filter(Boolean);
    const names = new Set(people.map((p) => p.name));
    const strong = people.filter((p) => p.strong).length;
    return { key, people, size: names.size, strong, text: people.reduce((sum, p) => sum + p.lines.join('').length, 0) };
  }).filter((group) => card || (group.size >= 3 && group.strong >= group.size * 0.5));
  const most = Math.max(0, ...scored.map((group) => group.strong));
  const best = scored.filter((group) => group.strong >= most * 0.9).sort((a, b) => b.text - a.text)[0];
  if (!best) return [];

  const seen = new Map(); // name -> their page: two people can share a name
  return best.people.flatMap((person) => {
    const key = person.name.toLowerCase();
    const { lines, emails, links } = person;
    const titleLine = lines.find((line) => line.length < 160 && RANK.test(line.replace(person.name, '')));
    const own = links.filter((link) => !SOCIAL.test(link.url));
    const inside = own.filter((link) => { const { hostname } = new URL(link.url); return hostname === domain || hostname.endsWith(`.${domain}`); });
    const named = (link) => nameFrom(link.text) === person.name || /profile|view|more|details|home ?page|web ?(?:page|site)/i.test(link.text);
    const profile = (inside.find(named) || inside[0])?.url || '';
    if (seen.has(key) && (!profile || !seen.get(key) || seen.get(key) === profile || !person.ranks)) return [];
    seen.set(key, profile);
    return [{
      name: person.name,
      title: titleLine ? titleFrom(titleLine) : '',
      irregular: titleLine ? !titleFrom(titleLine) : lines.some((line) => line.length < 70 && OTHER_JOB.test(line)),
      email: emails[0] || '',
      phone: officePhone(lines),
      interests: interestsFrom(lines),
      profile,
      homepage: own.find((link) => !inside.includes(link))?.url || inside.find((link) => link.url !== profile && /home ?page|web ?(?:page|site)|personal/i.test(link.text))?.url || '',
      linkedin: linkedinIn(links, person.name),
      lines,
    }];
  });
}

// A sitemap has only addresses. The name in ".../faculty/a-b-rao-2/" is then
// looked for on that page, like everyone's.
function readSitemap(xml, { sitemap }) {
  const wanted = new RegExp(sitemap);
  return [...new Set([...xml.matchAll(/https?:\/\/[^\s<>"\]]+/g)].map(([url]) => url))].flatMap((url) => {
    const name = nameFrom(`Dr. ${(url.match(wanted)?.[1] || '').split('-').filter((word) => /^[a-z]+$/.test(word)).map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')}`);
    return name ? [{ name, title: '', email: '', phone: '', interests: [], profile: url, homepage: '', linkedin: '', lines: [] }] : [];
  });
}

// A bare list of names: everyone is a link to their own page.
function readLinks(html, { url, links }) {
  const wanted = new RegExp(links);
  const people = new Map();
  for (const link of linksIn(parseDocument(html), url)) {
    const name = wanted.test(cleanLink(link.url)) ? nameFrom(link.text) : '';
    if (name && !people.has(name)) people.set(name, { name, title: '', email: '', phone: '', interests: [], profile: cleanLink(link.url), homepage: '', linkedin: '', lines: [] });
  }
  return [...people.values()];
}

// Lists that a site loads as data. Only these public, academic parts are ever
// looked at: such lists can also hold home addresses and dates of birth.
function readData(data, { domain, url = '' }) {
  const person = ({ name, title, email, interests = [], profile, department = '', about = [] }) => ({
    name: nameFrom(name || ''), title: titleFrom(title), irregular: !titleFrom(title), interests, profile, homepage: '', linkedin: '', phone: '',
    email: emailsFrom('', email || '', domain)[0] || '', lines: department ? [department] : [], about,
  });
  const list = Array.isArray(data) ? data : Object.values(data).find(Array.isArray) || [];
  const first = list[0] || {};
  let people = [];
  if (first.ID) { // NIT Jalandhar
    people = list.filter((row) => row.ID?.show !== false).map(({ ID: x }) => person({
      name: x.name, title: x.designation, email: x.email, interests: splitTopics((x.research_profile?.['Research Interests'] || []).join('; ')),
      profile: `https://departments.nitj.ac.in${url.match(/\/dept\/\w+/)?.[0] || ''}/Faculty/${x._id}?id=${x._id}`,
    }));
  } else if (first.faculty_name !== undefined) { // IIT Jammu
    people = list.filter((x) => x.status !== '0' && /regular/i.test(x.facultytype || 'regular')).map((x) => person({
      name: x.faculty_name, title: x.designation, email: x.email, interests: interestsFrom(['Research interests', ...linesOf(x.researchinterest)]),
      profile: `https://iitjammu.ac.in/faculty/${x.faculty_url}`,
      // Someone in two departments: the engineering one.
      department: [...(x.department || [])].map((one) => `Department of ${one}`).sort((a, b) => Boolean(departmentFrom([b])?.field) - Boolean(departmentFrom([a])?.field))[0],
      about: linesOf([x.researchsupervised, x.currentopenings].filter(Boolean).join('\n<p>')),
    }));
  } else if (first.faculty_id !== undefined) { // NIT Jamshedpur
    const departments = { CS: 'Computer Science and Engineering', EC: 'Electronics and Communication Engineering', EE: 'Electrical Engineering', ME: 'Mechanical Engineering', CE: 'Civil Engineering', PI: 'Production and Industrial Engineering', MM: 'Metallurgical and Materials Engineering' };
    people = list.filter((x) => departments[x.department]).map((x) => person({
      name: `${x.fname} ${x.lname || ''}`, title: x.designation, email: x.email,
      profile: `https://www.nitjsr.ac.in/people/profile/${x.faculty_id}`, department: `Department of ${departments[x.department]}`,
    }));
  }
  return people.filter((p) => p.name);
}

const asData = (body) => { try { return /^\s*[[{]/.test(body) ? JSON.parse(body) : null; } catch { return null; } };

// Tables of names and titles, one for each department, whose name is above it.
// Whatever else a row has, such as half an email address, is left out.
function readTables(html) {
  const people = [];
  let department = '';
  for (const [whole, heading] of String(html).matchAll(/<table[\s\S]*?<\/table>|<(?:h\d|div|p|strong)[^>]*>\s*((?:school|department|centre|center) of [^<]{3,90}?)\s*</gi)) {
    if (heading) {
      department = linesOf(heading).join(' ');
      continue;
    }
    for (const [row] of whole.matchAll(/<tr[\s\S]*?<\/tr>/gi)) {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => linesOf(cell).join(' '));
      const name = nameFrom(cells[0] || '');
      const title = titleFrom(cells[1] || '');
      if (name && title) people.push({ name, title, email: '', phone: '', interests: [], profile: '', homepage: '', linkedin: '', lines: [department] });
    }
  }
  return people;
}

function readPage(whole, options) {
  const body = options.section ? sectionOf(whole, options.section) : options.until ? before(whole, options.until) : whole;
  const data = asData(body);
  if (data) return readData(data, options);
  if (options.tables) return readTables(body);
  const people = options.sitemap ? readSitemap(body, options) : options.links ? readLinks(body, options) : readPeople(body, options);
  const departments = departmentsInside(body);
  const own = (p) => departments.get(new URL(p.profile || options.url).pathname.split('/')[1]);
  return people.map((p) => (own(p) ? { ...p, lines: [`Department of ${own(p)}`, ...p.lines] } : p));
}

// From one heading to the next of its kind: "Name of Department: cse".
function sectionOf(html, [before, name]) {
  const parts = html.split(before).slice(1);
  return parts.find((part) => part.trim().split(/\s*</)[0] === name) || '';
}

// The part before a heading, such as "Former Faculty", or before a tab: "#past".
// The same words may be in the menu at the top, so the last one counts.
function before(html, heading) {
  const mark = heading[0] === '#' ? `<[^<>]*\\bid="${heading.slice(1)}"` : `<[^<>]*>\\s*${heading}\\s*<`;
  const at = [...html.matchAll(new RegExp(mark, 'gi'))].at(-1)?.index;
  return at === undefined ? html : html.slice(0, at);
}

// A page with a department filter keeps each person's department in its own
// data, next to the address of their page there.
function departmentsInside(body) {
  return new Map([...body.matchAll(/\\"urlID\\":\\"([^"\\]+)\\"[^{}]*?\\"department\\":\\"([^"\\]{3,90})\\"/g)].map(([, id, department]) => [id, department]));
}

// What a check looks through: the page's text, or the names and titles in its data.
function sourceText(whole, until) {
  const body = until ? before(whole, until) : whole;
  const data = asData(body);
  return data ? readData(data, { domain: 'x' }).map((p) => `${p.name}\n${p.title}`).join('\n') : htmlToText(body);
}

// Only a link whose address has the person's own name in it: these pages also
// link to the profiles of students and colleagues.
function linkedinIn(links, name) {
  const parts = name.toLowerCase().split(/[^a-z]+/).filter((part) => part.length > 3);
  const own = links.map((link) => link.url).find((href) => {
    const slug = href.match(/^https:\/\/(?:\w+\.)?linkedin\.com\/in\/([\w%.-]+)/i)?.[1].toLowerCase();
    return slug && parts.some((part) => slug.includes(part));
  });
  return own?.replace(/[?#].*$/, '') || '';
}

// ".faculty-card", "div.row", "li" and "[itemprop=name]" are enough here.
function matches(el, selector) {
  return selector.split(',').some((one) => {
    const [, tag, rest] = one.trim().match(/^([a-z0-9]*)(.*)$/i);
    if (tag && el.name !== tag) return false;
    const classes = (el.attribs?.class || '').split(/\s+/);
    return [...rest.matchAll(/\.([\w-]+)|\[([\w-]+)(?:=([^\]]+))?\]/g)].every(([, cls, attr, value]) => (cls ? classes.includes(cls) : value ? el.attribs?.[attr] === value : attr in (el.attribs || {})));
  });
}

// ---------- Departments and fields ----------

// Every field the page can show, in the order the focus departments come first.
const DEPARTMENTS = [
  // One school for both: the field then comes from their topics.
  ['EECS', '', /\belectrical (?:and|&) computer sciences?\b|\bcomputing (?:and|&) electrical\b/i],
  ['AI', 'Artificial Intelligence and Data Science', /\b(?:artificial intelligence|data science|machine learning|dsai|aids|scai|cds|computational and data sciences?)\b/i],
  ['CSE', 'Computer Science and Engineering', /\b(?:computer|cse|csa|information technology|informatics|software engineering|information science)\b/i],
  ['EE', 'Electrical and Electronics Engineering', /\belectrical\b.{0,25}\belectronics?\b|\beee\b/i],
  ['ECE', 'Electronics and Communication Engineering', /\b(?:electronics?|ece|communication engineering|telecommunications?)\b/i],
  ['EE', 'Electrical Engineering', /\belectrical\b|^ee$/i],
  ['ROB', 'Robotics', /\b(?:robotics|mechatronics)\b/i],
  ['ME', 'Mechanical Engineering', /\bmechanical\b|^me$/i],
  ['CE', 'Civil Engineering', /\b(?:civil|infrastructure)\b/i],
  ['CHE', 'Chemical Engineering', /\bchemical\b(?! scienc)/i],
  ['OTHER', '', /\b(?:metallurg\w*|materials?(?: science)? (?:and|&)|aerospace|aeronautical|biomedical|biotechnology|bioengineering|mining|petroleum|industrial|production|textile|ocean|naval|engineering design|instrumentation|computational biology)\b/i],
];
const NOT_ENGINEERING = /\b(?:arts|natural sciences?|mathematics|maths|physics|chemistry|humanities|social|english|management|economics|physical education|library|liberal arts|basic sciences?|earth|climate|applied sciences?|architecture|planning)\b/i;

// A line that is a department's name and nothing else.
const BARE = /^(?:(?:(?:computer|information|electronics?|electrical|communications?|telecommunications?|instrumentation|mechanical|mechatronics|automation|civil|chemical|metallurgical|materials?|industrial|production|mining|aerospace|biomedical|data|mathematical) ?(?:science|technology|sciences|engineering)?,? ?(?:&|and)? ?)+(?:engineering|sciences?|technology|artificial intelligence|computing)|mathematics|physics|chemistry|natural sciences|humanities(?: .{2,30})?|management(?: studies)?|design|applied (?:physics|mathematics|chemistry|sciences?))(?: (?:discipline|programme))?$/i;
// "Assistant Professor (ECE)", "Professor (CSE, HCD)"
const CODES = { CSE: 'Computer Science and Engineering', ECE: 'Electronics and Communication Engineering', EEE: 'Electrical and Electronics Engineering', IT: 'Information Technology', CB: 'Computational Biology' };

// "Department of ..." on someone's card -> { field, department }, or null.
function departmentFrom(lines) {
  for (const line of lines) {
    if (line.length > 140) continue;
    const codes = line.match(/\bprofessor\s*\((?!hag|grade)([a-z]{2,4}(?:,\s*[a-z]{2,4})*)\)/i)?.[1].split(/,\s*/);
    if (codes) {
      const code = codes.find((one) => CODES[one.toUpperCase()]);
      return code ? { field: DEPARTMENTS.find(([, , pattern]) => pattern.test(CODES[code.toUpperCase()]))[0], department: CODES[code.toUpperCase()] } : { field: '', department: '' };
    }
    // "Assistant Professor, Mathematics" names it too.
    const named = line.match(/^(?:assistant |associate )?professor\s*(?:\([^)]*\))?\s*(?:[,–-]|\bof\b|\bin\b)\s*(.{2,90})$/i)?.[1] || line.match(/\b(?:dept\.?|department|school|discipline|centre|center)\s*(?:of|:|for)?\s*(.{2,90})/i)?.[1] || line.match(/^(.{2,70}?),? (?:department|dept\.?)$/i)?.[1] || (line.length < 80 && (BARE.test(line) || /^[A-Z&]{2,5}$/.test(line)) ? line : '');
    if (!named) continue;
    const found = DEPARTMENTS.find(([, , pattern]) => pattern.test(named));
    if (found && !(NOT_ENGINEERING.test(named) && !/engineering|computer/i.test(named))) {
      // Its own name for itself, unless that's an abbreviation or has more text after it.
      const official = squash(named).replace(/[.;|].*$|,\s*(?:iit|nit|iiit|indian|national|institute)\b.*$/i, '').trim();
      return { field: found[0], department: /^[A-Z][a-z]+[A-Za-z&,()\s-]{4,66}$/.test(official) ? official : found[1] || official };
    }
    if (NOT_ENGINEERING.test(named)) return { field: '', department: '' };
  }
  return null;
}

// "Ph.D. (Mathematics)", "PhD in Physics, IISc"
const notEngineer = (lines) => lines.some((line) => line.length < 200 && /\bph\.?\s?d\b/i.test(line) && NOT_ENGINEERING.test(line) && !/engineering|computer|\bcse?\b/i.test(line));

// A department's own website names it at the top, sometimes over two lines.
function departmentOfSite(lines) {
  const at = lines.slice(0, 40).findIndex((line) => /^(?:department|school|centre|center) of\b/i.test(line));
  if (at < 0) return null;
  return departmentFrom([/ of$/i.test(lines[at]) ? `${lines[at]} ${lines[at + 1]}` : lines[at]]);
}

const TOPICS = {
  AI: /\b(?:artificial intelligence|machine learning|(?:deep|transfer|representation|federated) learning|brain.?computer|data (?:science|mining|analytics)|nlp|natural language|computer vision|neural networks?|reinforcement learning|pattern recognition|(?:image|video|speech) (?:processing|understanding|recognition|analysis)|information retrieval|generative|llms?|recommender|knowledge (?:graphs?|representation)|computational linguistics|machine translation|multi.?agent|speech|visuali[sz]ation|soft.?computing|ai|ml)\b/i,
  CSE: /\b(?:algorithms?|operating systems?|compilers?|databases?|software|programming|cloud|distributed (?:systems?|computing)|computer (?:architecture|networks?|graphics|systems)|cyber.?security|cryptograph\w*|blockchain|theoretical computer science|formal (?:methods|verification)|parallel computing|high.performance computing|networks?.on.chips?|zero.knowledge|named data|human.?computer|internet of things|iot|networks? security|information security|network forensics|data (?:management|systems|structures)|web|quantum (?:algorithms?|comput\w*|cryptograph\w*|information)|computational (?:complexity|geometry|topology))\b/i,
  ECE: /\b(?:vlsi|(?<!power )electronics|microelectronics?|nano.?electronics?|semiconductors?|wireless|communications?|signal processing|antennas?|microwaves?|rf|photonics?|optoelectronics?|optical (?:communications?|networks?|fib\w*)|embedded|analog|mixed.signal|ofdm|mimo|cognitive radio|networks?.on.chips?|mems|integrated circuits?|circuits?|radar|information theory|(?:index|network|channel) coding|coding theory|coded caching|electromagnetics?|digital (?:design|circuits|systems)|fpga|5g|6g|solid.state devices?|spintronics?|sensors?)\b/i,
  EE: /\b(?:power (?:systems?|electronics|quality|converters?|engineering)|electrical (?:machines?|drives?)|electric (?:vehicles?|drives?|machines?)|smart grids?|micro.?grids?|renewable energy|high voltage|control (?:systems?|theory|engineering)|nonlinear control|energy (?:systems?|storage|management))\b/i,
  ROB: /\b(?:robot\w*|motion planning|autonomous (?:vehicles?|systems?)|mechatronics|drones?|uavs?)\b/i,
};

const SOCIETY = /\b(?:complex dynamics|root-?finding|economics?|econom(?:y|ic)|politic\w*|geopolitic\w*|history|histor\w+|sociolog\w*|anthropolog\w*|literature|philosophy|ethics|governance|gender|caste|urban studies|feminis\w*|culture|finance|marketing|accounting|organi[sz]ational|psycholog\w*|particle physics|cosmology|astro\w*|ecology|climate|linguistic divergence|algebra|topology|number theory|differential equations?)\b/i;

// The department's field first, then others their own topics name. A department
// of electrical engineering often covers electronics too, for example.
function fieldsFor(field, interests) {
  const text = interests.join('; ');
  const named = Object.keys(TOPICS).filter((key) => TOPICS[key].test(text));
  if (!field) return named;
  if (field === 'EECS') return named.length ? named : ['CSE', 'EE'];
  const near = { AI: ['CSE', 'ROB'], CSE: ['AI', 'ROB'], ECE: ['AI', 'EE', 'ROB'], EE: ['ECE', 'AI', 'ROB'], ROB: ['AI'], ME: ['ROB', 'AI'] }[field] || ['AI'];
  return [field, ...near.filter((key) => named.includes(key))];
}

// Without a department, most of someone's topics have to be engineering ones: an
// economist may list "AI and society" too.
function mostlyEngineering(interests) {
  const named = interests.filter((topic) => Object.values(TOPICS).some((pattern) => pattern.test(topic))).length;
  return named > 0 && named * 3 >= Math.min(interests.length, 6) && !interests.some((topic) => SOCIETY.test(topic) && !Object.values(TOPICS).some((pattern) => pattern.test(topic)));
}

// ---------- A person's own page ----------

// A tab's title sits in a row with the other titles. Put it above its own text.
function joinTabs(doc) {
  const ids = new Map();
  const tabs = [];
  const plain = [];
  const look = (node) => {
    const attribs = node.attribs || {};
    if (attribs.id && !ids.has(attribs.id)) ids.set(attribs.id, node);
    const target = attribs.role === 'tab' ? attribs['aria-controls'] || attribs.href || attribs['data-bs-target'] || attribs['data-target']
      : /^(?:tab|pill)$/.test(attribs['data-bs-toggle'] || attribs['data-toggle'] || '') && (attribs['data-bs-target'] || attribs['data-target'] || attribs.href);
    if (target) tabs.push([node, target.replace(/^.*#/, '')]);
    // A plain link to "#research" is a tab too when that is what the block it opens is called.
    else if (node.name === 'a' && /^#./.test(attribs.href || '')) plain.push([node, attribs.href.slice(1)]);
    const children = node.children || [];
    // Tags in a row ("Robotics" "Control") are one line in HTML, but not one topic.
    const isTagLabel = (child) => child?.name === 'span' && /\b(?:chip|badge|tag|pill|rounded)/i.test(child.attribs?.class || '');
    if (children.filter(isTagLabel).length > 1) node.children = children.flatMap((child) => (isTagLabel(child) ? [child, ...parseDocument('<br>').children] : [child]));
    children.forEach(look);
  };
  look(doc);
  tabs.push(...plain.filter(([, id]) => /\btab-(?:content|pane)\b/.test(ids.get(id)?.attribs?.class || '')));
  for (const [tab, id] of tabs) {
    const panel = ids.get(id);
    const label = squash(linesOf(getOuterHTML(tab)).join(' '));
    if (!panel || panel === tab || !label || label.length > 60) continue;
    panel.children.unshift(...parseDocument(`<p>${label.replace(/[<>&]/g, ' ')}</p>`).children);
    tab.children = [];
  }
}

// Its text without menus and footers, one line per block.
function pageLines(html) {
  const doc = parseDocument(String(html).replace(/<!--[\s\S]*?-->/g, ' '));
  joinTabs(doc);
  const strip = (node) => {
    node.children = (node.children || []).filter((child) => !(isTag(child) && (skipped(child) || /\b(?:navbar|nav-menu|main-menu|site-footer|site-header|breadcrumb|menu-item)\b/i.test(`${child.attribs?.class || ''} ${child.attribs?.id || ''}`))));
    node.children.forEach(strip);
  };
  strip(doc);
  return { lines: linesOf(getOuterHTML(doc)), doc };
}

// The lines around someone's name at the top of their own page. Menus and the
// rest of the page may name other departments.
function linesByName(lines, name) {
  const words = name.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 2);
  const at = lines.findIndex((line, i) => line.length < 120 && words.length && words.every((word) => line.toLowerCase().includes(word)) && lines.slice(i, i + 8).some((near) => RANK.test(near)));
  return at < 0 ? [] : lines.slice(at, at + 14);
}

// The title on someone's own page: the first short line with one, near the name.
function titleOnPage(lines, name) {
  const last = name.toLowerCase().split(' ').filter((word) => word.replace(/\W/g, '').length > 2).at(-1) || name.toLowerCase();
  const at = lines.findIndex((line) => line.length < 120 && line.toLowerCase().includes(last));
  if (at < 0) return '';
  // "Assistant Professor, Ph.D (TIFR)" is a title. "Ph.D under Professor Rao" isn't.
  const near = lines.slice(at, at + 14).find((line) => line.length < 130 && RANK.test(line) && !/\b(?:19|20)\d\d\b|\bformer|previous/i.test(line) && !/ph\.?d\b/i.test(line.replace(/^(?:(?:associate|assistant) )?professor\b(?!.*\b(?:under|supervis\w+|guid\w+)\b).*/i, '')));
  return near ? titleFrom(near) : '';
}

// "Professor, Dept of Electrical Engg, IIT Bombay, 2009 – present" -> the title
// and that line, for pages that give a title only in someone's career history.
function titleFromCareer(lines, institute) {
  const words = institute.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 2);
  const now = lines.find((line) => line.length < 170 && /^[•\s-]*(?:associate |assistant )?prof/i.test(line) && /\b(?:present|till date|to date|onwards?|current)\b\W*$/i.test(line)
    && words.every((word) => line.toLowerCase().includes(word)) && titleFrom(line));
  return now ? { title: titleFrom(now), proof: now.replace(/^[•\s-]+/, '') } : null;
}

// ---------- Do they supervise BTech students? ----------

const UNDERGRAD = /\b(?:b\.?\s?tech|b\.\s?e\b|be\/b|under-?\s?grad(?:uate)?s?|ug\b(?!c)|bachelor'?s?\b(?! of)|btp\b|interns?\b|internships?\b)/i;
const INVITE = /\b(?:looking for|(?:needed|required|wanted)\b.{0,30}\b(?:intern|b\.?\s?tech|under-?graduate)|seeking|(?:are|is|always) welcome|welcomes?|encouraged|invit(?:e|es|ed|ing)|openings?|open (?:positions?|to)|hiring|recruiting|interested\b.{0,60}\b(?:contact|e-?mail|write|apply|reach|get in touch|send|drop)|(?:contact|e-?mail|write to|reach out to|drop)\b.{0,50}\bme\b|send (?:me|your|an)|positions? (?:are |is )?(?:available|open)|opportunit(?:y|ies) (?:are |is )?(?:available|for|open)|i (?:take|accept|offer|host|mentor))\b/i;
const REFUSE = /\b(?:not (?:\w+ )?(?:taking|accepting|looking|available|able|offer\w*|hiring|consider\w*|entertain\w*|have)|no (?:openings?|positions?|vacanc\w*|internships?|summer)|(?:generally|usually|normally) (?:do not|don.t|avoid)|(?:do|does|will|can|could) ?n[o']t|don.t|cannot|can.t|won.t|unable|currently full|closed|regret|filled|unfortunately|only (?:ph\.?d|for iit|internal))\b/i;
const SUPERVISED = new RegExp([
  /\b(?:guid(?:ed|ing)|supervis(?:ed|ing|ion)|mentor(?:ed|ing)|advis(?:ed|ing))\b.{0,60}\b(?:b\.?\s?tech|under-?graduates?|ug|btp|interns)\b/,
  /\b(?:b\.?\s?tech|under-?graduate|ug|b\.\s?e)\.?\b[^.]{0,40}\b(?:projects?|thes[ie]s|dissertations?|students?|scholars?)\b[^.]{0,40}\b(?:guid(?:ed|ance)|supervis(?:ed|ion)|completed|mentored|ongoing|graduated)\b/,
  /\b(?:completed|ongoing|current|former|past|graduated|alumni)\b.{0,15}\b(?:b\.?\s?tech|under-?graduate|ug|summer|research)\b.{0,20}\b(?:students?|projects?|interns?|thes[ie]s)\b/,
  /^(?:list of )?(?:b\.?\s?tech|under-?graduate|ug)\.?\s*(?:\([^)]{0,20}\))?\s*(?:projects?|students?|thes[ie]s|btp|interns?|supervision|guidance|supervisees|advisees|mentees)(?:\s+(?:supervision|supervised|guidance|guided|completed))?\s*(?:\(.{0,30}\))?\s*:?$/,
  // "B.Tech projects: 24", "B. Tech. Completed: 2 (Ongoing: 2)"
  /\b(?:b\.?\s?tech|under-?graduate|ug)\.?\s*(?:projects?|thes[ie]s|students?|dissertations?)?\s*(?:guided|supervised|completed)?\s*[:=–-]\s*(?:more than |over |about |> ?)?[1-9]\d{0,2}\b(?!\d)/,
  /^(?:past |former |summer |research |project |previous |current )?(?:summer |research )?interns\s*(?:\(.{0,20}\))?\s*:?$/,
].map((pattern) => pattern.source).join('|'), 'i');
// Their own degree, their teaching, and the institute's own notices don't count.
const ELSEWHERE = /\b(?:taught|teach(?:es|ing)?|course|syllabus|lecture|semester|admission|received|obtained|earned|degree (?:in|from)|graduated from|alumnus|curriculum|textbooks?|reviewer|marksheets?|convener|coordinator|committee|counsell?or|dean|warden|placement|in-?charge|fee|timetable|examination|regulations|minor|honou?rs program)\b/i;
// "Nil", or the first number of a list of courses: "UG: 1."
const NONE = /(?::|-|–)\s*(?:0|00|nil|none|na|n\/a|-+)\s*$|^(?:ug\s*[:–-]\s*)+\d{1,2}[.)]$/i;

const sentencesOf = (line) => line.split(/(?<=[.!?])(?<!\b(?:B|M|Ph|Dr|Prof|e\.g|i\.e|Mr|Ms|Tech|no|etc)\.)\s+(?=[A-Z(“"])/);
const oldYear = (text, now) => { const years = (text.match(/\b20[0-3]\d\b/g) || []).map(Number); return years.length > 0 && Math.max(...years) < now.getFullYear() - 1; };

// A line that could be a student or a project, not the next heading or menu item.
const HEADING = /\b(?:thes[ie]s|ph\.?\s?ds?|m\.?\s?tech|masters?|students?|projects?|supervised|awards?|leadership|publications?|teaching|research|current position|links?|home)\b/i;
const isEntry = (line) => /\b(?:19|20)\d\d\b/.test(line) || /^(?:\d+[.)]|\[\d+\]|name\s*:)/i.test(line) || line.length > 45 || (Boolean(nameFrom(line)) && !HEADING.test(line));

// What a page seems to say. A person then reads the quote before it is shown
// (data/btechReviewed.json), because pages also say "no internships", or ask for
// MTech students only, in words a rule can't tell apart.
// A list of students is shown by its heading only ("B.Tech Projects"), because
// its students didn't ask to be on this site. Counts and sentences stay, without names.
function withoutStudents(whole) {
  // "Projects: 06 (Ongoing); 1. Asha Rao (2311)" and "Ms. Asha Rao, B.Tech, under the supervision of ..."
  const full = whole.replace(/[;,]?\s*\b1[.)]\s+\p{Lu}.*$/u, '').replace(/^(?:mr|ms|mrs|miss)\b\.?\s+(?:\p{Lu}[\p{L}.]*\s?){1,4},\s*/iu, '');
  const [, heading, rest] = full.match(/^([^:]{2,75}?)\s*:\s+(\S.*)$/) || [];
  return heading && UNDERGRAD.test(heading) && !/^(?:\d{1,3}\b(?![.)])|guided|supervised|several|many|over|more|numerous|total)/i.test(rest) ? heading : full;
}

// { label: 'open' | 'guided', quote, full } in the page's own words, or null.
// rejected: says whether someone has already read a quote and turned it down.
function btechEvidence(lines, { now = new Date(), common = new Set(), rejected = () => false } = {}) {
  let guided = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // A heading that many pages share is fine if this page has its own text right under it.
    const shared = common.has(line);
    if ((shared && (line.length > 60 || common.has(lines[i + 1] ?? line))) || line.length > 1500) continue;
    for (const sentence of sentencesOf(line)) {
      if (sentence.length < 4 || sentence.length > 420 || !UNDERGRAD.test(sentence)) continue;
      const invite = squash(sentence).slice(0, 300);
      if (!shared && INVITE.test(sentence) && sentence.length > 25 && !REFUSE.test(`${line} ${lines[i + 1] || ''}`) && !ELSEWHERE.test(sentence) && !oldYear(sentence, now) && !rejected(invite)) return { label: 'open', quote: invite, full: invite };
      if (guided || !SUPERVISED.test(sentence) || ELSEWHERE.test(sentence) || NONE.test(sentence)) continue;
      // A heading needs something under it that isn't another heading or "Nil".
      const heading = sentence.length < 60 && !/\d|\b(?:has|have|is|are|was|were)\b/i.test(sentence);
      const under = lines.slice(i + 1, i + 4).filter((next) => !common.has(next));
      if (heading && !under.slice(0, 2).some(isEntry)) continue;
      if (heading && (!under.length || /^(?:nil|none|na|n\/a|0|-+|no .*|to be .*)$/i.test(under[0]) || NEXT_LABEL.test(under[0]) || SUPERVISED.test(under[0]))) continue;
      const quote = squash(heading ? `${sentence.replace(/:$/, '')}: ${under.slice(0, 2).join('; ')}` : sentence).slice(0, 300);
      if (!rejected(quote)) guided = { label: 'guided', quote: withoutStudents(quote), full: quote };
    }
  }
  return guided;
}

module.exports = { DEPARTMENTS, btechEvidence, withoutStudents, fixTitles, linesByName, titleFromCareer, departmentFrom, departmentOfSite, notEngineer, mostlyEngineering, fieldsFor, pageLines, readPage, sourceText, titleOnPage, emailsFrom, interestsFrom, linesOf, looseTopics, worksElsewhere, PERSONAL, RETIRED, AWAY, postElsewhere, linkedinIn, linksIn, nameFrom, officePhone, readPeople, splitTopics, titleFrom };
