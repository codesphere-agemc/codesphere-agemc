// Find a teammate, on a hackathon or in Project Hub. Two kinds of post:
//   team     "our team needs someone": members ask, the team leader accepts.
//   looking  "looking for a team": team leaders invite, the member accepts.
// Either way the person joins the team at once. No email address or phone
// number is ever sent, or allowed in what people write.
const mongoose = require('mongoose');
const TeammatePost = require('../models/TeammatePost');
const User = require('../models/User');
const { Hackathon, HackathonTeam } = require('../models/Hackathon');
const { Project } = require('../models/Project');
const { hasStaffRole } = require('../middleware/authMiddleware');
const { notify } = require('./notify');

const MAX_TEXT = 400;
const MAX_REQUESTS = 30;
const PROJECT_TEAM = 8; // as in routes/projectTeamRoutes.js
const PROJECT_DAYS = 30; // Project Hub posts close by themselves after this
const DAY = 24 * 60 * 60 * 1000;

const missing = { status: 404, message: 'This post is no longer there.' };
const refuse = (message, status = 409) => ({ status, message });
const same = (a, b) => Boolean(a && b) && String(a._id || a) === String(b._id || b);
const isId = (id) => typeof id === 'string' && mongoose.isValidObjectId(id);
const text = (value) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const hasContact = (value) => /[^\s@]+@[^\s@]+\.[^\s@]+/.test(value) || /(?:\d[\s().-]*){10,}/.test(value);
const NO_CONTACT = 'Leave out phone numbers and email addresses. People reply here instead.';
const person = (u) => ({ id: String(u._id), name: u.name, username: u.username || '', avatarUrl: u.profileImage?.url || '', year: u.yearOfStudy || '' });
const PERSON = 'name username profileImage yearOfStudy';

const hackathonOpen = (h, now) => Boolean(h) && h.status === 'published' && !h.resultsPublished && h.teamMax > 1 && now >= h.regStart && now <= h.regEnd;
const teamOf = (hackathon, user) => HackathonTeam.findOne({ hackathon: hackathon._id || hackathon, members: user._id || user }).lean();
const projectHasRoom = (p) => !['rejected', 'archived'].includes(p.status) && (p.members || []).length < PROJECT_TEAM;
const onProject = (p, user) => same(p.owner, user) || (p.members || []).some((m) => m.status === 'active' && same(m.user, user));
const hackathonLink = (h) => `/hackathons/${h.slug}`;
const HUB_LINK = '/projects?tab=teammates';

// ---------- is a post still open? ----------

/** The posts of one place that are still open, each with its team attached. */
async function openPosts(posts, hackathon, now) {
  const alive = posts.filter((p) => p.author?.name);
  if (hackathon) {
    if (!hackathonOpen(hackathon, now) || !alive.length) return [];
    const teams = await HackathonTeam.find({ hackathon: hackathon._id, members: { $in: alive.map((p) => p.author._id) } }).select('name leader members').lean();
    return alive.map((p) => {
      const team = teams.find((t) => t.members.some((m) => same(m, p.author)));
      if (p.kind === 'looking') return team ? null : p;
      return team && same(team, p.team) && same(team.leader, p.author) && team.members.length < hackathon.teamMax ? { ...p, theTeam: team } : null;
    }).filter(Boolean);
  }
  const fresh = alive.filter((p) => now - p.postedAt < PROJECT_DAYS * DAY);
  const projects = await Project.find({ _id: { $in: fresh.map((p) => p.project).filter(Boolean) } }).select('title slug owner members status visibility').lean();
  return fresh.map((p) => {
    if (p.kind === 'looking') return p.requests.some((r) => r.status === 'accepted') ? null : p;
    const project = projects.find((x) => same(x, p.project));
    return project && same(project.owner, p.author) && projectHasRoom(project) ? { ...p, theProject: project } : null;
  }).filter(Boolean);
}

/** One open post with its place, or nothing. */
async function load(id, now) {
  const post = await TeammatePost.findById(id).populate('author', PERSON).lean();
  if (!post) return {};
  const hackathon = post.hackathon ? await Hackathon.findById(post.hackathon).lean() : null;
  if (post.hackathon && !hackathon) return {};
  const [open] = await openPosts([post], hackathon, now);
  return open ? { post: open, hackathon } : { closed: true };
}

