// What the Internships page accepts, and what it reads from a listing's own
// words: field, level, year of study, work mode and place. Nothing is assumed:
// what a listing doesn't say stays empty.

const clean = (value, max = 200) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- Field ----------

const INTERNSHIP = /\b(?:intern|interns|internship|internships|co-?op)\b/i;
// Work in other departments, even at an engineering company.
const OTHER_WORK = /\b(?:sales|marketing|talent|recruit\w*|hr|people|human resources?|finance|financial|fico|account(?:ing|ant|s)?|audit|tax|legal|law|counsel|policy|communications?|content|brand\w*|community|customer|support|success|operations manager|business|strategy|strategic|partnerships?|procurement|sourcing|supply chain|product (?:manage\w*|design\w*|specialist|market\w*)|ux|ui|graphics?|artist|editorial|editing|editor|copywrit\w*|writ(?:er|ing)|trad(?:er|ing)|compliance|collections|events?|administrati\w*|knowledge management|workplace|facilities|biolog\w*|tele\s?call\w*|ambassador|mantri|volunteer\w*|fundrais\w*|teach\w*|tutor|trainer|counsell?\w*|social (?:media|work)|seo|smo|canva|photograph\w*|videograph\w*|data entry|medical coding|psycholog\w*|nutrition\w*|fashion|cinematograph\w*|film|animation|operators?|hospitality|tourism|entrepreneur\w*|growth|fulfil?lment)\b/i;
// Engineering wins over the words above ("Software Engineer, Trading Systems").
const ENGINEERING = /\b(?:software|sde|swe|hardware|firmware|machine learning|data scien\w*|developer|development engineer|electrical|embedded|fpga|asic|security engineer\w*|forward deployed|research scientist|full.?stack|robotics)\b/i;

const FIELDS = {
  AI: /\b(?:ai|a\.i\.|ai\/ml|aiml|artificial intelligence|machine learning|ml|deep learning|llms?|nlp|natural language|computer vision|reinforcement learning|data scien\w*|data analy\w*|big data|perception|generative|gen.?ai|applied scien\w*|prompt engineer\w*)\b/i,
  CSE: /\b(?:software|swe|sde|developers?|programm(?:er|ing)|coding|back-?end|front-?end|full-?stack|mern|mean stack|java|python|php|c\+\+|react(?:js)?|node(?:js)?|django|flutter|\.net|dot ?net|infrastructure(?! (?:and|&|construction|projects?)\b)|platform|cloud|aws|azure|devops|sre|site reliability|systems? (?:engineer\w*|architect\w*)|security|cyber\w*|ethical hacking|penetration test\w*|data (?:engineer\w*|structures?)|databases?|sql|compilers?|kernel|web|mobile app\w*|app develop\w*|ios|android|algorithms?|computer (?:science|engineer\w*|network\w*)|information technology|it intern|blockchain|technology|quantitative dev\w*|quantum (?:comput\w*|algorithms|applications|architecture)|forward deployed|member of technical staff|qa|quality assurance|(?:software|automation|manual) test\w*|solutions? engineer\w*|salesforce|sap|servicenow|citrix|identity ?(?:and )?access ?manag\w*|rendering engineer\w*|game develop\w*)\b/i,
  ECE: /\b(?:hardware|asic|fpga|rtl|vlsi|very large scale integration|soc|silicon|chips?|semiconductors?|design verification|physical design|dft|analog|mixed.signal|rf|wireless|firmware|embedded|iot|internet of things|signal processing|signal integrity|photonics?|optical|optics|pcb|antennas?|(?<!power )electronics?|telecom\w*|interconnect|serdes|microcontrollers?)\b/i,
  EE: /\b(?:electrical|power (?:electronics|systems?|engineer\w*|delivery|integrity|plant)|batter(?:y|ies)|energy|solar|grid|high voltage|motor (?:control|drive)s?|ev|electric (?:vehicles?|motors?|machines?)|inverters?|substations?)\b/i,
  ROB: /\b(?:robot\w*|mechatronics?|drones?|uavs?|industrial automation|plc|scada)\b/i,
  ME: /\b(?:mechanical|autocad|solidworks|catia|cnc|cam design\w*|ansys|creo|cad|hvac|automotive|automobile|thermal|cfd|fea|manufacturing|production engineer\w*|3d print\w*|additive|machine design|product development engineer\w*|industrial engineer\w*|mechanics)\b/i,
  CE: /\b(?:civil|structural (?:engineer\w*|design)|construction|site engineer\w*|survey(?:ing|or)|bim|revit|staad|geotechnical|irrigation|highways?|water (?:resources?|treatment)|waste water|quantity survey\w*)\b/i,
  CHE: /\b(?:chemical (?:engineer\w*|process\w*|plant)|process engineer\w*|petro\w*|refinery|aspen)\b/i,
  OTHER: /\b(?:aerospace|aeronautic\w*|avionics|aircraft|airworthiness|space (?:tech\w*|engineer\w*|scien\w*)|satellites?|biomedical|bio.?technology|bioinformatics|metallurg\w*|materials? (?:scien\w*|engineer\w*)|mining|marine engineer\w*|environment\w* engineer\w*|agricultur\w* engineer\w*|food technolog\w*|textile|gis|remote sensing|geospatial)\b/i,
};
const fieldIds = Object.keys(FIELDS);

