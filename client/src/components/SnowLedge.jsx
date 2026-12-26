import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { reducedMotion } from '../lib/theme';
import { createSnowLedge } from './snowLedgeCanvas';
import '../css/SnowLedge.css';

const MAN_AT = 0.8; // Where the snowman stands along the box (0-1).

// Original artwork. Santa hat in the festive season, a blue beanie otherwise.
function Snowman({ festive }) {
  return (
    <svg viewBox="0 0 60 74" focusable="false">
      <g stroke="#7A4A2A" strokeWidth="2.2" strokeLinecap="round" fill="none">
        <path d="M17,45 L7,39 M10.5,41 L8.5,36" />
        <path className="snow-man-wave" d="M43,45 L53,37 M50,39.5 L54.5,41" />
      </g>
      <g fill="#FFFFFF" stroke="#B9D5EA" strokeWidth="1.2">
        <circle cx="30" cy="57" r="16" />
        <circle cx="30" cy="29" r="12" />
      </g>
      <g fill="#1B2B3C">
        <g className="snow-man-eyes">
          <circle cx="26" cy="27" r="1.6" />
          <circle cx="35" cy="27" r="1.6" />
        </g>
        <circle cx="31" cy="53" r="1.5" />
        <circle cx="31" cy="60" r="1.5" />
      </g>
      <path d="M26.5,34.5 Q30.5,37.5 34.5,34.5" stroke="#1B2B3C" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <path d="M30.5,29 L41,31.6 L30.5,32.4 Z" fill="#F59331" />
      <path className="snow-man-scarf" d="M22,42 L17,54 L23.5,55.5 L27,43 Z" fill="#D9531E" />
      <path d="M19,37.5 Q30,45 41,37.5 L42,42 Q30,49.5 18,42 Z" fill="#F0692E" />
      {festive ? (
        <g>
          <path d="M19,20 Q23,4 34,5 Q44,6 48,17 Q41,12 40,20 Z" fill="#D42F3A" />
          <rect x="16.5" y="17.5" width="27" height="5.5" rx="2.75" fill="#FFFFFF" stroke="#CFE2F0" strokeWidth=".8" />
          <circle cx="48" cy="18" r="3.4" fill="#FFFFFF" stroke="#CFE2F0" strokeWidth=".8" />
        </g>
      ) : (
        <g>
          <path d="M18.5,21 Q19,8 30,8 Q41,8 41.5,21 Z" fill="#3B6EC2" />
          <rect x="16.5" y="17.5" width="27" height="5.5" rx="2.75" fill="#8FB6EA" />
          <circle cx="30" cy="7" r="3.2" fill="#FFFFFF" stroke="#CFE2F0" strokeWidth=".8" />
        </g>
      )}
    </svg>
  );
}

function Ledge({ festive }) {
  const canvasRef = useRef(null);
  const manRef = useRef(null);
  const ledgeRef = useRef(null);
  const [hop, setHop] = useState(0);

  useEffect(() => {
    const ledge = createSnowLedge(canvasRef.current, {
      still: reducedMotion(),
      manAt: MAN_AT,
      onLift: (px) => manRef.current?.style.setProperty('--lift', `${px}px`),
    });
    ledgeRef.current = ledge;
    return () => ledge.destroy();
  }, []);

  const jump = () => {
    setHop((n) => n + 1);
    ledgeRef.current?.puff();
  };

  // Decoration only: hidden from screen readers and not a keyboard stop.
  return (
    <div className="snow-ledge" aria-hidden="true">
      <div ref={manRef} className="snow-man" style={{ left: `${MAN_AT * 100}%` }} onClick={jump}>
        {/* A new key restarts the hop on every tap. */}
        <div key={hop} className={hop ? 'snow-man-hop' : 'snow-man-rise'}>
          <Snowman festive={festive} />
        </div>
      </div>
      <canvas ref={canvasRef} />
    </div>
  );
}

// Snow piling up on the top edge of a box, with a snowman standing in it, in
// the Christmas and Winter versions. Put it inside the box (the box needs
// position: relative and visible overflow; css/SnowLedge.css does both).
export default function SnowLedge() {
  const { christmas, snowfall, festive } = useTheme();
  if (!christmas && !snowfall) return null;
  return <Ledge festive={festive} />;
}
