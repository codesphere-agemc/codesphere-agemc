// Public portfolio pages: off until turned on, what is never shown, choosing
// sections and projects, link previews and the sitemap list.
// Usage (from server/): npm run test:portfolio
const { Types } = require('mongoose');
const { run, start } = require('../events/helpers');

const oid = (id) => new Types.ObjectId(id);

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/portfolio', 'routes/portfolioRoutes'], ['/api/share', 'routes/shareRoutes']]);
  const { Project } = load('models/Project');
  const Portfolio = load('models/Portfolio');
  const UserBadge = load('models/UserBadge');
  const EventCertificate = load('models/EventCertificate');

  await add('Admin', 'admin', { name: 'Ada', email: 'a@x.com', role: 'admin' });
  await add('User', 'riya', {
    name: 'Riya Sen', username: 'riya-sen', email: 'riya@private.test', phone: '9876543210', gender: 'Secret-gender', city: 'Secret-city', dateOfBirth: new Date('2004-03-09'), role: 'user',
    collegeName: 'AGEMC', department: 'CSE', degree: 'B.Tech', graduationYear: '2027', bio: 'I build things.', profileImage: { url: 'https://img.test/riya.jpg', fileId: 'secret-file' },
    github: 'https://github.com/riya', linkedin: 'javascript:alert(1)', skillDetails: [{ name: 'React', level: 'Advanced' }], codingProfiles: [{ platform: 'LeetCode', url: 'https://leetcode.com/riya' }],
    achievements: [{ title: 'Second', order: 1 }, { title: 'First', order: 0, link: 'https://x.test' }], badgeShowcase: ['pinned'],
  });
  await add('User', 'dev', { name: 'Dev', username: 'dev', email: 'dev@private.test', role: 'user' });
  await add('User', 'noname', { name: 'New', email: 'new@private.test', role: 'user' });

  const open = async (name = 'riya-sen') => call('GET', `/portfolio/${name}`);
  const save = (body, who = 'riya') => call('PUT', '/portfolio/me', body, who);
  const project = async (title, more = {}) => String((await Project.collection.insertOne({ title, slug: title.toLowerCase().replaceAll(' ', '-'), summary: 's', owner: oid(ids.riya), status: 'published', visibility: 'public', publishedAt: new Date(), ...more })).insertedId);
  const dev = oid(ids.dev);

  const own = [];
  for (let i = 1; i <= 6; i += 1) own.push(await project(`Own ${i}`, { publishedAt: new Date(2026, 1, i), demoUrl: i === 1 ? 'javascript:alert(1)' : 'https://demo.test' })); // eslint-disable-line no-await-in-loop
  const helped = await project('Helped', { owner: dev, contributors: [{ name: 'Riya', username: 'riya-sen', role: 'Designer' }] });
  const draft = await project('Draft', { status: 'draft' });
  const unlisted = await project('Unlisted', { visibility: 'unlisted' });
  const others = await project('Not hers', { owner: dev });

  // ---------- off ----------
  const off = await open();
  check('off until it is turned on, and looks like no page at all', off.status === 404 && JSON.stringify(off) === JSON.stringify(await open('nobody-here')));
  check('settings need a member account', (await call('GET', '/portfolio/me')).status === 401 && (await save({ on: true }, 'admin')).status === 403);
  let me = (await call('GET', '/portfolio/me', null, 'riya')).data;
  check('starts off, not for search engines, achievements off', !me.on && !me.indexable && me.sections.bio && !me.sections.achievements && me.automatic, me);
  check('her own projects first, six to begin with', me.projects.length === 6 && me.projects.every((id) => own.includes(id)) && me.choices.at(-1).title === 'Helped', me);
  check('no drafts, unlisted projects or other people’s', me.choices.length === 7);
  let r = await call('GET', '/portfolio/me/preview', null, 'riya');
  check('she can look at it while it is off', r.status === 200 && r.data.name === 'Riya Sen' && r.data.on === false && r.data.indexable === false);
  check('a member without a username is told why', (await save({ on: true }, 'noname')).status === 400);

  // ---------- on ----------
  const ALL = [...load('utils/badges').badgesById.keys()].filter((id) => id !== 'birthday');
  await load('models/User').collection.updateOne({ username: 'riya-sen' }, { $set: { badgeShowcase: [ALL[9]] } });
  await UserBadge.create([...ALL.slice(0, 10), 'birthday', 'gone'].map((badgeId) => ({ user: ids.riya, badgeId, earnedAt: badgeId === 'birthday' ? new Date() : new Date('2026-01-01') })));
  await EventCertificate.collection.insertMany([
    { event: new Types.ObjectId(), code: 'EV-AAAAA-22222', user: oid(ids.riya), name: 'Riya Sen', title: 'Git Day', date: new Date('2026-02-01'), award: 'Winner', withdrawnAt: null },
    { event: new Types.ObjectId(), code: 'EV-BBBBB-22222', user: oid(ids.riya), name: 'Riya Sen', title: 'Taken back', date: new Date('2026-02-01'), withdrawnAt: new Date() },
  ]);
  const both = await Promise.all([save({ on: true }), save({ on: true })]);
  check('a double tap turns it on once', both.every((x) => x.status === 200 && x.data.on) && await Portfolio.countDocuments() === 1, both);
  r = (await open('Riya-Sen')).data;
  const text = JSON.stringify(r);
  check('anyone can open it, in any letter case', r.name === 'Riya Sen' && r.department === 'CSE' && r.graduationYear === '2027' && r.photo === 'https://img.test/riya.jpg', r);
  check('never phone, email, date of birth, gender, city or file ids', !/9876543210|private\.test|2004|Secret|secret-file|dateOfBirth|birthday/i.test(text), text);
  check('only web links', !/javascript/.test(text) && r.links.map((l) => l.label).join() === 'GitHub,LeetCode');
  check('eight badges, the pinned one first, no birthday badge or dates', r.badges.length === 8 && r.badges[0].id === ALL[9] && !/earnedAt/.test(text), r.badges);
  check('certificates with their codes, without withdrawn ones', r.certificates.length === 1 && r.certificates[0].code === 'EV-AAAAA-22222');
  check('achievements stay off until chosen', r.achievements.length === 0);

  // ---------- choosing ----------
  await save({ sections: { photo: false, bio: false, skills: false, links: false, badges: false, certificates: false, achievements: true } });
  r = (await open()).data;
  check('sections that are off are not sent', !r.photo && !r.bio && ![r.skills, r.links, r.badges, r.certificates].some((list) => list.length) && r.achievements[0].title === 'First', r);
  await save({ projects: [helped, own[0]] });
  r = (await open()).data;
  check('chosen projects, in the chosen order, with her part in them', r.projects.map((p) => p.title).join() === 'Helped,Own 1' && r.projects[0].role === 'Designer' && !r.projects[0].own && r.projects[1].demoUrl === '', r.projects);
  await Project.updateOne({ _id: own[0] }, { $set: { status: 'archived' } });
  check('a project taken down drops out', (await open()).data.projects.length === 1);
  await Project.updateOne({ _id: own[0] }, { $set: { status: 'published' } });
  const refused = await Promise.all([[...own, helped], [draft], [unlisted], [others], [own[1], own[1]], 'x', [{ $ne: 1 }]].map((projects) => save({ projects })));
  check('no seventh, and nothing that isn’t on her list', refused.every((x) => x.status === 400), refused.map((x) => x.status));
  check('odd values are refused', (await Promise.all([{ on: 'yes' }, { sections: { phone: true } }, { sections: { bio: 1 } }, { indexable: null }].map((b) => save(b)))).every((x) => x.status === 400));
  me = (await save({ projects: [] })).data;
  check('none is a choice too, and she can go back to automatic', me.projects.length === 0 && !me.automatic && (await save({ projects: null })).data.projects.length === 6);

  // ---------- previews and search engines ----------
  const share = async () => (await call('GET', '/share?path=/p/riya-sen')).data;
  check('the link preview keeps to the chosen sections', (await share()).title === 'Riya Sen | CodeSphere' && !/riya\.jpg|I build/.test(JSON.stringify(await share())), await share());
  await save({ sections: { photo: true, bio: true } });
  check('and shows photo and bio when they are on', (await share()).image === 'https://img.test/riya.jpg' && (await share()).description === 'I build things.');
  const listed = async () => (await call('GET', '/portfolio')).data.portfolios;
  check('search engines are told only when she allows it', (await listed()).length === 0 && (await open()).data.indexable === false);
  await save({ indexable: true });
  check('then it is listed', (await listed())[0]?.username === 'riya-sen' && (await open()).data.indexable === true);
  await save({ on: false });
  check('turning it off closes the link, preview and listing at once', (await open()).status === 404 && !/Riya/.test(JSON.stringify(await share())) && (await listed()).length === 0);
  await load('utils/portfolio').forget(ids.riya);
  check('gone with the account', await Portfolio.countDocuments() === 0);
  await finish();
});