// ---------- reading ----------

/** Where a member stands: what they can post, and which teams they can invite to. */
async function standing(user, hackathon, now) {
  if (user.role !== 'user') return { can: null };
  if (hackathon) {
    const team = await teamOf(hackathon, user);
    if (!hackathonOpen(hackathon, now)) return { can: null, team };
    if (!team) return { can: 'looking' };
    const leads = same(team.leader, user) && team.members.length < hackathon.teamMax;
    return { can: leads ? 'team' : null, team, leads };
  }
  const projects = (await Project.find({ owner: user._id }).select('title members status').sort({ updatedAt: -1 }).limit(50).lean()).filter(projectHasRoom);
  return { can: 'both', projects: projects.map((p) => ({ id: String(p._id), title: p.title })) };
}

function canAsk(post, user, me) {
  if (user.role !== 'user' || same(post.author, user)) return false;
  if (post.hackathon) return post.kind === 'team' ? me.can === 'looking' : Boolean(me.leads);
  return post.kind === 'team' ? !onProject(post.theProject, user) : me.projects.length > 0;
}

function show(post, user, me, hackathon, byId) {
  const mine = same(post.author, user);
  const { theTeam, theProject } = post;
  return {
    id: String(post._id),
    kind: post.kind,
    text: post.text,
    postedAt: post.postedAt,
    author: person(post.author),
    team: theTeam ? { name: theTeam.name, members: theTeam.members.length, max: hackathon.teamMax } : null,
    project: theProject ? { id: String(theProject._id), title: theProject.title, slug: theProject.status === 'published' ? theProject.slug : null } : null,
    mine,
    canAsk: canAsk(post, user, me),
    asked: post.requests.find((r) => same(r.user, user))?.status || null,
    canRemove: mine || hasStaffRole(user, 'admin'),
    // Only the person who posted sees who replied.
    ...(mine ? {
      requests: post.requests.filter((r) => r.status === 'waiting' && byId.users.get(String(r.user))).map((r) => ({
        user: person(byId.users.get(String(r.user))),
        message: r.message,
        project: r.project ? byId.projects.get(String(r.project))?.title || null : null,
      })),
    } : {}),
  };
}

async function list({ hackathon: slug }, user, now = new Date(Date.now())) {
  const hackathon = typeof slug === 'string' && slug ? await Hackathon.findOne({ slug: slug.toLowerCase(), status: 'published' }).lean() : null;
  if (slug && !hackathon) return refuse('Hackathon not found.', 404);
  const rows = await TeammatePost.find(hackathon ? { hackathon: hackathon._id } : { hackathon: null, postedAt: { $gt: new Date(now - PROJECT_DAYS * DAY) } })
    .sort({ postedAt: -1 }).limit(100).populate('author', PERSON).lean();
  const [posts, me] = await Promise.all([openPosts(rows, hackathon, now), standing(user, hackathon, now)]);
  const asked = posts.filter((p) => same(p.author, user)).flatMap((p) => p.requests);
  const [users, projects] = await Promise.all([
    asked.length ? User.find({ _id: { $in: asked.map((r) => r.user) } }).select(PERSON).lean() : [],
    asked.length ? Project.find({ _id: { $in: asked.map((r) => r.project).filter(Boolean) } }).select('title').lean() : [],
  ]);
  const byId = { users: new Map(users.map((u) => [String(u._id), u])), projects: new Map(projects.map((p) => [String(p._id), p])) };
  return {
    open: hackathon ? hackathonOpen(hackathon, now) : true,
    can: me.can,
    projects: me.projects || [],
    posts: posts.map((p) => show(p, user, me, hackathon, byId)),
  };
}

// ---------- posting ----------

