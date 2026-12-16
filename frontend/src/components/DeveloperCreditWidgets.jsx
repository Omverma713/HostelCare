import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useTheme } from '../hooks/ThemeContext';
import './DeveloperCreditWidgets.css';

export const CREATOR_LINKEDIN_URL = 'https://www.linkedin.com/in/om-verma-a4a098256/';
export const ANTIGRAVITY_URL = 'https://antigravity.google';

const ROTATING_TAGLINES = [
  '✦ Crafted at ITER • Bhubaneswar',
  '✦ Co-engineered with Antigravity',
  '✦ Student Testing Portal • Live',
];

export function LinkedInGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

export function AntigravityGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
    </svg>
  );
}

function getGlassPalette(isDark) {
  if (isDark) {
    return {
      cardBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.13) 0%, rgba(255, 255, 255, 0.04) 45%, rgba(189, 119, 98, 0.12) 100%), rgba(18, 20, 28, 0.56)',
      cardBorder: '1px solid rgba(255, 255, 255, 0.2)',
      cardShadow: '0 20px 48px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
      textPrimary: '#f5f5f7',
      headerLabel: '#e29578',
      closeBg: 'rgba(255, 255, 255, 0.08)',
      closeBorder: '1px solid rgba(255, 255, 255, 0.14)',
      closeColor: '#cbd5e1',
      liRowBg: 'linear-gradient(135deg, rgba(10, 102, 194, 0.22), rgba(37, 99, 235, 0.1))',
      liRowBorder: '1px solid rgba(59, 130, 246, 0.35)',
      liLabel: '#93c5fd',
      agRowBg: 'linear-gradient(135deg, rgba(189, 119, 98, 0.22), rgba(245, 158, 11, 0.1))',
      agRowBorder: '1px solid rgba(245, 158, 11, 0.32)',
      agLabel: '#fcd34d',
      agArrow: '#fdba74',
      subtlePillBg: 'rgba(255, 255, 255, 0.08)',
      subtlePillBorder: '1px solid rgba(255, 255, 255, 0.14)',
    };
  }
  return {
    cardBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0%, rgba(248, 245, 240, 0.56) 55%, rgba(255, 246, 240, 0.62) 100%)',
    cardBorder: '1px solid rgba(255, 255, 255, 0.88)',
    cardShadow: '0 20px 44px rgba(28, 27, 26, 0.13), 0 0 0 1px rgba(189, 119, 98, 0.16), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
    textPrimary: '#1C1B1A',
    headerLabel: '#a45742',
    closeBg: 'rgba(255, 255, 255, 0.72)',
    closeBorder: '1px solid rgba(28, 27, 26, 0.12)',
    closeColor: '#4b4640',
    liRowBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.78), rgba(219, 234, 254, 0.45))',
    liRowBorder: '1px solid rgba(147, 197, 253, 0.55)',
    liLabel: '#0a66c2',
    agRowBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.78), rgba(254, 215, 170, 0.38))',
    agRowBorder: '1px solid rgba(251, 146, 60, 0.38)',
    agLabel: '#a45742',
    agArrow: '#a45742',
    subtlePillBg: 'rgba(255, 255, 255, 0.75)',
    subtlePillBorder: '1px solid rgba(28, 27, 26, 0.12)',
  };
}

