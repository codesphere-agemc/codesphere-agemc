// "Solve a problem around you" guided projects: complete content that survives
// validation, public detail pages, and admin edits that keep the in-depth guide.
const path = require('path');
const assert = require('assert');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.IMAGEKIT_PRIVATE_KEY ||= 'test-key'; // the image client refuses to load without one
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const { GuidedProject, GuidedProgress } = require(path.join(SERVER, 'models/Project'));
  const { readGuided } = require(path.join(SERVER, 'utils/guidedValidate'));
  const community = require(path.join(SERVER, 'data/guidedProjectsCommunity'));
  const others = [...require(path.join(SERVER, 'data/guidedProjects')), ...require(path.join(SERVER, 'data/guidedProjectsAiEra.json'))];

  check('10 community projects', community.length === 10);
  check('slugs are unique across all guided projects', new Set([...community, ...others].map((p) => p.slug)).size === community.length + others.length);
  for (const p of community) {
    const { data, error } = readGuided(p);
    let why = error || '';
    try {
      // Validation trims to its limits: anything different means text was cut off.
      Object.keys(p).forEach((k) => {
        const expected = k === 'milestones' ? p[k].map((m) => ({ ...m })) : p[k];
        assert.deepStrictEqual(data[k], expected, k);
      });
    } catch (e) { why = why || e.message.slice(0, 300); }
    check(`${p.slug}: nothing is cut off`, !why, why);
    const g = p.guide;
    check(`${p.slug}: guide is complete`, g.thinking.length >= 4 && g.approaches.length >= 3 && g.ai.length >= 5 && g.team.length >= 3
      && g.ai.every((s) => s.stage && s.how && s.prompt && s.check) && Boolean(g.aiFeature && g.users && g.mvp));
    await GuidedProject.create(data);
  }
  await GuidedProject.create({ slug: 'plain-one', title: 'Plain one', summary: 'x', order: 1, milestones: [{ title: 'M', tasks: ['t'] }] });
  await GuidedProject.create({ slug: 'hidden-one', title: 'Hidden one', summary: 'secret', status: 'draft', milestones: [{ title: 'M', tasks: ['t'] }] });

  const u = await User.collection.insertOne({ name: 'Rev', email: 'rev@x.com', role: 'user', staffRoles: ['project-reviewer'] });
  const token = jwt.sign({ id: String(u.insertedId) }, 'test-secret');
  const app = express();
  app.use(express.json());
  app.use('/api/projects', require(path.join(SERVER, 'routes/projectTeamRoutes')));
  app.use('/api/projects', require(path.join(SERVER, 'routes/projectRoutes')));
  app.use('/api/share', require(path.join(SERVER, 'routes/shareRoutes')));
  const server = app.listen(0);
  const call = async (method, url, body, auth) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth === true ? token : auth}` } : {}) }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  let r = await call('GET', '/projects/guided');
  check('community projects come first in the list', r.data.items.length === 11 && r.data.items[0].slug === 'elephant-alert-network' && r.data.items[9].series === 'community' && r.data.items[10].slug === 'plain-one');
  r = await call('GET', '/projects/guided/leaf-doctor');
  check('guests can read the full guide', r.status === 200 && r.data.guided.guide.ai.length === 5 && r.data.guided.suggestedYear === '2nd year');
  r = await call('GET', '/projects/guided/plain-one');
  check('projects without a guide still work', r.status === 200 && r.data.guided.guide === null);
  r = await call('GET', `/share?path=${encodeURIComponent('/projects/guided/leaf-doctor')}`);
  check('shared link preview shows the project', /Leaf Doctor/.test(r.data.title) && /farmer/.test(r.data.description), r.data.title);
  r = await call('GET', `/share?path=${encodeURIComponent('/projects/guided/hidden-one')}`);
  check('drafts do not leak into previews', !/Hidden/.test(r.data.title));

  r = await call('GET', '/projects/admin/guided', null, true);
  const item = r.data.items.find((g) => g.slug === 'leaf-doctor');
  r = await call('PUT', `/projects/admin/guided/${item.id}`, { ...item, title: 'Leaf Doctor 2' }, true);
  let saved = await GuidedProject.findOne({ slug: 'leaf-doctor' }).lean();
  check('admin edit keeps the guide', r.status === 200 && saved.title === 'Leaf Doctor 2' && saved.guide.thinking.length === 5 && saved.series === 'community');
  const { guide, series, suggestedYear, ...without } = item;
  r = await call('PUT', `/projects/admin/guided/${item.id}`, without, true);
  saved = await GuidedProject.findOne({ slug: 'leaf-doctor' }).lean();
  check('an edit that does not send the guide keeps it too', r.status === 200 && saved.guide.ai.length === 5 && saved.series === 'community');

  // ---------- who is building ----------
  const plain = await GuidedProject.findOne({ slug: 'plain-one' });
  plain.milestones = [{ title: 'One', tasks: ['a', 'b'] }, { title: 'Two', tasks: ['c', 'd'] }];
  await plain.save();
  const leaf = await GuidedProject.findOne({ slug: 'leaf-doctor' });
  const draft = await GuidedProject.findOne({ slug: 'hidden-one' });
  const daysAgo = (n) => new Date(Date.now() - n * 86400000);
  const student = async (name) => {
    const added = await User.collection.insertOne({ name, email: `${name.toLowerCase()}@private.test`, phone: '9999999999', username: name.toLowerCase(), role: 'user', department: 'CSE', yearOfStudy: '2nd Year' });
    return { id: added.insertedId, token: jwt.sign({ id: String(added.insertedId) }, 'test-secret') };
  };
  const row = (who, g, days, extra = {}) => GuidedProgress.collection.insertOne({ user: who.id, guided: g._id, done: [], repoUrl: 'https://github.com/secret/wip', demoUrl: '', createdAt: daysAgo(days), updatedAt: daysAgo(days), ...extra });
  const [asha, bela, chand, dev, esha] = await Promise.all(['Asha', 'Bela', 'Chand', 'Dev', 'Esha'].map(student));
  await row(asha, plain, 1, { done: ['0:0', '0:1', '1:0'] });
  await row(asha, leaf, 2);
  await row(bela, plain, 29);
  await row(chand, plain, 31); // stopped
  await row(dev, plain, 40, { done: ['0:0', '0:1', '1:0', '1:1'], completedAt: daysAgo(40) });
  await row(esha, draft, 1); // unpublished project

  const plainCard = async (auth) => {
    const res = await call('GET', '/projects/guided', null, auth);
    return { ...res.data, card: res.data.items.find((i) => i.slug === 'plain-one') };
  };
  let hub = await plainCard();
  check('counts: working, finished and started', hub.card.activity.working === 2 && hub.card.activity.finished === 1 && hub.card.activity.started === 4, JSON.stringify(hub.card.activity));
  check('summary counts each student once and skips drafts', hub.summary.people === 2 && hub.summary.projects === 2, JSON.stringify(hub.summary));
  check('guests get counts but no names', hub.card.activity.faces.length === 0 && !JSON.stringify(hub).includes('Asha'));
  hub = await plainCard(asha.token);
  check('members see faces, most recent first', hub.card.activity.faces.map((f) => f.name).join() === 'Asha,Bela');
  r = await call('GET', '/projects/guided/plain-one');
  check('guest project page has the count but no names', r.data.guided.activity.working === 2 && !JSON.stringify(r.data).includes('Asha'));

  r = await call('GET', '/projects/guided/plain-one/builders');
  check('guests cannot list builders', r.status === 401);
  r = await call('GET', '/projects/guided/plain-one/builders', null, asha.token);
  check('builders show progress and milestone', r.data.items.length === 2 && r.data.items[0].isMe && r.data.items[0].percent === 75 && r.data.items[0].milestone === 2 && r.data.items[1].milestone === 1);
  check('builders never expose contact details or repo links', !/private\.test|9999999999|secret\/wip/.test(JSON.stringify(r.data)));
  r = await call('GET', '/projects/guided/plain-one/builders?status=finished', null, asha.token);
  check('finished builders are listed separately', r.data.items.length === 1 && r.data.items[0].name === 'Dev');
  r = await call('GET', '/projects/guided/hidden-one/builders', null, asha.token);
  check('draft projects have no builders list', r.status === 404);

  r = await call('PUT', '/projects/guided/plain-one/visibility', { hidden: 'yes' }, bela.token);
  check('visibility needs true or false', r.status === 400);
  r = await call('PUT', '/projects/guided/plain-one/visibility', { hidden: true }, esha.token);
  check('visibility needs a started project', r.status === 400);
  const before = (await GuidedProgress.findOne({ user: bela.id }).lean()).updatedAt;
  r = await call('PUT', '/projects/guided/plain-one/visibility', { hidden: true }, bela.token);
  const after = (await GuidedProgress.findOne({ user: bela.id }).lean()).updatedAt;
  check('hiding does not count as activity', r.status === 200 && Number(before) === Number(after));
  hub = await plainCard(asha.token);
  r = await call('GET', '/projects/guided/plain-one/builders', null, asha.token);
  check('hidden students stay counted but unnamed', hub.card.activity.working === 2 && !JSON.stringify([hub, r.data]).includes('Bela'));

  await call('POST', '/projects/guided/plain-one/start', null, esha.token);
  hub = await plainCard(esha.token);
  check('starting adds you straight away', hub.card.activity.working === 3 && hub.card.activity.faces[0].name === 'Esha');
  await call('PUT', '/projects/guided/plain-one/progress', { task: '1:1', done: true }, asha.token);
  hub = await plainCard();
  check('finishing moves you from working to finished', hub.card.activity.working === 2 && hub.card.activity.finished === 2);
  r = await call('GET', '/projects/mine', null, asha.token);
  check('my projects include the counts', r.data.guided.length === 2 && r.data.guided.every((g) => g.activity.started > 0));

  const crowd = await Promise.all(Array.from({ length: 13 }, (_, i) => student(`Crowd${i}`)));
  await Promise.all(crowd.map((c) => row(c, leaf, 3)));
  const p1 = await call('GET', '/projects/guided/leaf-doctor/builders', null, asha.token);
  const p2 = await call('GET', '/projects/guided/leaf-doctor/builders?page=2', null, asha.token);
  check('builders are paged without repeats', p1.data.items.length === 12 && p1.data.hasMore && p2.data.items.length === 2 && !p2.data.hasMore
    && new Set([...p1.data.items, ...p2.data.items].map((b) => b.id)).size === 14);

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