async function post(body, user, now = new Date(Date.now())) {
  const about = text(body.text);
  if (about.length < 10) return refuse('Say a little more, such as what you can do or who you need.', 400);
  if (about.length > MAX_TEXT) return refuse(`Keep it under ${MAX_TEXT} characters.`, 400);
  if (hasContact(about)) return refuse(NO_CONTACT, 400);

  let place;
  if (body.hackathon) {
    const hackathon = typeof body.hackathon === 'string' ? await Hackathon.findOne({ slug: body.hackathon.toLowerCase(), status: 'published' }).lean() : null;
    if (!hackathon) return refuse('Hackathon not found.', 404);
    if (!hackathonOpen(hackathon, now)) return refuse('Registration is closed.');
    const me = await standing(user, hackathon, now);
    if (!me.can) return refuse(same(me.team?.leader, user) ? 'Your team is full.' : 'Only the team leader can post for the team.');
    place = { key: `h:${hackathon._id}:${user._id}`, kind: me.can, hackathon: hackathon._id, team: me.team?._id || null };
  } else if (body.project) {
    const project = isId(body.project) ? await Project.findOne({ _id: body.project, owner: user._id }).lean() : null;
    if (!project) return refuse('Choose one of your own projects.', 400);
    if (!projectHasRoom(project)) return refuse('That project’s team is full.');
    place = { key: `p:${project._id}`, kind: 'team', project: project._id };
  } else {
    place = { key: `p:looking:${user._id}`, kind: 'looking' };
  }
  const { key, ...set } = place;
  const before = await TeammatePost.findOne({ key }).lean();
  // Posting again refreshes it. Replies stay unless the post means something else now.
  const fresh = !before || before.kind !== set.kind || String(before.team || '') !== String(set.team || '') || before.requests.some((r) => r.status === 'accepted' && set.kind === 'looking');
  const saved = await TeammatePost.findOneAndUpdate(
    { key },
    { $set: { ...set, author: user._id, text: about, postedAt: now, ...(fresh ? { requests: [] } : {}) } },
    { upsert: true, returnDocument: 'after' },
  );
  return { status: before ? 200 : 201, id: String(saved._id) };
}

async function remove(id, user) {
  const { deletedCount } = await TeammatePost.deleteOne({ _id: id, ...(hasStaffRole(user, 'admin') ? {} : { author: user._id }) });
  return deletedCount ? { removed: true } : missing;
}

// ---------- asking and answering ----------

async function ask(id, body, user, now = new Date(Date.now())) {
  const { post: p, hackathon, closed } = await load(id, now);
  if (!p) return closed ? refuse('This post has closed.') : missing;
  const message = text(body.message).slice(0, MAX_TEXT);
  if (hasContact(message)) return refuse(NO_CONTACT, 400);
  const me = await standing(user, hackathon, now);
  if (!canAsk(p, user, me)) {
    if (same(p.author, user)) return refuse('This is your own post.');
    if (p.kind === 'looking') return refuse(hackathon ? 'Only a team leader with room in the team can invite.' : 'You need a project with room in its team to invite someone.');
    return refuse(hackathon ? 'You’re already in a team for this hackathon.' : 'You’re already on this project.');
  }
  let project = null;
  if (p.kind === 'looking' && !hackathon) {
    project = me.projects.find((x) => x.id === body.project);
    if (!project) return refuse('Choose which project to invite them to.', 400);
  }
  const saved = await TeammatePost.updateOne(
    { _id: p._id, 'requests.user': { $ne: user._id }, [`requests.${MAX_REQUESTS - 1}`]: { $exists: false } },
    { $push: { requests: { user: user._id, project: project?.id, message, at: now } } },
  );
  if (!saved.modifiedCount) return refuse(p.requests.some((r) => same(r.user, user)) ? 'You’ve already replied to this post.' : 'This post has too many replies. Try another.');
  const where = p.theTeam?.name || p.theProject?.title || (hackathon ? me.team.name : project.title);
  await notify(p.author._id, {
    type: hackathon ? 'hackathon' : 'project',
    title: p.kind === 'team' ? `${user.name} asked to join ${where}` : `${user.name} invited you to join ${where}`,
    body: message,
    link: hackathon ? hackathonLink(hackathon) : HUB_LINK,
  });
  return { asked: 'waiting' };
}

async function takeBack(id, user) {
  const r = await TeammatePost.updateOne({ _id: id, requests: { $elemMatch: { user: user._id, status: 'waiting' } } }, { $pull: { requests: { user: user._id } } });
  return r.modifiedCount ? { asked: null } : missing;
}

