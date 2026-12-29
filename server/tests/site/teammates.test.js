// Find a teammate: who can post, ask and accept, when posts close, privacy.
// Usage (from server/): npm run test:teammates
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, goTo, ids, load } = await start([['/api/teammates', 'routes/teammateRoutes']]);
  const Post = load('models/TeammatePost');
  const Notification = load('models/Notification');
  const { Hackathon, HackathonTeam } = load('models/Hackathon');
  const { Project } = load('models/Project');
  await add('Admin', 'admin', { name: 'Ada', email: 'a@x.com', role: 'admin' });
  for (const k of ['lead', 'riya', 'dev', 'git', 'bimal', 'own', 'mod']) await add('User', k, { name: `${k} sen`, username: k, email: `${k}@private.test`, phone: '9876543210', role: 'user', staffRoles: k === 'mod' ? ['admin'] : [] }); // eslint-disable-line no-await-in-loop
  goTo('2027-02-10T10:00:00Z');
  const at = (d) => new Date(`2027-02-${d}T00:00:00Z`);
  const hack = await Hackathon.create({ slug: 'hack', title: 'Hack', status: 'published', regStart: at('01'), regEnd: at('15'), submissionStart: at('16'), submissionEnd: at('20'), teamMax: 3 });
  const makeTeam = (who, name) => HackathonTeam.create({ hackathon: hack._id, name, leader: ids[who], members: [ids[who]], inviteCode: name });
  const leave = (who) => HackathonTeam.updateOne({ members: ids[who] }, { $pull: { members: ids[who] } });
  const say = (text, who, extra = { hackathon: 'hack' }) => call('POST', '/teammates', { text, ...extra }, who);
  const see = async (who, q = '?hackathon=hack') => (await call('GET', `/teammates${q}`, null, who)).data;
  const told = (who) => Notification.findOne({ user: ids[who] }).sort({ _id: -1 }).lean();
  await makeTeam('lead', 'Alpha');

  // ---------- posting ----------
  check('needs a member account', (await call('GET', '/teammates')).status === 401 && (await say('We need a designer', 'admin')).status === 403);
  check('no phone numbers or emails', (await Promise.all(['Call me on 98765 43210 please', 'Mail riya@example.com please', 'Phone +91-98765-43210 ok'].map((t) => say(t, 'riya')))).every((r) => r.status === 400 && r.data.message.startsWith('Leave out')));
  check('ordinary numbers are fine', (await say('3rd year, 2 hackathons, 8.5 CGPA, React since 2023', 'riya')).status === 201);
  check('too short, too long, wrong place', (await say('hi', 'dev')).status === 400 && (await say('x'.repeat(401), 'dev')).status === 400 && (await say('Looking for a team', 'dev', { hackathon: 'nope' })).status === 404 && (await say('Looking for a team', 'dev', { hackathon: { $ne: '' } })).status === 404);
  const { id: teamPost } = (await say('We need a designer who knows Figma', 'lead')).data;
  let r = await see('dev');
  check('both kinds, from where each person stands', r.posts.map((p) => p.kind).sort().join() === 'looking,team' && r.posts.find((p) => p.kind === 'team').team.name === 'Alpha' && r.can === 'looking', r);
  check('no email, phone or invite code sent', !/private\.test|9876543210|inviteCode/.test(JSON.stringify(r)));
  await say('We need a backend developer now', 'lead');
  check('one post each, edited in place', await Post.countDocuments({ author: ids.lead }) === 1);

  // ---------- asking ----------
  const ask = (id, who, body = {}) => call('POST', `/teammates/${id}/ask`, body, who);
  const answer = (id, who, user, accept) => call('POST', `/teammates/${id}/answer`, { user: ids[user], accept }, who);
  check('contact details in a message are refused', (await ask(teamPost, 'dev', { message: 'dev@example.com' })).status === 400);
  await Promise.all([1, 2].map(() => ask(teamPost, 'dev', { message: 'I know Express' })));
  check('a double tap asks once', (await Post.findById(teamPost).lean()).requests.length === 1);
  check('the leader is told', (await told('lead')).title === 'dev sen asked to join Alpha');
  check('not your own post, not leaders of other teams', (await ask(teamPost, 'lead')).status === 409);
  r = await see('lead');
  check('only the poster sees who asked', r.posts.find((p) => p.mine).requests[0].message === 'I know Express' && !(await see('riya')).posts.find((p) => p.kind === 'team').requests && !JSON.stringify(await see('admin')).includes('I know Express'));
  check('nobody else can accept', (await answer(teamPost, 'riya', 'dev', true)).status === 404 && (await answer(teamPost, 'dev', 'dev', true)).status === 404);
  await ask(teamPost, 'git');
  check('a request can be taken back', (await call('DELETE', `/teammates/${teamPost}/ask`, null, 'git')).data.asked === null && (await Post.findById(teamPost).lean()).requests.length === 1);
  check('accepting someone who didn’t ask', (await answer(teamPost, 'lead', 'git', true)).status === 404);
  const both = await Promise.all([1, 2].map(() => answer(teamPost, 'lead', 'dev', true)));
  check('accepted: in the team, once', both.some((x) => x.status === 200) && (await HackathonTeam.findOne({ name: 'Alpha' }).lean()).members.map(String).join() === [ids.lead, ids.dev].join());
  check('and told', (await told('dev')).title === 'You’re in Alpha');
  check('someone in a team can’t ask or post', (await say('Looking for a team', 'dev')).status === 409 && (await ask(teamPost, 'dev')).status === 409);

  // ---------- inviting ----------
  const riyaPost = (await see('lead')).posts.find((p) => p.kind === 'looking').id;
  check('only a leader can invite', (await ask(riyaPost, 'dev')).status === 409 && (await ask(riyaPost, 'git')).status === 409);
  await ask(riyaPost, 'lead', { message: 'Join us' });
  check('she’s told', (await told('riya')).title === 'lead sen invited you to join Alpha');
  await ask(teamPost, 'bimal');
  await answer(riyaPost, 'riya', 'lead', true);
  check('accepting an invitation joins the team', (await HackathonTeam.findOne({ name: 'Alpha' }).lean()).members.length === 3);
  check('a full team’s post closes, and so does hers', (await see('git')).posts.length === 0 && (await answer(teamPost, 'lead', 'bimal', true)).status === 409);
  check('it never goes over the limit', (await HackathonTeam.findOne({ name: 'Alpha' }).lean()).members.length === 3);
  await leave('dev');
  check('and opens again when someone leaves', (await see('git')).posts.length === 1);
  await answer(teamPost, 'lead', 'bimal', false);
  check('a no is polite, and final', (await told('bimal')).title.includes('wasn’t accepted') && (await ask(teamPost, 'bimal')).status === 409);

  // ---------- two teams say yes at once ----------
  await makeTeam('git', 'Beta');
  const { id: beta } = (await say('Beta needs one more person', 'git')).data;
  await leave('riya');
  await ask(beta, 'dev'); await Post.updateOne({ _id: teamPost }, { $set: { requests: [{ user: ids.dev }] } });
  await Promise.all([answer(teamPost, 'lead', 'dev', true), answer(beta, 'git', 'dev', true)]);
  check('nobody ends up in two teams', await HackathonTeam.countDocuments({ hackathon: hack._id, members: ids.dev }) === 1);

  // ---------- closing ----------
  goTo('2027-02-15T00:01:00Z');
  r = await see('riya');
  check('everything closes with registration', !r.open && !r.can && !r.posts.length && (await say('Looking for a team still', 'riya')).status === 409);

  // ---------- Project Hub ----------
  const project = await Project.create({ title: 'Bus Tracker', slug: 'bus', summary: 'x', owner: ids.own, status: 'draft', sourceType: 'manual' });
  const pid = String(project._id);
  check('only your own project', (await say('We need a React developer', 'riya', { project: pid })).status === 400 && (await say('We need a React developer', 'riya', { project: { $ne: '' } })).status === 400);
  const { id: need } = (await say('We need a React developer', 'own', { project: pid })).data;
  const { id: look } = (await say('I want to work on a real project', 'riya', {})).data;
  r = await see('dev', '');
  check('project posts are separate, drafts have no link', r.posts.length === 2 && r.posts.find((p) => p.project).project.slug === null && r.can === 'both');
  await ask(need, 'dev'); await answer(need, 'own', 'dev', true);
  let saved = await Project.findById(pid).lean();
  check('joined, and both credited', saved.members.length === 1 && saved.members[0].status === 'active' && saved.contributors.map((c) => c.name).join() === 'own sen,dev sen', saved);
  check('you need a project to invite', (await ask(look, 'git', {})).status === 409 && (await ask(look, 'own', {})).status === 400 && (await ask(look, 'own', { project: 'x' })).status === 400);
  await ask(look, 'own', { project: pid });
  check('she sees which project', (await see('riya', '')).posts.find((p) => p.mine).requests[0].project === 'Bus Tracker');
  await answer(look, 'riya', 'own', true);
  saved = await Project.findById(pid).lean();
  check('she joined, and her post closed', saved.members.length === 2 && !(await see('dev', '')).posts.some((p) => p.id === look));
  await Project.updateOne({ _id: pid }, { $set: { members: Array.from({ length: 7 }, () => ({ user: new (require('mongoose').Types.ObjectId)(), status: 'active' })) } });
  await ask(need, 'git'); await ask(need, 'bimal');
  await Promise.all([answer(need, 'own', 'git', true), answer(need, 'own', 'bimal', true)]);
  check('eight at most, even at the same moment', (await Project.findById(pid).lean()).members.length === 8);
  check('a full project’s post closes', !(await see('dev', '')).posts.length);
  await say('Looking for a project to join', 'git', {});
  goTo('2027-03-20T00:00:00Z');
  check('project posts close after 30 days', !(await see('dev', '')).posts.length);

  // ---------- removing ----------
  const { id: again } = (await say('Looking for a project again', 'git', {})).data;
  check('others can’t remove it, admins can', (await call('DELETE', `/teammates/${again}`, null, 'dev')).status === 404 && (await call('DELETE', `/teammates/${again}`, null, 'mod')).data.removed);
  await load('utils/teammates').forget(ids.git);
  check('a deleted account leaves nothing behind', !(await Post.countDocuments({ $or: [{ author: ids.git }, { 'requests.user': ids.git }] })));
  await finish();
});