/**
 * Interactive Frosted Glass Credit Widget (bottom-right corner on web).
 * Features: 3D magnetic tilt + cursor spotlight, hover-to-peek quick links,
 * 1-click Copy LinkedIn + Kudos reaction, and rotating status tagline.
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const { theme } = useTheme();
  const [collapsed, setCollapsed] = useState(true);
  const [taglineIdx, setTaglineIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [kudosPopKey, setKudosPopKey] = useState(0);
  const [kudosGiven, setKudosGiven] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('hc_kudos_given') === '1';
    } catch {
      return false;
    }
  });
  const cardRef = useRef(null);

  const handlePointerMove = (e) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = ((x / rect.width) - 0.5) * 2;
    const dy = ((y / rect.height) - 0.5) * 2;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    el.style.setProperty('--rx', `${(-dy * 4.5).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(dx * 5.5).toFixed(2)}deg`);
  };

  const handlePointerLeave = (e) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const handleCopyLinkedIn = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(CREATOR_LINKEDIN_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  };

  const handleKudos = () => {
    setKudosGiven(true);
    setKudosPopKey((k) => k + 1);
    try {
      window.localStorage.setItem('hc_kudos_given', '1');
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (collapsed) return undefined;
    const timer = setInterval(() => {
      setTaglineIdx((prev) => (prev + 1) % ROTATING_TAGLINES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [collapsed]);

  useEffect(() => {
    if (collapsed) return undefined;
    const onPointerDown = (e) => {
      if (cardRef.current && !cardRef.current.contains(e.target)) {
        setCollapsed(true);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCollapsed(true);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [collapsed]);

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  const isDark = theme === 'dark';
  const p = getGlassPalette(isDark);

  if (collapsed) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setCollapsed(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setCollapsed(false);
          }
        }}
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
        title="Click to expand Developer & AI Credits"
        className="hc-credit-pill"
        style={{
          position: 'fixed',
          right: '20px',
          bottom: '26px',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 13px 6px 7px',
          borderRadius: '999px',
          border: isDark ? p.cardBorder : '1px solid rgba(28, 27, 26, 0.14)',
          background: isDark
            ? p.cardBg
            : 'linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(252, 250, 246, 0.95) 100%)',
          backdropFilter: 'blur(24px) saturate(200%)',
          WebkitBackdropFilter: 'blur(24px) saturate(200%)',
          color: p.textPrimary,
          fontSize: '0.75rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: isDark
            ? p.cardShadow
            : '0 14px 32px rgba(28, 27, 26, 0.14), 0 4px 10px rgba(28, 27, 26, 0.06), inset 0 1.5px 0 rgba(255, 255, 255, 1)',
        }}
      >
        <span
          style={{
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #0a66c2 0%, #2563eb 100%)',
            color: '#ffffff',
            fontSize: '0.6rem',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 2px 8px rgba(10, 102, 194, 0.35)',
          }}
        >
          OV
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <span>Om Verma</span>
          <span style={{ opacity: 0.45 }}>×</span>
          <span className="hc-credit-sparkle" style={{ color: '#d97757' }}><AntigravityGlyph size={12} /></span>
          <span>Antigravity</span>
        </span>

        {/* Feature 3: Hover-to-Peek quick links */}
        <span className="hc-pill-quick-links" onClick={(e) => e.stopPropagation()}>
          <a
            href={CREATOR_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-pill-mini-btn"
            title="Open Om Verma's LinkedIn"
            style={{ background: '#0a66c2', color: '#ffffff' }}
          >
            <LinkedInGlyph size={11} />
          </a>
          <a
            href={ANTIGRAVITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-pill-mini-btn"
            title="Open Antigravity"
            style={{ background: 'linear-gradient(135deg, #BD7762, #f59e0b)', color: '#ffffff' }}
          >
            <AntigravityGlyph size={11} />
          </a>
        </span>

        <span className="hc-credit-chevron" style={{ fontSize: '0.68rem' }}>▴</span>
      </div>
    );
  }

  return (
    <aside
      ref={cardRef}
      aria-label="Developer and AI Engineering Credits"
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="hc-credit-card"
      style={{
        position: 'fixed',
        right: '20px',
        bottom: '26px',
        zIndex: 900,
        width: '274px',
        borderRadius: '20px',
        padding: '13px 14px',
        background: p.cardBg,
        backdropFilter: 'blur(28px) saturate(200%) brightness(1.04)',
        WebkitBackdropFilter: 'blur(28px) saturate(200%) brightness(1.04)',
        border: p.cardBorder,
        boxShadow: p.cardShadow,
        color: p.textPrimary,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px' }}>
        <span
          key={taglineIdx}
          className="hc-tagline-slide"
          style={{ fontSize: '0.63rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: p.headerLabel }}
        >
          {ROTATING_TAGLINES[taglineIdx]}
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Minimize credit card"
          title="Minimize"
          style={{
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            border: p.closeBorder,
            background: p.closeBg,
            color: p.closeColor,
            fontSize: '11px',
            lineHeight: 1,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          ✕
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '6px' }}>
          <a
            href={CREATOR_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-credit-row"
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 10px',
              borderRadius: '12px',
              background: p.liRowBg,
              border: p.liRowBorder,
              color: p.textPrimary,
              textDecoration: 'none',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px' }}>
              <span
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: '#0a66c2',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(10, 102, 194, 0.35)',
                }}
              >
                <LinkedInGlyph size={14} />
              </span>
              <span>
                <span style={{ display: 'block', fontSize: '0.62rem', color: p.liLabel, fontWeight: 700, lineHeight: 1.15 }}>Creator</span>
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Om Verma</span>
              </span>
            </span>
            <span className="hc-credit-arrow" style={{ color: p.liLabel, fontSize: '0.82rem', fontWeight: 700 }}>↗</span>
          </a>

          {/* Feature 4a: 1-Click Copy LinkedIn */}
          <button
            type="button"
            onClick={handleCopyLinkedIn}
            title={copied ? 'Copied LinkedIn URL!' : 'Copy LinkedIn URL'}
            className="hc-copy-btn"
            style={{
              padding: '0 9px',
              borderRadius: '12px',
              background: copied ? 'rgba(16, 185, 129, 0.16)' : p.subtlePillBg,
              border: copied ? '1px solid rgba(16, 185, 129, 0.4)' : p.subtlePillBorder,
              color: copied ? '#059669' : p.textPrimary,
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            {copied ? '✓' : '📋'}
          </button>
        </div>

        <a
          href={ANTIGRAVITY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hc-credit-row"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '8px 11px',
            borderRadius: '12px',
            background: p.agRowBg,
            border: p.agRowBorder,
            color: p.textPrimary,
            textDecoration: 'none',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px' }}>
            <span
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #BD7762 0%, #f59e0b 100%)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(245, 158, 11, 0.32)',
              }}
            >
              <AntigravityGlyph size={14} />
            </span>
            <span>
              <span style={{ display: 'block', fontSize: '0.62rem', color: p.agLabel, fontWeight: 700, lineHeight: 1.15 }}>AI Engineering Partner</span>
              <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Antigravity</span>
            </span>
          </span>
          <span className="hc-credit-arrow" style={{ color: p.agArrow, fontSize: '0.82rem', fontWeight: 700 }}>↗</span>
        </a>
      </div>

      {/* Feature 4b: Mini Kudos / Appreciation Button */}
      <div style={{ position: 'relative', marginTop: '9px', display: 'flex', justifyContent: 'flex-end' }}>
        {kudosPopKey > 0 && (
          <span key={kudosPopKey} className="hc-kudos-pop">
            +1 ✦ Thanks!
          </span>
        )}
        <button
          type="button"
          onClick={handleKudos}
          className="hc-kudos-btn"
          style={{
            width: '100%',
            padding: '6px 10px',
            borderRadius: '10px',
            background: kudosGiven ? 'rgba(189, 119, 98, 0.16)' : p.subtlePillBg,
            border: kudosGiven ? '1px solid rgba(189, 119, 98, 0.4)' : p.subtlePillBorder,
            color: kudosGiven ? p.headerLabel : p.textPrimary,
            fontSize: '0.72rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          <span>{kudosGiven ? '❤️' : '👏'}</span>
          <span>{kudosGiven ? 'Appreciated!' : 'Send Kudos'}</span>
        </button>
      </div>
    </aside>
  );
}
