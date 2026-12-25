import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { isPhone, reducedMotion } from '../lib/theme';
import WinterSnowLand from './WinterSnowLand';
import { mediaUrl } from '../lib/platform';

// Winter version: falling snow over every page, the snowy village along the
// bottom on pages with a footer, and music that plays on every page.
//
// The snow is live: a breeze with gusts (and the mouse) pushes it around, it
// swirls away from the cursor, drifts up on the ground over time and slowly
// settles, and the pointer can sweep the drift. The same wind leans the
// village's trees and smoke through the --wind CSS variable.

const COL = 4; // Width of one column of settled snow, px.
const PILE_MAX = 18; // Deepest the drift gets, px.
const PILE_BASE = 3; // Drift sits this far above the bottom edge, px.

function createSnow(canvas, { landRef, landVisible, still }) {
  const ctx = canvas.getContext('2d');
  // Soft flakes don't need full resolution, and a full-screen canvas is costly.
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  let width = 0;
  let height = 0;
  let pile = new Float32Array(0);
  let frame = 0;
  let wind = 0;
  let gust = 0;
  let gustTarget = 0;
  let nextGustAt = performance.now() + 6000;
  let pointerWind = 0;
  let pointer = null;
  let lastScroll = window.scrollY;
  let lastWindPush = 0;
  const spray = [];
  let pileFill = null;

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pileTop = height - PILE_BASE;
    pileFill = ctx.createLinearGradient(0, pileTop - PILE_MAX, 0, height);
    pileFill.addColorStop(0, '#FFFFFF');
    pileFill.addColorStop(1, '#DCEEFC');
    // Keep the drift's shape when the width changes.
    const old = pile;
    pile = new Float32Array(Math.ceil(width / COL) + 1);
    for (let i = 0; i < pile.length; i += 1) {
      pile[i] = old.length ? old[Math.min(old.length - 1, Math.floor((i / pile.length) * old.length))] : 0;
    }
  };
  resize();

  const count = Math.min(110, Math.floor(width / 13));
  const flakes = Array.from({ length: count }, () => {
    const depth = Math.random(); // 0 far … 1 near
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      depth,
      r: 1 + depth * 3.4,
      speedY: 0.35 + depth * 1.05 + Math.random() * 0.25,
      opacity: 0.35 + depth * 0.55,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.008 + Math.random() * 0.018,
      spin: Math.random() * Math.PI,
      crystal: depth > 0.82, // the nearest flakes are drawn as six-armed crystals
    };
  });

  // A still picture of a drift for people who prefer less motion.
  if (still) {
    for (let i = 0; i < pile.length; i += 1) pile[i] = 6 + Math.sin(i / 9) * 3 + Math.sin(i / 23) * 2;
  }

  const groundAt = (x) => {
    const i = Math.max(0, Math.min(pile.length - 1, Math.round(x / COL)));
    return height - PILE_BASE - pile[i];
  };

  const settle = (x, r) => {
    const c = Math.round(x / COL);
    const spread = 5;
    for (let k = -spread; k <= spread; k += 1) {
      const i = c + k;
      if (i < 0 || i >= pile.length) continue;
      const fall = (1 - Math.abs(k) / (spread + 1)) * r * 0.9;
      pile[i] += fall * (1 - pile[i] / PILE_MAX); // slows down as the drift gets deep
    }
  };

  const updatePile = () => {
    // Soft drifts: snow slides off steep edges, and slowly settles (melts).
    const next = new Float32Array(pile.length);
    for (let i = 0; i < pile.length; i += 1) {
      const l = pile[i - 1] ?? pile[i];
      const r = pile[i + 1] ?? pile[i];
      next[i] = (pile[i] + 0.12 * (l + r - 2 * pile[i])) * 0.99935;
    }
    pile = next;
  };

  const updateWind = (now) => {
    if (now > nextGustAt) {
      gustTarget = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.4);
      setTimeout(() => { gustTarget = 0; }, 1200 + Math.random() * 2200);
      nextGustAt = now + 7000 + Math.random() * 14000;
    }
    gust += (gustTarget - gust) * 0.02;
    pointerWind *= 0.965;
    const breeze = Math.sin(now / 9000) * 0.35 + Math.sin(now / 3700) * 0.12;
    wind = breeze + gust + pointerWind;
    // Tell the village a few times a second, not every frame.
    if (now - lastWindPush > 220 && landRef.current) {
      landRef.current.style.setProperty('--wind', Math.max(-2.5, Math.min(2.5, wind)).toFixed(2));
      lastWindPush = now;
    }
  };

  // Each flake size is drawn once, glow included, and then only copied.
  // Drawing the glow (shadowBlur) live for every flake made scrolling lag.
  const sprites = new Map();
  const spriteFor = (f) => {
    const r = Math.round(f.r * 2) / 2;
    const key = `${f.crystal ? 'crystal' : 'dot'}-${r}`;
    if (sprites.has(key)) return sprites.get(key);
    const len = r * 1.5;
    const half = Math.ceil((f.crystal ? len : r) + 8);
    const image = document.createElement('canvas');
    image.width = Math.ceil(half * 2 * dpr);
    image.height = image.width;
    const c = image.getContext('2d');
    c.scale(dpr, dpr);
    c.translate(half, half);
    c.shadowColor = 'rgba(186, 230, 253, 0.85)';
    c.shadowBlur = 6;
    c.beginPath();
    if (f.crystal) {
      c.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      c.lineWidth = 1.1;
      for (let a = 0; a < 3; a += 1) {
        c.rotate(Math.PI / 3);
        c.moveTo(-len, 0);
        c.lineTo(len, 0);
        // small barbs near each tip
        for (const side of [-1, 1]) {
          for (const up of [-1, 1]) {
            c.moveTo(side * len * 0.55, 0);
            c.lineTo(side * len * 0.8, up * len * 0.22);
          }
        }
      }
      c.stroke();
    } else {
      c.fillStyle = '#FFFFFF';
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
    }
    const sprite = { image, half, size: image.width / dpr };
    sprites.set(key, sprite);
    return sprite;
  };

  const drawFlake = (f) => {
    const { image, half, size } = spriteFor(f);
    ctx.globalAlpha = f.opacity;
    if (!f.crystal) {
      ctx.drawImage(image, f.x - half, f.y - half, size, size);
      return;
    }
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.spin);
    ctx.drawImage(image, -half, -half, size, size);
    ctx.restore();
  };

  const drawPile = () => {
    const top = height - PILE_BASE;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < pile.length; i += 1) ctx.lineTo(i * COL, top - pile[i]);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = pileFill;
    ctx.fill();
    // A faint blue edge so the drift reads against the white bank.
    ctx.beginPath();
    for (let i = 0; i < pile.length; i += 1) {
      if (i === 0) ctx.moveTo(0, top - pile[0]);
      else ctx.lineTo(i * COL, top - pile[i]);
    }
    ctx.strokeStyle = 'rgba(125, 175, 220, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Glints: now and then a point on the drift catches the light.
    const t = performance.now() / 700;
    ctx.fillStyle = '#FFFFFF';
    for (let i = 7; i < pile.length; i += 29) {
      const a = still ? 0.5 : Math.max(0, Math.sin(t + i * 1.7)) ** 12;
      if (a < 0.05) continue;
      const x = i * COL;
      const y = top - pile[i] + 2.5;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(x - 3.5 * a, y);
      ctx.lineTo(x, y - 0.8);
      ctx.lineTo(x + 3.5 * a, y);
      ctx.lineTo(x, y + 0.8);
      ctx.closePath();
      ctx.moveTo(x, y - 3.5 * a);
      ctx.lineTo(x + 0.8, y);
      ctx.lineTo(x, y + 3.5 * a);
      ctx.lineTo(x - 0.8, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    const showPile = landVisible.current;
    if (showPile) drawPile();
    for (const f of flakes) drawFlake(f);

    ctx.fillStyle = '#FFFFFF';
    for (const p of spray) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const step = (now) => {
    frame += 1;
    updateWind(now);
    const showPile = landVisible.current;

    for (const f of flakes) {
      f.sway += f.swaySpeed;
      f.spin += 0.004 + wind * 0.002;
      f.y += f.speedY;
      f.x += Math.sin(f.sway) * 0.35 + wind * (0.35 + f.depth * 0.9);

      // Swirl away from the cursor.
      if (pointer) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 6400 && d2 > 1) {
          const d = Math.sqrt(d2);
          const push = ((80 - d) / 80) * 1.6;
          f.x += (dx / d) * push;
          f.y += (dy / d) * push * 0.6;
        }
      }

      if (showPile && f.y >= groundAt(f.x)) {
        settle(f.x, f.r);
        f.y = -10 - Math.random() * 40;
        f.x = Math.random() * width;
      } else if (f.y > height + 10) {
        f.y = -10;
        f.x = Math.random() * width;
      }
      if (f.x > width + 12) f.x = -12;
      if (f.x < -12) f.x = width + 12;
    }

    for (let i = spray.length - 1; i >= 0; i -= 1) {
      const p = spray[i];
      p.vy += 0.12;
      p.x += p.vx + wind * 0.3;
      p.y += p.vy;
      p.life -= 0.022;
      if (p.life <= 0 || p.y > height) spray.splice(i, 1);
    }

    if (showPile && frame % 2 === 0) updatePile();
  };

  // Moving the pointer stirs the air; low over the drift, it sweeps snow up.
  const onPointerMove = (e) => {
    const moveX = e.movementX || 0;
    pointerWind = Math.max(-2.5, Math.min(2.5, pointerWind + moveX * 0.012));
    pointer = { x: e.clientX, y: e.clientY };
    if (!landVisible.current || Math.abs(moveX) < 2) return;
    const ground = groundAt(e.clientX);
    if (e.clientY < ground - 26 || e.clientY > height) return;
    const c = Math.round(e.clientX / COL);
    let swept = 0;
    for (let k = -3; k <= 3; k += 1) {
      const i = c + k;
      if (i < 0 || i >= pile.length) continue;
      const take = Math.min(pile[i], Math.abs(moveX) * 0.08);
      pile[i] -= take;
      swept += take;
    }
    for (let n = 0; n < Math.min(6, swept * 0.8) && spray.length < 80; n += 1) {
      spray.push({
        x: e.clientX,
        y: ground,
        vx: Math.sign(moveX) * (0.8 + Math.random() * 2) + (Math.random() - 0.5),
        vy: -1.5 - Math.random() * 2.2,
        r: 0.8 + Math.random() * 1.6,
        life: 1,
      });
    }
  };
  const onPointerLeave = () => { pointer = null; };

  // Scrolling moves the near flakes a little with the page, as if they were in it.
  const onScroll = () => {
    const delta = Math.max(-60, Math.min(60, window.scrollY - lastScroll));
    lastScroll = window.scrollY;
    for (const f of flakes) {
      f.y -= delta * 0.22 * f.depth;
      if (f.y < -14) f.y = height + 11; // respawns at the top on the next frame
    }
  };

  let rafId = 0;
  // The snow moves in fixed 60-per-second steps, so it falls at the same speed
  // on 120 Hz screens and when frames are dropped.
  const STEP = 1000 / 60;
  // Phones draw every second step (30 a second): the flakes are small and soft,
  // and the time saved keeps scrolling smooth.
  const drawEvery = isPhone() ? STEP * 2 : STEP;
  let lastTime = 0;
  let owed = 0;
  const loop = (now) => {
    rafId = requestAnimationFrame(loop);
    owed = Math.min(owed + (lastTime ? now - lastTime : STEP), STEP * 4);
    lastTime = now;
    if (owed < drawEvery - 1) return;
    while (owed >= STEP - 1) {
      step(now);
      owed -= STEP;
    }
    draw();
  };

  const onResize = () => {
    resize();
    if (still) draw();
  };
  window.addEventListener('resize', onResize);

  if (still) {
    draw();
  } else {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    rafId = requestAnimationFrame(loop);
  }

  return {
    redraw: draw,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
    },
  };
}