// known: the company's field, for research internships that don't name one.
// skills: the portal's own list, used only when the title says nothing.
function fieldsOf(title, team = '', known = '', skills = []) {
  if (OTHER_WORK.test(title) && !ENGINEERING.test(title)) return [];
  const inTitle = fieldIds.filter((field) => FIELDS[field].test(title));
  if (inTitle.length) return inTitle;
  if (known && /\bresearch\b/i.test(title)) return [known];
  // "Intern" or "Research Intern" says little: look at the team.
  if (OTHER_WORK.test(team)) return [];
  const inTeam = fieldIds.filter((field) => FIELDS[field].test(team));
  if (inTeam.length) return inTeam;
  const counts = fieldIds.map((field) => [field, skills.filter((skill) => FIELDS[field].test(skill)).length]);
  const inSkills = counts.filter(([, n]) => n >= 2 && n >= skills.length / 3).map(([field]) => field);
  if (inSkills.length) return inSkills;
  return /\bengineer(?:ing)?\b/i.test(team) && !skills.length ? ['CSE'] : [];
}

const FOR_SCHOOLS = /\bhigh.?school\b/i;
// The role itself comes last: "Robotics & Automation Procurement Intern" buys things.
const OTHER_ROLE = /\b(?:procurement|sourcing|marketing|sales|recruit\w*|hr|finance|accounting|content|communications?|business development)\s+(?:intern(?:ship)?|trainee|associate|executive)\b/i;
const isOtherWork = (title) => FOR_SCHOOLS.test(title) || OTHER_ROLE.test(title) || (OTHER_WORK.test(title) && !ENGINEERING.test(title));

// "Summer 2026 Intern" is over once 2027 starts.
function isPastRound(title, now) {
  const years = (title.match(/\b20\d\d\b/g) || []).map(Number);
  return years.length > 0 && Math.max(...years) < now.getFullYear();
}

// ---------- Level: open to someone still doing a BTech ----------

// Sentences, one per line or full stop. "e.g.", "B.Tech." and "Ph.D." don't end one.
const sentences = (text) => String(text).split(/\n|(?<=[.!?;])(?<!\b\w{1,2}\.\w\.)(?<!\b(?:B|M)\.(?:Tech|Sc|E)\.)\s+(?=[A-Z•])/).map((part) => part.replace(/^[\s•*·–-]+/, '').trim()).filter(Boolean);

