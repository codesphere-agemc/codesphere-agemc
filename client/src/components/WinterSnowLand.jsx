import { useEffect, useState } from 'react';
import '../css/WinterSnowLand.css';

// The snowy village along the bottom of the screen in the Winter version
// (pages with a footer). It follows the visitor's real time of day, and leans
// with the wind that WinterSnowfall sets on it as the CSS variable --wind.

function daypartOf(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 5.5 && h < 8) return 'dawn';
  if (h >= 8 && h < 16.5) return 'day';
  if (h >= 16.5 && h < 19) return 'dusk';
  return 'night';
}

function useDaypart() {
  const [part, setPart] = useState(daypartOf);
  useEffect(() => {
    const id = setInterval(() => setPart(daypartOf()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return part;
}

function Pine({ className, tall = false }) {
  return tall ? (
    <svg className={`wsl-pine ${className}`} viewBox="0 0 60 94">
      <rect x="26.5" y="76" width="7" height="16" rx="1.5" fill="#5C3A21" />
      <polygon points="30,4 8,40 52,40" fill="#0F3A56" />
      <polygon points="30,22 5,60 55,60" fill="#0C2F47" />
      <polygon points="30,40 2,78 58,78" fill="#082236" />
      <path d="M30,4 L19,24 Q24,21 30,25 Q36,21 41,24 Z" fill="#F3F8FD" />
      <path d="M12,40 Q20,36 30,41 Q40,36 48,40" stroke="#F3F8FD" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M8,60 Q18,55 30,61 Q42,55 52,60" stroke="#E6F4FE" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  ) : (
    <svg className={`wsl-pine ${className}`} viewBox="0 0 60 90">
      <rect x="26.5" y="66" width="7" height="20" rx="1.5" fill="#5C3A21" />
      <polygon points="30,8 10,44 50,44" fill="#164E6E" />
      <polygon points="30,26 6,68 54,68" fill="#0F3A56" />
      <path d="M30,8 L20,26 Q25,23 30,27 Q35,23 40,26 Z" fill="#FFFFFF" />
      <path d="M10,68 Q20,63 30,69 Q40,63 50,68" stroke="#E6F4FE" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Lamp({ className }) {
  return (
    <svg className={`wsl-lamp ${className}`} viewBox="0 0 32 72">
      <circle className="wsl-lamp-halo" cx="15.75" cy="15" r="13" />
      <rect x="14" y="20" width="3.5" height="48" rx="1.5" fill="#0F2942" />
      <rect x="10" y="64" width="11.5" height="4" rx="2" fill="#0F2942" />
      <rect className="wsl-lamp-bulb" x="11" y="10" width="9.5" height="11" rx="2" stroke="#0F2942" strokeWidth="1.5" />
      <polygon points="9,10 15.75,4 22.5,10" fill="#0F2942" />
      <path d="M8.5,10 Q15.75,2.5 23,10" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Cabin({ className, mirrored = false }) {
  const chimneyX = mirrored ? 18 : 54;
  const windowX = mirrored ? 44 : 24;
  const doorX = mirrored ? 24 : 46;
  return (
    <svg className={`wsl-cabin ${className}`} viewBox="0 0 80 64">
      <g className="wsl-smoke">
        <circle className="wsl-puff wsl-puff-1" cx={chimneyX + 4} cy="7" r="3" />
        <circle className="wsl-puff wsl-puff-2" cx={chimneyX + 6} cy="4" r="4" />
        <circle className="wsl-puff wsl-puff-3" cx={chimneyX + 5} cy="2" r="3.5" />
      </g>
      <rect x={chimneyX} y="10" width="8" height="16" fill="#475569" />
      <rect x="14" y="28" width="52" height="30" rx="2" fill={mirrored ? '#273E61' : '#1E3A5F'} />
      <polygon points="8,30 40,8 72,30" fill="#0F2942" />
      <path d="M7,30 Q40,4 73,30" stroke="#FFFFFF" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect className="wsl-window" x={windowX} y="38" width="11" height="11" rx="1.5" />
      <path d={`M${windowX + 5.5},38 v11 M${windowX},43.5 h11`} stroke="#0F2942" strokeWidth="1.2" />
      <rect x={doorX} y="37" width="10" height="21" rx="1.5" fill="#78350F" />
      <circle cx={doorX + 7.5} cy="48" r="0.9" fill="#FBBF24" />
      <circle className="wsl-wreath" cx={doorX + 5} cy="42" r="2.6" />
    </svg>
  );
}

// Fairy light positions along the wire (viewBox 1440 x 70).
const LIGHTS = [45, 105, 165, 225, 270, 340, 395, 450, 511, 570, 625, 680, 775, 845, 915, 990, 1065, 1135, 1205, 1305, 1355, 1405];
const WIRE = 'M0,22 Q151,42 302,14 Q406,42 511,14 Q615,42 720,14 Q857,42 994,14 Q1127,42 1260,14 Q1350,42 1440,22';

// Height of the wire at x, sampled from the quadratic segments above.
function wireY(x) {
  const segs = [[0, 22, 151, 42, 302, 14], [302, 14, 406, 42, 511, 14], [511, 14, 615, 42, 720, 14], [720, 14, 857, 42, 994, 14], [994, 14, 1127, 42, 1260, 14], [1260, 14, 1350, 42, 1440, 22]];
  const s = segs.find((g) => x >= g[0] && x <= g[4]);
  const t = (x - s[0]) / (s[4] - s[0]);
  return (1 - t) ** 2 * s[1] + 2 * (1 - t) * t * s[3] + t * t * s[5];
}

export default function WinterSnowLand({ landRef }) {
  const daypart = useDaypart();

  return (
    <div className="winter-snow-land" data-daypart={daypart} ref={landRef} aria-hidden="true">
      <div className="wsl-sky" />
      <div className="wsl-aurora" />

      {/* Distant ridge with a line of tiny pines */}
      <svg className="wsl-ridge" viewBox="0 0 1440 60" preserveAspectRatio="none">
        <path d="M0,40 C120,26 220,34 340,28 C470,20 560,36 700,30 C840,22 950,34 1080,26 C1210,18 1330,32 1440,28 L1440,60 L0,60 Z" />
      </svg>

      <svg className="wsl-wave wsl-wave-far" viewBox="0 0 1440 120" preserveAspectRatio="none">
        <path d="M0,48 C220,92 460,12 720,54 C980,96 1220,18 1440,50 L1440,120 L0,120 Z" />
      </svg>
      <svg className="wsl-wave wsl-wave-back" viewBox="0 0 1440 120" preserveAspectRatio="none">
        <path d="M0,64 C240,108 480,20 720,64 C960,108 1200,28 1440,60 L1440,120 L0,120 Z" />
      </svg>

      <Pine className="wsl-pine-left-1" tall />
      <Pine className="wsl-pine-left-2" />
      <Cabin className="wsl-cabin-left" />
      <Lamp className="wsl-lamp-1" />
      <Lamp className="wsl-lamp-2" />
      <Pine className="wsl-pine-mid-1" />
      <Lamp className="wsl-lamp-3" />
      <svg className="wsl-fence" viewBox="0 0 90 28">
        {[6, 26, 46, 66].map((x) => <rect key={x} x={x} y="6" width="5" height="20" rx="1" fill="#78350F" />)}
        <rect x="2" y="11" width="76" height="3" rx="1" fill="#92400E" />
        <rect x="2" y="18" width="76" height="3" rx="1" fill="#92400E" />
        <path d="M4,6 Q16,2 30,6 Q46,2 72,6" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
      <Lamp className="wsl-lamp-4" />
      <Pine className="wsl-pine-mid-2" tall />
      <Lamp className="wsl-lamp-5" />
      <Cabin className="wsl-cabin-right" mirrored />
      <Lamp className="wsl-lamp-6" />
      <Pine className="wsl-pine-right-1" tall />

      <svg className="wsl-snowman" viewBox="0 0 72 80">
        <ellipse cx="36" cy="73" rx="18" ry="3" fill="rgba(15, 41, 66, 0.12)" />
        <circle cx="36" cy="56" r="16" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <circle cx="36" cy="34" r="11" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <rect x="27" y="21" width="18" height="3" rx="1.5" fill="#0F2942" />
        <rect x="30" y="11" width="12" height="11" rx="2" fill="#0F2942" />
        <rect x="30" y="18" width="12" height="2.5" fill="#38BDF8" />
        <g className="wsl-snowman-eyes">
          <circle cx="32.5" cy="32" r="1.4" fill="#0F2942" />
          <circle cx="39.5" cy="32" r="1.4" fill="#0F2942" />
        </g>
        <polygon points="36,34 43,36 36,37.5" fill="#F97316" />
        <path d="M27,43 Q36,47 45,43" stroke="#0284C7" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path className="wsl-scarf-tail" d="M41,45 q3,7 1,12" stroke="#0284C7" strokeWidth="3" fill="none" strokeLinecap="round" />
        <line className="wsl-snowman-arm" x1="22" y1="49" x2="10" y2="39" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="50" y1="49" x2="60" y2="43" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="36" cy="51" r="1.5" fill="#0F2942" />
        <circle cx="36" cy="58" r="1.5" fill="#0F2942" />
      </svg>

      {/* A sledder who glides across every so often, kicking up snow */}
      <div className="wsl-sled-track">
        <svg className="wsl-sled" viewBox="0 0 64 40">
          <g className="wsl-spray">
            <circle cx="6" cy="30" r="2" />
            <circle cx="2" cy="25" r="1.5" />
            <circle cx="9" cy="23" r="1.2" />
          </g>
          <path d="M14,33 H50 Q58,33 58,26" stroke="#0F2942" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <rect x="16" y="26" width="34" height="5" rx="2" fill="#B91C1C" />
          <rect x="28" y="12" width="12" height="14" rx="4" fill="#0284C7" />
          <circle cx="34" cy="8" r="5" fill="#FCD9B8" />
          <path d="M29,7 Q34,-1 39,7 Z" fill="#DC2626" />
          <circle cx="39.5" cy="2.5" r="2" fill="#FFFFFF" />
          <path className="wsl-sled-scarf" d="M30,13 q-7,1 -11,-2" stroke="#FBBF24" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M40,18 l7,5" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>

      <svg className="wsl-lights" viewBox="0 0 1440 70" preserveAspectRatio="none">
        <path d={WIRE} />
        {LIGHTS.map((x, i) => (
          <circle key={x} className={`wsl-bulb wsl-bulb-${(i % 3) + 1}`} cx={x} cy={wireY(x) + 6} r="4.5" style={{ animationDelay: `${(i * 0.37) % 2.2}s` }} />
        ))}
      </svg>

      <svg className="wsl-wave wsl-wave-front" viewBox="0 0 1440 120" preserveAspectRatio="none">
        <defs>
          <linearGradient id="wslBankGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="65%" stopColor="#E6F4FE" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#CBE7FC" stopOpacity="0.96" />
          </linearGradient>
        </defs>
        <path fill="url(#wslBankGrad)" d="M0,80 C300,32 600,112 900,68 C1140,34 1320,86 1440,72 L1440,120 L0,120 Z" />
      </svg>

    </div>
  );
}