export default function WinterSnowfall() {
  const { snowfall } = useTheme();
  const location = useLocation();
  const canvasRef = useRef(null);
  const landRef = useRef(null);
  const landVisible = useRef(false);
  const snowRef = useRef(null);
  const audioRef = useRef(null);
  const [hasFooter, setHasFooter] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  // Music on every page: the audio element stays mounted while the visitor
  // moves between pages. isPlaying follows the audio element's own events.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    if (snowfall) {
      audio.volume = 0.85;
      const startAudio = () => {
        audio.play().catch(() => {});
      };
      audio.play().catch(() => {
        window.addEventListener('pointerdown', startAudio, { once: true });
        window.addEventListener('touchstart', startAudio, { once: true });
        window.addEventListener('keydown', startAudio, { once: true });
      });
      return () => {
        window.removeEventListener('pointerdown', startAudio);
        window.removeEventListener('touchstart', startAudio);
        window.removeEventListener('keydown', startAudio);
      };
    }

    audio.pause();
    return undefined;
  }, [snowfall]);

  const toggleMusic = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.volume = 0.85;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  // The village shows on pages with a footer.
  useEffect(() => {
    if (!snowfall) return undefined;
    const checkFooter = () => setHasFooter(Boolean(document.querySelector('footer')));
    const id = requestAnimationFrame(checkFooter);
    return () => cancelAnimationFrame(id);
  }, [snowfall, location.pathname]);

  useEffect(() => {
    landVisible.current = snowfall && hasFooter;
    snowRef.current?.redraw();
  }, [snowfall, hasFooter]);

  useEffect(() => {
    if (!snowfall || !canvasRef.current) return undefined;
    const snow = createSnow(canvasRef.current, { landRef, landVisible, still: reducedMotion() });
    snowRef.current = snow;
    return () => {
      snow.destroy();
      snowRef.current = null;
    };
  }, [snowfall]);

  if (!snowfall) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          pointerEvents: 'none',
          zIndex: 9999,
        }}
      />
      <audio
        ref={audioRef}
        src={mediaUrl('/maybe%20in%20another%20life.mp3.mpeg')}
        loop
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <button
        type="button"
        className="winter-music-btn"
        onClick={toggleMusic}
        aria-label={isPlaying ? 'Pause winter background music' : 'Play winter background music'}
        title={isPlaying ? 'Pause winter music' : 'Play winter music'}
      >
        <i className={`bi ${isPlaying ? 'bi-music-note-beamed' : 'bi-volume-mute-fill'}`} aria-hidden="true" />
      </button>
      {hasFooter && <WinterSnowLand landRef={landRef} />}
    </>
  );
}
