// Christmas decorations drawn in SVG (original artwork): Santa's sleigh for
// the hero sky, a Santa hat for the logo, fairy lights for the navbar and a
// greeting with a Christmas cake, gifts and a tree for the footer.
// Shown only in the festive season of the Winter theme (ThemeContext).
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { snowAllowed } from '../lib/theme';

// Santa, the sleigh and two reindeer, flying across the hero now and then.
export function SantaSleigh() {
  return (
    <div className="santa-flight" aria-hidden="true">
      <div className="santa-bob">
        <svg viewBox="0 0 300 90" width="300" height="90" focusable="false">
          {/* sparkle trail */}
          <g className="santa-trail" fill="#BFF7EE">
            <circle cx="284" cy="62" r="2" />
            <circle cx="294" cy="54" r="1.4" />
            <circle cx="276" cy="70" r="1.2" />
          </g>
          {/* reins */}
          <path d="M182 50 C160 44 136 44 112 44" stroke="#EAF6FF" strokeWidth="1.2" fill="none" opacity=".7" />
          {/* reindeer (lead and second) */}
          {[[18, 30], [86, 36]].map(([x, y]) => (
            // Mirrored so they face away from the sleigh (the whole drawing is flipped in CSS).
            <g key={x} transform={`translate(${x + 54} ${y}) scale(-1 1)`} fill="#EAF6FF">
              <ellipse cx="22" cy="12" rx="18" ry="7" />
              <path d="M38 8 L46 -2 L50 0 L44 11 Z" />
              <ellipse cx="49" cy="-2" rx="6" ry="4" />
              <path d="M47 -5 L44 -15 M44 -11 L40 -14 M51 -5 L55 -15 M54 -11 L58 -13" stroke="#EAF6FF" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M10 16 L4 28 M16 17 L14 30 M30 17 L36 28 M34 16 L42 26" stroke="#EAF6FF" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M4 10 L-4 6" stroke="#EAF6FF" strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}
          <circle cx="17" cy="29" r="2.4" fill="#FF6B6B" />{/* the lead reindeer's glowing nose */}
          {/* sleigh */}
          <path d="M176 46 H246 C258 46 262 36 258 28 L252 28 C252 34 248 38 240 38 H188 Z" fill="#D94848" />
          <path d="M252 64 H186 C172 64 168 56 172 50" stroke="#F2C14E" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M190 48 L186 64 M238 48 L242 64" stroke="#F2C14E" strokeWidth="2.4" />
          {/* gift sack */}
          <ellipse cx="236" cy="30" rx="12" ry="11" fill="#8B5E3C" />
          <rect x="226" y="16" width="9" height="8" fill="#2BE6C8" />
          <rect x="236" y="14" width="8" height="9" fill="#F2C14E" />
          {/* Santa */}
          <ellipse cx="206" cy="32" rx="12" ry="11" fill="#D94848" />
          <rect x="196" y="34" width="20" height="3.5" fill="#1B2430" />
          <circle cx="206" cy="17" r="7" fill="#F6D7C3" />
          <path d="M199 19 C200 27 212 27 213 19 C210 22 202 22 199 19 Z" fill="#FFFFFF" />
          <path d="M198 14 C200 4 212 4 214 14 Z" fill="#D94848" />
          <path d="M198 14 H214" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <path d="M212 8 C218 6 220 10 219 13" stroke="#D94848" strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <circle cx="219" cy="14" r="2.6" fill="#FFFFFF" />
          <path d="M196 30 L186 40" stroke="#D94848" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

// A Santa hat that sits on the CodeSphere logo.
export function SantaHat() {
  const { festive } = useTheme();
  if (!festive) return null;
  return (
    <svg className="santa-hat" viewBox="0 0 64 52" width="34" height="28" aria-hidden="true" focusable="false">
      <path d="M8 40 C10 18 26 4 44 8 C54 10 58 20 56 30 C50 22 44 20 38 22 C34 28 32 34 32 40 Z" fill="#D94848" />
      <path d="M6 38 C18 34 34 36 46 42 C48 46 46 50 42 50 C30 46 18 45 6 47 C2 46 2 40 6 38 Z" fill="#FFFFFF" />
      <circle cx="57" cy="32" r="6" fill="#FFFFFF" />
    </svg>
  );
}

// A string of twinkling fairy lights under the navbar.
const BULBS = 28;
export function FairyLights() {
  const { festive } = useTheme();
  const { pathname } = useLocation();
  if (!festive || !snowAllowed(pathname)) return null;
  return (
    <div className="fairy-lights" aria-hidden="true">
      <svg className="fairy-wire" viewBox="0 0 1000 20" preserveAspectRatio="none" focusable="false">
        <path d={Array.from({ length: BULBS }, (_, i) => `${i ? 'Q' : 'M0 4 Q'} ${(i + 0.5) * (1000 / BULBS)} 14 ${(i + 1) * (1000 / BULBS)} 4`).join(' ')} fill="none" />
      </svg>
      {Array.from({ length: BULBS }, (_, i) => (
        <span key={i} className="fairy-bulb" style={{ left: `${((i + 0.5) / BULBS) * 100}%`, '--i': i }} />
      ))}
    </div>
  );
}

// Footer greeting: Christmas cake, gifts and a tree.
export function FestiveGreeting() {
  const { festive } = useTheme();
  if (!festive) return null;
  const year = new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  return (
    <div className="festive-greeting">
      <svg className="festive-art" viewBox="0 0 220 96" width="220" height="96" aria-hidden="true" focusable="false">
        {/* tree */}
        <path d="M40 10 L62 44 H52 L70 70 H10 L28 44 H18 Z" fill="#1F6F52" />
        <rect x="35" y="70" width="10" height="12" fill="#6B4A2F" />
        <path d="M40 2 L42.5 8 L49 8 L44 12 L46 18 L40 14.5 L34 18 L36 12 L31 8 L37.5 8 Z" fill="#F2C14E" />
        {[[30, 40, '#D94848'], [50, 50, '#2BE6C8'], [26, 60, '#F2C14E'], [54, 64, '#7C8CF8'], [40, 30, '#2BE6C8']].map(([x, y, c]) => (
          <circle key={`${x}-${y}`} className="festive-twinkle" cx={x} cy={y} r="3" fill={c} />
        ))}
        {/* cake */}
        <ellipse cx="112" cy="84" rx="30" ry="5" fill="#DFE9F2" />
        <rect x="88" y="54" width="48" height="28" rx="4" fill="#6B3E2A" />
        <path d="M86 56 C86 50 138 50 138 56 V60 C134 66 130 60 126 64 C122 68 118 60 112 64 C106 68 102 60 98 64 C94 66 90 62 86 60 Z" fill="#FFFFFF" />
        <circle cx="108" cy="50" r="3" fill="#D94848" />
        <circle cx="114" cy="49" r="3" fill="#D94848" />
        <path d="M104 48 C98 44 96 50 104 50 M118 48 C124 44 126 50 118 50" fill="#1F6F52" stroke="#1F6F52" strokeWidth="2" />
        <rect x="122" y="36" width="4" height="14" fill="#F2C14E" />
        <ellipse className="festive-flame" cx="124" cy="32" rx="3" ry="5" fill="#FFC46B" />
        {/* gifts */}
        <rect x="160" y="56" width="30" height="26" rx="3" fill="#D94848" />
        <rect x="172" y="56" width="6" height="26" fill="#F2C14E" />
        <rect x="160" y="64" width="30" height="5" fill="#F2C14E" />
        <path d="M175 56 C166 46 160 54 175 56 C190 54 184 46 175 56 Z" fill="#F2C14E" />
        <rect x="192" y="66" width="20" height="16" rx="2" fill="#2BE6C8" />
        <rect x="200" y="66" width="4" height="16" fill="#FFFFFF" />
      </svg>
      <div>
        <strong>Merry Christmas from CodeSphere</strong>
        <span>Wishing you bug-free builds and a happy {year}. Keep learning, keep shipping.</span>
      </div>
    </div>
  );
}

// Frost on the CodeSphere logo (whole Winter theme, not only Christmas):
// snow lying along the top edge of every letter, plus an icy shimmer. Both
// layers are masked with the logo image itself, so they follow its shape.
export function LogoFrost({ src }) {
  const { winter } = useTheme();
  if (!winter) return null;
  const style = { '--logo-src': `url(${src})` };
  return (
    <span className="logo-frost" style={style} aria-hidden="true">
      <span className="logo-frost-sheen" />
      <span className="logo-frost-snow" />
    </span>
  );
}