async function joinHackathonTeam(hackathon, teamId, userId) {
  if (await teamOf(hackathon, userId)) return 'They’re already in a team for this hackathon.';
  // Atomic: only while the team still has room.
  const team = await HackathonTeam.findOneAndUpdate(
    { _id: teamId, hackathon: hackathon._id, [`members.${hackathon.teamMax - 1}`]: { $exists: false } },
    { $addToSet: { members: userId } },
  );
  if (!team) return 'That team is full.';
  // Two teams said yes in the same moment: keep the first.
  const teams = await HackathonTeam.find({ hackathon: hackathon._id, members: userId }).sort({ _id: 1 }).select('_id').lean();
  if (teams.length > 1 && !same(teams[0], teamId)) {
    await HackathonTeam.updateOne({ _id: teamId }, { $pull: { members: userId } });
    return 'They’re already in a team for this hackathon.';
  }
  return '';
}

async function joinProject(projectId, member, now) {
  const project = await Project.findById(projectId).populate('owner', 'name');
  if (!project || !project.owner) return 'That project is no longer there.';
  if (onProject(project, member)) return 'They’re already on this project.';
  const invited = project.members.find((m) => same(m.user, member));
  if (!invited && !projectHasRoom(project)) return 'That project’s team is full.';
  if (invited) Object.assign(invited, { status: 'active', joinedAt: now });
  else project.members.push({ user: member._id, role: 'Member', status: 'active', joinedAt: now });
  project.teamType = 'team';
  // Everyone on the team is credited, as when an invitation is accepted.
  const credit = (u, role, add) => {
    const known = project.contributors.find((c) => same(c.user, u) || c.name.toLowerCase() === u.name.toLowerCase());
    if (known) known.user = u._id;
    else project.contributors[add]({ name: u.name, role, user: u._id });
  };
  project.increment(); // two answers at once can't overfill the team
  credit(member, 'Member', 'push');
  credit(project.owner, 'Owner', 'unshift');
  try {
    await project.save();
  } catch (error) {
    if (error.name !== 'VersionError') throw error;
    return 'The team changed just now. Try again.';
  }
  return '';
}

/** The person who posted says yes or no to a reply. */
async function answer(id, body, user, now = new Date(Date.now())) {
  const { post: p, hackathon, closed } = await load(id, now);
  if (!p) return closed ? refuse('This post has closed.') : missing;
  if (!same(p.author, user)) return missing;
  const request = p.requests.find((r) => String(r.user) === body.user && r.status === 'waiting');
  const other = request && await User.findById(request.user).select('name').lean();
  if (!other) return refuse('That reply is no longer there.', 404);
  const accept = body.accept === true;
  const link = hackathon ? hackathonLink(hackathon) : HUB_LINK;

  if (accept) {
    let teamId = p.theTeam?._id;
    if (hackathon && p.kind === 'looking') {
      const team = await teamOf(hackathon, other);
      if (!team || !same(team.leader, other)) return refuse(`${other.name} no longer leads a team here.`);
      teamId = team._id;
    }
    if (!hackathon && p.kind === 'looking' && !await Project.exists({ _id: request.project, owner: other._id })) return refuse('That project is no longer there.');
    const joining = p.kind === 'team' ? other : user;
    const problem = hackathon ? await joinHackathonTeam(hackathon, teamId, joining._id) : await joinProject(p.kind === 'team' ? p.theProject._id : request.project, joining, now);
    if (problem) return refuse(problem);
  }
  await TeammatePost.updateOne({ _id: p._id }, { $set: { 'requests.$[r].status': accept ? 'accepted' : 'declined' } }, { arrayFilters: [{ 'r.user': other._id }] });
  const where = p.theTeam?.name || p.theProject?.title || hackathon?.title || 'your project';
  const title = p.kind === 'team'
    ? (accept ? `You’re in ${where}` : `Your request to join ${where} wasn’t accepted`)
    : (accept ? `${user.name} joined your team` : `${user.name} turned down your invitation`);
  await notify(other._id, { type: hackathon ? 'hackathon' : 'project', title, body: accept && hackathon ? hackathon.title : '', link });
  return { status: 200, answered: accept ? 'accepted' : 'declined' };
}

/** A deleted account takes its posts and replies with it. */
async function forget(userId) {
  await TeammatePost.deleteMany({ author: userId });
  await TeammatePost.updateMany({ 'requests.user': userId }, { $pull: { requests: { user: userId } } });
}

module.exports = { answer, ask, forget, hasContact, list, NO_CONTACT, post, remove, takeBack };
