import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useTheme } from '../hooks/ThemeContext';
import './DeveloperCreditWidgets.css';

export const CREATOR_LINKEDIN_URL = 'https://www.linkedin.com/in/om-verma-a4a098256/';
export const ANTIGRAVITY_URL = 'https://antigravity.google';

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
      textMuted: '#94a3b8',
      textWarmMuted: '#e2b8a8',
      headerLabel: '#e29578',
      closeBg: 'rgba(255, 255, 255, 0.08)',
      closeBorder: '1px solid rgba(255, 255, 255, 0.14)',
      closeColor: '#cbd5e1',
      divider: 'linear-gradient(to bottom, transparent, rgba(255, 255, 255, 0.18), transparent)',
      liRowBg: 'linear-gradient(135deg, rgba(10, 102, 194, 0.22), rgba(37, 99, 235, 0.1))',
      liRowBorder: '1px solid rgba(59, 130, 246, 0.35)',
      liLabel: '#93c5fd',
      agRowBg: 'linear-gradient(135deg, rgba(189, 119, 98, 0.22), rgba(245, 158, 11, 0.1))',
      agRowBorder: '1px solid rgba(245, 158, 11, 0.32)',
      agLabel: '#fcd34d',
      agArrow: '#fdba74',
    };
  }
  return {
    cardBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.62) 0%, rgba(246, 248, 252, 0.42) 55%, rgba(255, 245, 238, 0.48) 100%)',
    cardBorder: '1px solid rgba(255, 255, 255, 0.86)',
    cardShadow: '0 20px 44px rgba(28, 27, 26, 0.13), 0 0 0 1px rgba(189, 119, 98, 0.14), inset 0 1.5px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(189, 119, 98, 0.1)',
    textPrimary: '#1C1B1A',
    textMuted: '#5b564f',
    textWarmMuted: '#7c5346',
    headerLabel: '#a45742',
    closeBg: 'rgba(255, 255, 255, 0.65)',
    closeBorder: '1px solid rgba(28, 27, 26, 0.12)',
    closeColor: '#4b4640',
    divider: 'linear-gradient(to bottom, transparent, rgba(28, 27, 26, 0.14), transparent)',
    liRowBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.72), rgba(219, 234, 254, 0.42))',
    liRowBorder: '1px solid rgba(147, 197, 253, 0.55)',
    liLabel: '#0a66c2',
    agRowBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.72), rgba(254, 215, 170, 0.36))',
    agRowBorder: '1px solid rgba(251, 146, 60, 0.38)',
    agLabel: '#a45742',
    agArrow: '#a45742',
  };
}

/**
 * Design 3: Floating Glass Credit Mini-Card (bottom-right corner on web).
 * Adapts cleanly to both Light (frosted cream glass) and Dark (frosted obsidian glass).
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const { theme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const cardRef = useRef(null);

  const handlePointerMove = (e) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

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
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        onMouseMove={handlePointerMove}
        title="Click to view Om Verma & Antigravity links"
        className="hc-credit-pill"
        style={{
          position: 'fixed',
          right: '20px',
          bottom: '26px',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 15px',
          borderRadius: '999px',
          border: isDark ? p.cardBorder : '1px solid rgba(189, 119, 98, 0.28)',
          background: isDark
            ? p.cardBg
            : 'linear-gradient(135deg, rgba(255, 255, 255, 0.88) 0%, rgba(250, 246, 240, 0.82) 100%)',
          backdropFilter: 'blur(24px) saturate(200%)',
          WebkitBackdropFilter: 'blur(24px) saturate(200%)',
          color: p.textPrimary,
          fontSize: '0.75rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: isDark
            ? p.cardShadow
            : '0 10px 26px rgba(28, 27, 26, 0.1), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
        }}
      >
        <span className="hc-credit-sparkle" style={{ color: '#d97757' }}><AntigravityGlyph size={12} /></span>
        <span>Om Verma × Antigravity</span>
        <span className="hc-credit-chevron" style={{ fontSize: '0.68rem' }}>▴</span>
      </button>
    );
  }

  return (
    <aside
      ref={cardRef}
      aria-label="Developer and AI Engineering Credits"
      onMouseMove={handlePointerMove}
      className="hc-credit-card"
      style={{
        position: 'fixed',
        right: '20px',
        bottom: '26px',
        zIndex: 900,
        width: '264px',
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <span style={{ fontSize: '0.64rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: p.headerLabel }}>
          ✦ Developer &amp; AI Credit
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
          }}
        >
          ✕
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <a
          href={CREATOR_LINKEDIN_URL}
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
    </aside>
  );
}
