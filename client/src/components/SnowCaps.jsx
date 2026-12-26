import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { reducedMotion, snowAllowed } from '../lib/theme';
import { COL, drawBank, recover, snowFill } from './snowBank';
import { joinPlay } from './snowPlay';
import '../css/SnowCaps.css';

// Snow on top of every box on every page, in the Christmas and Winter
// versions, to play with: roll and throw snowballs, build snowmen
// (snowPlay.js). It slowly builds up again, and nothing is drawn while nobody
// touches it.

// The boxes that get snow. The Today and sign-in boxes have SnowLedge instead.
const BOXES = [
  '.card', '.about-feature-card', '.admin-stat-card', '.apt-cat', '.apt-panel', '.apt-qcard', '.apt-stat',
  '.bdg-panel', '.club-card', '.coding-stats-card', '.contact-card', '.contact-cta-panel', '.contact-form-card',
  '.dashboard-event-card', '.dashboard-stat-card', '.debug-arena-card', '.email-preferences-card', '.explore-level-card',
  '.forum-card', '.forum-rail-card', '.gc-card', '.hk-card', '.hk-club-card', '.hk-prize-card', '.host-card',
  '.hx-card', '.hx-panel', '.ig-card', '.lb-panel', '.lib-card', '.mat-aside-card', '.mat-card', '.my-project-card',
  '.my-res-card', '.news-card', '.os-program-card', '.os-repo-card', '.pe-card', '.ph-card', '.ph-guided',
  '.profile-completion-card', '.profile-help-card', '.profile-project-card', '.profile-section-card',
  '.profile-sidebar-card', '.push-panel', '.rc-card', '.rec-card', '.res-card', '.res-panel', '.ru-card', '.sr-card', '.sr-banner', '.sr-past',
  '.student-identity-card', '.team-directory-card', '.team-member-slide', '.published-event-card', '.update-detail-card',
].join(',');

const OPEN = { height: 84, edge: 70, drop: 9 }; // room for heaps above the box
const CLIPPED = { height: 20, edge: 10, drop: 0 }; // the box cuts off what sticks out
// Their decorations would spill out if they stopped cutting off.
const STAY_CLIPPED = '.contact-cta-panel, .os-program-card';

// Many cards cut off whatever sticks out, which would cut off the snow too.
// They stop doing that, and the picture at their top or bottom gets the
// card's round corners itself (css/SnowCaps.css).
function openUp(box) {
  const style = getComputedStyle(box);
  if (style.overflowY === 'visible') return true;
  if (box.matches(STAY_CLIPPED)) return false;
  box.style.setProperty('--snow-corner', style.borderBottomLeftRadius);
  box.dataset.snowOpen = '';
  const edges = box.getBoundingClientRect();
  for (const child of box.children) {
    const r = child.getBoundingClientRect();
    if (r.width < edges.width - 6) continue;
    if (r.top < edges.top + 6) child.dataset.snowTop = '';
    if (r.bottom > edges.bottom - 6) child.dataset.snowBottom = '';
  }
  return true;
}

function closeUp(box) {
  delete box.dataset.snowOpen;
  box.style.removeProperty('--snow-corner');
  for (const child of box.children) {
    delete child.dataset.snowTop;
    delete child.dataset.snowBottom;
  }
}

// Some of these are only a layout group: snow would float in mid-air on them.
function looksLikeBox(box) {
  if (box.matches('.hx-card')) return true; // in Winter the three share one background
  const style = getComputedStyle(box);
  return !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)
    || style.backgroundImage !== 'none'
    || (style.borderTopStyle !== 'none' && parseFloat(style.borderTopWidth) > 0);
}

