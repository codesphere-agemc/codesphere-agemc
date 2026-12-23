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
  const { GuidedProject } = require(path.join(SERVER, 'models/Project'));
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
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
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

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
