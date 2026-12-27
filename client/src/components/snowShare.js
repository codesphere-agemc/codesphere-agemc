// Shows everyone's snow builds on a page and saves the ones members make
// (server: utils/snow.js). Playing itself is in snowPlay.js, which calls back
// when a build has changed.
//
// - A member's own builds are saved, changed and removed as they play.
// - Balls they put on someone else's build are added to it. Knocking that build
//   down only happens on their own screen, until they open the page again.
import { apiRequest } from '../lib/api';
import { clearPlay, dropBuild, isPlaying, playBanks, showBuild, watchPlay } from './snowPlay';

// Pages that look the same to everyone. Keep in step with PAGES in server/utils/snow.js.
const SHARED = [
  /^\/$/,
  /^\/(events|team|contact|coding-club|app|open-source|leaderboard|forum|reverse-coding|aptitude|materials|projects|recruitments|results|hackathons|news)$/,
  /^\/aptitude\/(tests|leaderboard)$/,
  /^\/(aptitude\/topics|events|materials|news|results|hackathons)\/[a-z0-9-]{1,120}$/,
];
const POLL_MS = 60 * 1000;
const SAVE_MS = 1300; // Saved once a bank has been left alone for this long.

// The same box gets the same key on everyone's screen: from its class, where
// it leads and its heading, without numbers, which change.
function boxKey(box) {
  const href = (box.closest('a') || box.querySelector('a[href]'))?.getAttribute('href') || '';
  const heading = box.querySelector('h1, h2, h3, h4, h5, strong')?.textContent || '';
  const text = [box.classList[0], box.parentElement?.classList[0], href.split(/[?#]/)[0], heading.replace(/[\d\s]+/g, ' ').trim().slice(0, 60)].join('|');
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const letter of text) {
    a = Math.imul(a ^ letter.codePointAt(0), 2654435761);
    b = Math.imul(b ^ letter.codePointAt(0), 1597334677);
  }
  return (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36).padStart(7, '0');
}

/** Shares the builds on one page. user: false for guests. Returns a function that stops it. */
export function shareSnow({ page, user, isAdmin }) {
  if (!SHARED.some((path) => path.test(page))) return clearPlay;
  let stopped = false;
  let on = false; // the server answered, and saving is turned on
  let list = [];
  let changes = 0; // goes up with every save, so an older list never undoes it
  const broken = new Set(); // other people's builds knocked down on this screen
  const timers = new Map(); // bank -> timer
  const busy = new Set(); // banks being saved
  const gone = []; // ids of my own builds that are no longer there

  const banks = () => [...playBanks()].filter((bank) => !bank.button && bank.box.isConnected);

  // Puts the saved builds on their boxes. Boxes further down get theirs once they have snow.
  const render = () => {
    if (stopped) return;
    if (isPlaying()) {
      setTimeout(render, SAVE_MS);
      return;
    }
    const known = new Map();
    for (const bank of playBanks()) for (const build of bank.builds()) if (build.shared) known.set(build.shared.id, build);
    const wanted = new Map(list.map((data) => [data.id, data]));
    for (const [id, build] of known) {
      const data = wanted.get(id);
      if (timers.has(build.bank) || busy.has(build.bank) || data?.rev === build.shared.rev) continue;
      dropBuild(build);
      known.delete(id);
    }
    const places = new Map();
    for (const bank of banks()) {
      const key = boxKey(bank.box);
      if (!places.has(key)) places.set(key, bank);
    }
    for (const data of list) {
      const bank = places.get(data.box);
      if (bank && !known.has(data.id) && !broken.has(data.id)) showBuild(bank, data);
    }
  };

  const load = async () => {
    if (document.hidden) return;
    const asOf = changes;
    try {
      const data = await apiRequest(`/snow?page=${encodeURIComponent(page)}`);
      if (stopped || asOf !== changes) return;
      on = data.on;
      list = data.builds;
      render();
    } catch {
      // Offline: people can still play, and it tries again in a minute.
    }
  };

  const send = async (method, path, body) => {
    changes += 1;
    try {
      return await apiRequest(`/snow${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    } finally {
      changes += 1;
    }
  };
  const forgetSaved = (id) => { list = list.filter((data) => data.id !== id); };

  const save = async (build) => {
    const { bank, balls, shared } = build;
    const width = bank.width();
    const anchor = shared ? balls.find((b) => b.off !== null) : null;
    const from = anchor ? anchor.lx - anchor.off : Math.max(0, Math.min(width, build.middle()));
    const spot = (ball) => ({ x: ball.lx - from, h: ball.h, r: ball.r });
    const fresh = balls.filter((b) => b.off === null);
    const whole = shared && balls.length - fresh.length === shared.size;

    if (shared && !shared.mine && !whole) {
      broken.add(shared.id);
      build.shared = null;
      return;
    }
    if (whole && !fresh.length) return;
    if (!shared && (balls.length < 2 || balls.some((b) => b.foreign) || build.refused === balls.length)) return;
    if (shared?.mine && balls.length < 2) {
      build.shared = null;
      gone.push(shared.id);
      return;
    }

    const box = { page, box: boxKey(bank.box), at: Math.max(0, Math.min(1, from / width)) };
    let sent = [...balls];
    let saved;
    try {
      if (!shared) saved = await send('POST', '', { ...box, balls: sent.map(spot) });
      else if (shared.mine) saved = await send('PUT', `/${shared.id}`, { at: box.at, balls: sent.map(spot) });
      else {
        sent = fresh;
        saved = await send('POST', `/${shared.id}/balls`, { balls: fresh.map(spot) });
      }
    } catch (error) {
      if (error.status === 404 && shared) {
        build.shared = null; // it has melted or was removed
        forgetSaved(shared.id);
      } else if (error.status) {
        build.refused = balls.length;
        build.note = error.status === 409 ? error.message : 'Only you can see this one.';
      }
      return;
    }
    sent.forEach((ball) => { ball.off = ball.lx - from; });
    forgetSaved(saved.id);
    list.push(saved);
    Object.assign(build, { note: '', refused: 0 });
    // The balls someone else added meanwhile come with the next list.
    build.shared = { id: saved.id, rev: saved.balls.length === balls.length ? saved.rev : 0, mine: saved.mine, name: saved.name, size: balls.filter((b) => b.off !== null).length };
    if (!build.alive() && !build.left && saved.mine) gone.push(saved.id); // knocked down while it was being saved
  };

  const removeGone = async () => {
    while (gone.length) {
      const id = gone.pop();
      forgetSaved(id);
      await send('DELETE', `/${id}`).catch(() => {});
    }
  };

  const sync = async (bank) => {
    timers.delete(bank);
    if (stopped) return;
    if (busy.has(bank) || isPlaying()) {
      later(bank);
      return;
    }
    busy.add(bank);
    try {
      for (const build of bank.builds()) if (!stopped) await save(build);
      await removeGone();
    } finally {
      busy.delete(bank);
    }
  };
  function later(bank) {
    clearTimeout(timers.get(bank));
    timers.set(bank, setTimeout(() => sync(bank), SAVE_MS));
  }

  const remove = async (build) => {
    const { shared } = build;
    if (!shared) return;
    await send('DELETE', `/${shared.id}`).catch((error) => { if (error.status !== 404) throw error; });
    forgetSaved(shared.id);
    dropBuild(build);
  };

  watchPlay({
    joined: () => { if (list.length) render(); },
    changed(bank, lost) {
      for (const { shared } of lost) {
        if (!shared) continue;
        if (shared.mine) gone.push(shared.id);
        else broken.add(shared.id);
      }
      if (on && user && !bank.button) later(bank);
    },
    // Who made it, and a way to take it away.
    tag(build) {
      const { shared, bank, balls, note } = build;
      if (shared) {
        const text = shared.mine ? 'You built this. Everyone can see it.' : `Built by ${shared.name || 'a member'}`;
        return { text, remove: shared.mine || (isAdmin && user) ? () => remove(build) : null };
      }
      if (note) return { text: note };
      if (!on || user || bank.button || balls.length < 2) return null;
      return { text: 'Sign in to keep this and show it to everyone.' };
    },
  });

  load();
  const poll = setInterval(load, POLL_MS);
  document.addEventListener('visibilitychange', load);
  return () => {
    stopped = true;
    clearInterval(poll);
    document.removeEventListener('visibilitychange', load);
    timers.forEach(clearTimeout);
    watchPlay(null);
    clearPlay();
  };
}