const UNDERGRADUATE = /\b(?:b\.?\s?tech|b\.?\s?e\.?(?=[\s,/)(.]|$)|b\.?\s?s\.?(?=[\s,/)(]|$)|bachelor\w*|under-?\s?graduat\w*|engineering students?|(?:college|university) students?|all (?:students|disciplines|branches)|(?:1st|2nd|3rd|4th|first|second|third|fourth|final|pre-?final|penultimate)[ -]years?)\b/i;
const ADVANCED = /\b(?:ph\.?\s?d|doctora\w*|post-?\s?doc\w*|master[’']?s?(?= (?:degree|student|program|or|and|in|\/)|,|\)|$)|m\.?\s?tech|m\.?\s?s\.?(?= (?:degree|student|or|in)|\/ph)|mba|post-?\s?graduat\w*|(?<!under)graduate (?:student|degree|program)s?)\b/i;
const DEGREE_DONE = /\b(?:(?:must|should) have (?:completed|graduated)|(?:have |has )?completed (?:your|a|an|their|the)?\s*(?:bachelor|degree|graduation|b\.?\s?tech|engineering)|(?:fresh|recent|new) graduates? only|only (?:fresh |recent )?graduates|graduates only|degree holders?|bachelor[’']?s degree (?:is )?(?:required|mandatory))\b/i;
const STILL_STUDYING = /\b(?:pursuing|enrolled|students?|undergraduates?|final|penultimate|current(?:ly)?|or (?:are )?completing)\b/i;
// "2+ years of experience", but not "no prior experience" or "0-1 years".
const EXPERIENCE = /\b(?:minimum (?:of )?|at least |over )?([1-9]\d?)\s?(?:\+|[-–] ?\d+|to \d+)?\s*(?:years?|yrs?)[’']?\s+(?:of )?(?:\w+[ -]){0,4}experience\b/i;

// Why a BTech student can't take it, or nothing.
function notForUndergraduates(title, text, degrees = []) {
  if (ADVANCED.test(title) && !UNDERGRADUATE.test(title)) return 'its title asks for a higher degree';
  const all = sentences(text);
  if (degrees.length) {
    const list = degrees.join(' / ');
    const named = /\b(?:b\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|bca|bba|b\.?\s?com|b\.?\s?a\b|bachelor|m\.?\s?tech|m\.?\s?e\b|m\.?\s?sc|mca|mba|m\.?\s?com|ph\.?d|diploma|iti|polytechnic)\b/i.test(list);
    if (named && !/\b(?:b\.?\s?tech|b\.?\s?e\b|bachelor of (?:technology|engineering))/i.test(list) && !all.some((line) => /\b(?:b\.?\s?tech|b\.\s?e\b|engineering students?|undergraduate)/i.test(line))) return 'its degrees leave out BTech';
  }
  const asksHigher = all.some((line) => ADVANCED.test(line) && /\b(?:pursuing|enrolled|student|candidate|degree|require|must|eligib|qualif|program|working towards?)/i.test(line));
  const open = degrees.some((d) => /b\.?\s?tech|b\.?\s?e\b/i.test(d)) || all.some((line) => UNDERGRADUATE.test(line));
  if (asksHigher && !open) return 'it asks for a higher degree';
  if (all.some((line) => DEGREE_DONE.test(line) && !STILL_STUDYING.test(line))) return 'it asks for a completed degree';
  if (all.some((line) => EXPERIENCE.test(line) && !/\b(?:no|not|without|0|our|we|team|company|industry leaders?|mentors?)\b/i.test(line))) return 'it asks for work experience';
  return '';
}

// A programme that students pay for isn't an internship. "No fee is charged" is fine.
const chargesFee = (text) => sentences(text).some((line) => !/\b(?:no|not|never|without|free|zero|nil|refundable)\b/i.test(line)
  && /\bfees?\b[^.]{0,30}\d[\d,]{2,}|\b(?:fees?|charges)\b.{0,20}\b(?:may be |is |are |will be )?(?:applicable|payable)|\bpayment of (?:rs\.?|inr|₹)?\s?\d/i.test(line));

// ---------- Year of study ----------

const NUMBER = { '1st': 1, first: 1, i: 1, '2nd': 2, second: 2, ii: 2, '3rd': 3, third: 3, iii: 3, '4th': 4, fourth: 4, iv: 4, final: 4, last: 4, prefinal: 3, penultimate: 3 };
const ORDINAL = '(?:1st|2nd|3rd|4th|first|second|third|fourth|pre-?\\s?final|penultimate|final)';
const YEAR = new RegExp(`\\b${ORDINAL}(?:[\\s-]*(?:years?|yr)?[\\s-]*(?:,|/|&|and|or|to|through|[-–])*[\\s-]*${ORDINAL})*[\\s-]*(?:years?|yr)\\b(\\s*(?:and|or|&)\\s*(?:above|beyond|later|higher|onwards?)|\\s*onwards?)?`, 'gi');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const ABOUT_STUDENTS = /\b(?:students?|eligib\w*|pursuing|enrolled|under-?\s?graduat\w*|b\.?\s?tech|b\.?\s?e\b|bachelor\w*|semester|batch|degree|apply|candidates?|engineering|cgpa|open (?:to|for)|qualification)\b/i;
const NOT_ABOUT_THEM = /\b(?:placement|m\.?\s?tech\s*[-,(]|last \d|first year of (?:the|work|operation)|passed? ?-?outs?|postgraduate (?:course|degree)|taught)\b/i;
const BATCH = /\b(?:batch(?:es)?|class|graduat(?:e|es|ing|ion)|pass(?:ing|ed)?[ -]?out)\b/i;

// Only what the listing says: years of study, and graduation years.
function yearsIn(text) {
  const years = new Set();
  const batches = new Set();
  for (const sentence of sentences(text)) {
    // "…or the first year of a postgraduate degree" isn't about a BTech.
    const line = sentence.replace(new RegExp(`(?:\\b${ORDINAL}\\b[\\s,/&-]*(?:or|and|to)?\\s*)+years? (?:of|in) (?:an? |their |the )?(?:post|master|m\\.?\\s?tech|m\\.?\\s?e\\b|mba|mca|ph).*`, 'i'), '');
    if (/\b(?:any|all|every) years?\b.{0,40}\bstudents?\b|\bstudents? (?:of|from|in) (?:any|all|every) years?\b/i.test(line)) [1, 2, 3, 4].forEach((n) => years.add(n));
    if (ABOUT_STUDENTS.test(line) && !NOT_ABOUT_THEM.test(line)) {
      for (const [whole, onwards] of line.matchAll(YEAR)) {
        const found = [...whole.toLowerCase().matchAll(new RegExp(ORDINAL, 'gi'))].map(([word]) => NUMBER[word.replace(/[\s-]/g, '')]).filter(Boolean);
        const range = found.length === 2 && /(?:\bto\b|through|[-–])/i.test(whole.replace(/pre-?\s?final/gi, '').replace(/(?:st|nd|rd|th|first|second|third|fourth|final)-years?/gi, ''));
        const [from, to] = [Math.min(...found), Math.max(...found)];
        for (let n = 1; n <= 4; n += 1) if (found.includes(n) || ((range || onwards) && n >= from && n <= (onwards ? 4 : to))) years.add(n);
      }
    }
    // "V/VI sem" and "5th semester" are the 3rd year.
    if (!/\bcomplet/i.test(line)) {
      for (const [whole] of line.matchAll(/\b(?:(?:[1-8](?:st|nd|rd|th)?|[IV]{1,4})(?: sem\w*)?[\s,/&-]*(?:and|or|to)?\s*)+\bsem(?:esters?)?\b/gi)) {
        for (const [term] of whole.matchAll(/\b(?:[1-8]|[IV]{1,4}\b)/g)) years.add(Math.ceil((Number(term) || ROMAN.indexOf(term) + 1) / 2));
      }
    }
    if (BATCH.test(line) && !/\b(?:january|february|march|april|may|june|july|august|september|october|november|december|summer|winter|spring|cohort|start\w*) 20\d\d batch/i.test(line)) {
      for (const [, from, to] of line.matchAll(/\b(20[23]\d)(?:\s*(?:to|[-–])\s*(20[23]\d))?\b/g)) {
        for (let year = Number(from); year <= Number(to || from) && year - from < 6; year += 1) batches.add(year);
      }
    }
  }
  return { years: [...years].sort(), batches: [...batches].sort() };
}

// A four-year BTech finishing in 2028 is in its 3rd year until mid-2027.
function yearsOfStudy({ years = [], batches = [] }, now = new Date()) {
  const finishing = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);
  const fromBatches = batches.map((year) => 4 - (year - finishing)).filter((n) => n >= 1 && n <= 4);
  return [...new Set([...years, ...fromBatches])].sort();
}

// ---------- Work mode and place ----------

const CITIES = [['Bengaluru', /\b(?:bengaluru|bangalore)\b/i], ['Hyderabad', /\bhyderabad\b/i], ['Pune', /\bpune\b/i], ['Chennai', /\bchennai\b/i], ['Mumbai', /\b(?:navi )?mumbai\b/i], ['Gurugram', /\b(?:gurgaon|gurugram)\b/i], ['Noida', /\b(?:greater )?noida\b/i], ['Delhi', /\b(?:new )?delhi\b/i], ['Kolkata', /\bkolkata\b/i], ['Ahmedabad', /\bahmedabad\b/i], ['GIFT City', /\bgift city\b/i], ['Kochi', /\bkochi\b/i], ['Coimbatore', /\bcoimbatore\b/i], ['Jaipur', /\bjaipur\b/i], ['Thiruvananthapuram', /\b(?:thiruvananthapuram|trivandrum)\b/i], ['Indore', /\bindore\b/i], ['Chandigarh', /\bchandigarh\b/i], ['Mysuru', /\b(?:mysuru|mysore)\b/i]];
const isIndia = (location) => /\bindia\b|\bIND\b/i.test(location) || CITIES.some(([, city]) => city.test(location));

// Only the places in India, when a job can be done in several countries.
function placeInIndia(location) {
  const parts = clean(location, 400).split(/\s*;\s*/).filter(isIndia);
  return clean([...new Set(parts)].join('; '), 160);
}

const modeOf = (...words) => {
  const text = words.filter(Boolean).join(' ');
  if (/\bhybrid\b/i.test(text)) return 'hybrid';
  return /\b(?:remote|work from home|wfh|virtual)\b/i.test(text) ? 'remote' : 'onsite';
};
// A hybrid office job usually says so only in the description.
const saysHybrid = (text) => sentences(text).some((line) => /\bhybrid\b.{0,40}\b(?:role|position|work\w*|model|mode|schedule|internship|office|policy)\b|\b(?:role|position|work\w*|internship)\b.{0,40}\bhybrid\b|\b[2-4] days (?:a|per|each|\/) ?week (?:in|from|at) (?:the |our )?office\b/i.test(line) && !/\bhybrid (?:cloud|cars?|vehicles?|electric)/i.test(line));

// A remote job abroad counts only if the listing itself says people in India can take it.
const acceptsIndia = (location, text) => /\b(?:worldwide|anywhere in the world|global remote)\b/i.test(location)
  || sentences(text).some((line) => /\b(?:candidates|applicants|students|interns|based|located|resid\w+|living|work(?:ing)?|hire|open|eligible)\b.{0,80}\bindia\b/i.test(line) && !/\b(?:not|except|excluding|unable|offices? in|team in)\b/i.test(line));

module.exports = { FIELDS, INTERNSHIP, acceptsIndia, chargesFee, clean, fieldsOf, isIndia, isOtherWork, isPastRound, modeOf, notForUndergraduates, placeInIndia, saysHybrid, sentences, yearsIn, yearsOfStudy };
