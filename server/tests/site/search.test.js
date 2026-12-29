// The search in the top bar: what it finds, the order, and what it never shows.
const { run, start } = require('../events/helpers');

run(async () => {
  const t = await start([['/api/search', 'routes/searchRoutes']]);
  const { add, call, check, load } = t;
  const now = new Date();
  await add('User', 'asha', { name: 'Asha Gitanjali Das', username: 'asha', email: 'secret-git@x.com', phone: '9876543210', role: 'user', collegeName: 'AGEMC' });
  await add('User', 'admin', { name: 'Git Admin', username: 'gitadmin', email: 'g@x.com', role: 'admin' });
  const put = (model, rows) => model.collection.insertMany(rows);
  await put(load('models/Event'), [
    { title: 'Advanced Git', slug: 'advanced-git', category: 'Workshop', status: 'published', date: now },
    { title: 'Git and GitHub Workshop', slug: 'git', category: 'Workshop', status: 'published', date: new Date(now - 1e9) },
    { title: 'Git draft', slug: 'draft', category: 'Workshop', status: 'draft', date: now },
  ]);
  await put(load('models/Hackathon').Hackathon, [{ title: 'Digital Hack', slug: 'dig', status: 'published', submissionStart: now }, { title: 'Git hack draft', slug: 'd', status: 'draft', submissionStart: now }]);
  await put(load('models/StudyGuide'), [{ title: 'Git basics', slug: 'git-basics', topic: 'Tools', level: 'Beginner', status: 'published', tags: [] }, { title: 'Git later', slug: 'l', topic: 'x', level: 'x', status: 'draft' }]);
  await put(load('models/Project').Project, [
    { title: 'Git visualiser', slug: 'gv', summary: 'See branches', status: 'published', visibility: 'public', techStack: ['React', 'C++'] },
    { title: 'Git unlisted', slug: 'gu', status: 'published', visibility: 'unlisted' }, { title: 'Git waiting', slug: 'gw', status: 'pending_review', visibility: 'public' },
  ]);
  await put(load('models/Forum').ForumThread, [{ title: 'How do I undo a git commit?', status: 'visible', replyCount: 1 }, { title: 'Git removed', status: 'removed' }, { title: 'Git hidden', status: 'hidden' }, { title: 'Git deleted', status: 'deleted' }]);
  await put(load('models/News').NewsDigest, [{ title: 'Git turns 21', slug: 'n1', status: 'published', publishedAt: now }, { title: 'Git scheduled', slug: 'n2', status: 'published', publishedAt: new Date(+now + 1e9) }]);
  await put(load('models/DailyNews').DailyNews, Array.from({ length: 9 }, (_, i) => ({ title: `Story ${i} on git`, url: `https://example.com/${i}`, sourceName: 'Example', publishedAt: now })));

  const search = async (q) => (await call('GET', `/search?q=${encodeURIComponent(q)}`, null, 'asha')).data.groups;
  const titles = (groups) => groups.flatMap((g) => g.items.map((i) => i.title));
  check('needs sign-in', (await call('GET', '/search?q=git')).status === 401);
  const git = await search('git');
  const group = (id) => git.find((g) => g.id === id)?.items || [];
  check('finds every kind', ['events', 'guides', 'projects', 'forum', 'news', 'members'].every((id) => group(id).length), git);
  check('titles that start with it come first', group('events')[0].title === 'Git and GitHub Workshop' && group('news')[0].title === 'Git turns 21', group('events'));
  check('whole words before parts of words', group('events').at(-1).title === 'Digital Hack');
  check('no drafts, unlisted, waiting, removed or scheduled', !titles(git).some((x) => /draft|unlisted|waiting|removed|hidden|deleted|later|scheduled/.test(x)), titles(git));
  check('no admin accounts', !titles(git).includes('Git Admin'));
  check('at most four each', git.every((g) => g.items.length <= 4) && group('news').length === 4);
  check('never emails or phone numbers', !/x\.com|98765/.test(JSON.stringify(git)) && (await search('secret-git')).length === 0 && (await search('9876543210')).length === 0);
  check('every word counts, in any order', titles(await search('workshop github')).join() === 'Git and GitHub Workshop');
  check('symbols are only text', titles(await search('c++')).includes('Git visualiser') && (await search('.*')).length === 0 && (await search('(')).length === 0);
  check('too short or empty', (await search('g')).length === 0 && (await search('   ')).length === 0 && (await call('GET', '/search', null, 'asha')).status === 200 && (await call('GET', '/search?q[$ne]=1', null, 'asha')).data.groups.length === 0);
  await t.finish();
});