function createCap(box, { still }) {
  const shape = openUp(box) ? OPEN : CLIPPED;
  const { edge, drop } = shape;
  const canvas = document.createElement('canvas');
  canvas.className = `snow-cap${drop ? '' : ' is-clipped'}`;
  canvas.setAttribute('aria-hidden', 'true');
  box.dataset.snowcap = '';
  box.append(canvas);

  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const shift = Math.random() * 100; // no two boxes have the same snow
  let bank = { snow: [], width: 0, edge, drop };
  let target = [];
  let fill = null;
  let timer = 0;
  let last = 0;
  let touched = 0; // when the snow was last moved

  const draw = () => {
    ctx.clearRect(0, 0, bank.width, shape.height);
    drawBank(ctx, bank, fill);
  };

  const depth = (x) => (drop ? 7.5 : 6) + Math.sin(x / 23 + shift) * 1.3 + Math.sin(x / 57 + shift * 2) * (drop ? 2.2 : 1.4);

  const resize = () => {
    const width = canvas.clientWidth;
    if (!width || width === bank.width) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(shape.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    target = Array.from({ length: Math.ceil(width / COL) + 1 }, (_, i) => depth(i * COL));
    bank = { ...bank, width, snow: [...target] };
    fill = snowFill(ctx, edge);
    draw();
  };

  // Quick while the snow slides after a push, then a few times a second
  // while it slowly builds up.
  const step = () => {
    const now = performance.now();
    const off = recover(bank.snow, target, Math.min(0.25, (now - last) / 1000), 0.05, 0.02);
    last = now;
    draw();
    const wait = now - touched < 1200 ? 33 : 200;
    timer = off < 0.4 ? 0 : setTimeout(step, document.hidden ? 1000 : wait);
  };

  const size = new ResizeObserver(resize);
  size.observe(canvas);
  resize();

  const stopPlay = still ? null : joinPlay({
    box,
    canvas,
    max: edge - 6,
    edge: () => edge,
    width: () => bank.width,
    snow: () => bank.snow,
    changed() {
      touched = performance.now();
      draw();
      if (timer) return;
      last = touched;
      timer = setTimeout(step, 33);
    },
  });

  return {
    canvas,
    destroy() {
      stopPlay?.();
      clearTimeout(timer);
      size.disconnect();
      canvas.remove();
      delete box.dataset.snowcap;
      closeUp(box);
    },
  };
}

function coverBoxes() {
  const still = reducedMotion();
  const caps = new Map(); // box -> its cap, or null while it is far from view
  let timer = 0;

  // Snow is made just before a box scrolls into view.
  const view = new IntersectionObserver((entries) => {
    for (const { target: box, isIntersecting, boundingClientRect: r } of entries) {
      if (!isIntersecting || caps.get(box) || !caps.has(box)) continue;
      if (r.width < 90 || r.height < 48 || !looksLikeBox(box)) continue;
      caps.set(box, createCap(box, { still }));
    }
  }, { rootMargin: '200px 0px' });

  const drop = (box) => {
    view.unobserve(box);
    caps.get(box)?.destroy();
    caps.delete(box);
  };

  const scan = () => {
    timer = 0;
    // Also redo a box whose content was replaced, snow included.
    for (const [box, cap] of caps) if (!box.isConnected || (cap && !cap.canvas.isConnected)) drop(box);
    for (const box of document.querySelectorAll(BOXES)) {
      if (caps.has(box) || box.querySelector(':scope > .snow-ledge') || box.closest('[role="dialog"], [aria-modal="true"]')) continue;
      caps.set(box, null);
      view.observe(box);
    }
  };
  scan();
  const changes = new MutationObserver(() => {
    if (!timer) timer = setTimeout(scan, 150);
  });
  changes.observe(document.body, { childList: true, subtree: true });

  return () => {
    clearTimeout(timer);
    changes.disconnect();
    view.disconnect();
    [...caps.keys()].forEach(drop);
  };
}

export default function SnowCaps() {
  const { christmas, snowfall } = useTheme();
  const { pathname } = useLocation();
  // Not on editors and exams (lib/theme.js).
  const on = (christmas || snowfall) && snowAllowed(pathname);
  const version = christmas ? 'christmas' : 'winter'; // each cuts off its boxes differently

  useEffect(() => (on ? coverBoxes() : undefined), [on, version]);
  return null;
}
