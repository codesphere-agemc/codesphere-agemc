import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

export default function WinterSnowfall() {
  const { theme } = useTheme();
  const location = useLocation();
  const canvasRef = useRef(null);
  const [hasFooter, setHasFooter] = useState(false);

  useEffect(() => {
    if (theme !== 'winter') {
      setHasFooter(false);
      return;
    }
    const checkFooter = () => {
      setHasFooter(Boolean(document.querySelector('footer')));
    };
    checkFooter();
    const id = requestAnimationFrame(checkFooter);
    return () => cancelAnimationFrame(id);
  }, [theme, location.pathname]);

  useEffect(() => {
    if (theme !== 'winter') return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const flakeCount = Math.min(90, Math.floor(width / 16));
    const flakes = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 3.2 + 1.2,
      speedY: Math.random() * 1.1 + 0.45,
      speedX: (Math.random() - 0.5) * 0.6,
      opacity: Math.random() * 0.55 + 0.35,
      sway: Math.random() * Math.PI * 2,
    }));

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.sway += 0.015;
        f.y += f.speedY;
        f.x += f.speedX + Math.sin(f.sway) * 0.35;

        // Softly settle / sparkle near the snow land at the bottom
        if (f.y > height - 24 && f.y < height - 6) {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 1.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity * 0.5})`;
          ctx.fill();
        }

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) f.x = -10;
        if (f.x < -10) f.x = width + 10;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
        ctx.shadowColor = 'rgba(186, 230, 253, 0.8)';
        ctx.shadowBlur = 6;
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [theme]);

  if (theme !== 'winter') return null;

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
      {hasFooter && (
        <div className="winter-snow-land" aria-hidden="true">
        <div className="winter-snow-aurora" />

        <svg
          className="winter-snow-wave winter-snow-wave-far"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
        >
          <path d="M0,48 C220,92 460,12 720,54 C980,96 1220,18 1440,50 L1440,120 L0,120 Z" />
        </svg>

        <svg
          className="winter-snow-wave winter-snow-wave-back"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
        >
          <path d="M0,64 C240,108 480,20 720,64 C960,108 1200,28 1440,60 L1440,120 L0,120 Z" />
        </svg>

        {/* Left pine trees */}
        <svg className="winter-pine winter-pine-left-1" viewBox="0 0 60 94">
          <rect x="26.5" y="76" width="7" height="16" rx="1.5" fill="#5C3A21" />
          <polygon points="30,4 8,40 52,40" fill="#0F3A56" />
          <polygon points="30,22 5,60 55,60" fill="#0C2F47" />
          <polygon points="30,40 2,78 58,78" fill="#082236" />
          <polygon points="30,4 19,24 41,24" fill="#E6F4FE" opacity="0.9" />
        </svg>
        <svg className="winter-pine winter-pine-left-2" viewBox="0 0 60 90">
          <rect x="26.5" y="66" width="7" height="20" rx="1.5" fill="#5C3A21" />
          <polygon points="30,8 10,44 50,44" fill="#164E6E" />
          <polygon points="30,26 6,68 54,68" fill="#0F3A56" />
          <polygon points="30,8 20,26 40,26" fill="#FFFFFF" opacity="0.85" />
        </svg>

        {/* Cozy winter cabin with glowing window & chimney smoke */}
        <svg className="winter-cabin" viewBox="0 0 80 64">
          <rect x="54" y="10" width="8" height="16" fill="#475569" />
          <circle className="winter-smoke winter-smoke-1" cx="58" cy="7" r="3" fill="rgba(255,255,255,0.65)" />
          <circle className="winter-smoke winter-smoke-2" cx="61" cy="3" r="4" fill="rgba(255,255,255,0.45)" />
          <rect x="14" y="28" width="52" height="30" rx="2" fill="#1E3A5F" />
          <polygon points="8,30 40,8 72,30" fill="#0F2942" />
          <path d="M7,30 Q40,6 73,30" stroke="#FFFFFF" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="24" y="38" width="11" height="11" rx="1.5" fill="#FBBF24" />
          <rect x="46" y="37" width="10" height="21" rx="1.5" fill="#78350F" />
        </svg>

        {/* Glowing winter lamp post */}
        <svg className="winter-lamp" viewBox="0 0 32 72">
          <rect x="14" y="20" width="3.5" height="48" rx="1.5" fill="#0F2942" />
          <rect x="10" y="64" width="11.5" height="4" rx="2" fill="#0F2942" />
          <circle cx="15.75" cy="15" r="9" fill="rgba(251, 191, 36, 0.28)" />
          <rect x="11" y="10" width="9.5" height="11" rx="2" fill="#FDE68A" stroke="#0F2942" strokeWidth="1.5" />
          <polygon points="9,10 15.75,4 22.5,10" fill="#0F2942" />
        </svg>

        {/* Center-left & center-right connected winter elements */}
        <svg className="winter-pine winter-pine-mid-1" viewBox="0 0 60 90">
          <rect x="26.5" y="66" width="7" height="20" rx="1.5" fill="#5C3A21" />
          <polygon points="30,8 10,44 50,44" fill="#164E6E" />
          <polygon points="30,26 6,68 54,68" fill="#0F3A56" />
          <polygon points="30,8 20,26 40,26" fill="#FFFFFF" opacity="0.85" />
        </svg>

        <svg className="winter-lamp winter-lamp-mid" viewBox="0 0 32 72">
          <rect x="14" y="20" width="3.5" height="48" rx="1.5" fill="#0F2942" />
          <rect x="10" y="64" width="11.5" height="4" rx="2" fill="#0F2942" />
          <circle cx="15.75" cy="15" r="9" fill="rgba(251, 191, 36, 0.28)" />
          <rect x="11" y="10" width="9.5" height="11" rx="2" fill="#FDE68A" stroke="#0F2942" strokeWidth="1.5" />
          <polygon points="9,10 15.75,4 22.5,10" fill="#0F2942" />
        </svg>

        <svg className="winter-pine winter-pine-mid-2" viewBox="0 0 60 90">
          <rect x="26.5" y="62" width="7" height="22" rx="1.5" fill="#5C3A21" />
          <polygon points="30,4 8,42 52,42" fill="#0F3A56" />
          <polygon points="30,22 5,64 55,64" fill="#0C2F47" />
          <polygon points="30,4 19,24 41,24" fill="#E6F4FE" opacity="0.9" />
        </svg>

        {/* Right pine tree + waving snowman */}
        <svg className="winter-pine winter-pine-right-1" viewBox="0 0 60 94">
          <rect x="26.5" y="76" width="7" height="16" rx="1.5" fill="#5C3A21" />
          <polygon points="30,4 8,40 52,40" fill="#0F3A56" />
          <polygon points="30,22 5,60 55,60" fill="#0C2F47" />
          <polygon points="30,40 2,78 58,78" fill="#082236" />
          <polygon points="30,4 19,24 41,24" fill="#E6F4FE" opacity="0.9" />
        </svg>

        <svg className="winter-snowman" viewBox="0 0 72 80">
          <circle cx="36" cy="56" r="16" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
          <circle cx="36" cy="34" r="11" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
          <rect x="27" y="21" width="18" height="3" rx="1.5" fill="#0F2942" />
          <rect x="30" y="11" width="12" height="11" rx="2" fill="#0F2942" />
          <rect x="30" y="18" width="12" height="2.5" fill="#38BDF8" />
          <circle cx="32.5" cy="32" r="1.4" fill="#0F2942" />
          <circle cx="39.5" cy="32" r="1.4" fill="#0F2942" />
          <polygon points="36,34 43,36 36,37.5" fill="#F97316" />
          <path d="M27,43 Q36,47 45,43" stroke="#0284C7" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <line className="winter-snowman-arm" x1="22" y1="49" x2="10" y2="39" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="50" y1="49" x2="60" y2="43" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="36" cy="51" r="1.5" fill="#0F2942" />
          <circle cx="36" cy="58" r="1.5" fill="#0F2942" />
        </svg>

        {/* Twinkling ice sparkles */}
        <span className="winter-sparkle winter-sparkle-1" />
        <span className="winter-sparkle winter-sparkle-2" />
        <span className="winter-sparkle winter-sparkle-3" />
        <span className="winter-sparkle winter-sparkle-4" />
        <span className="winter-sparkle winter-sparkle-5" />
        <span className="winter-sparkle winter-sparkle-6" />

        <svg
          className="winter-snow-wave winter-snow-wave-front"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="snowBankGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="65%" stopColor="#E6F4FE" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#CBE7FC" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <path
            fill="url(#snowBankGrad)"
            d="M0,80 C300,32 600,112 900,68 C1140,34 1320,86 1440,72 L1440,120 L0,120 Z"
          />
        </svg>
      </div>
      )}
    </>
  );
}
