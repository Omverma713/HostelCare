import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useTheme } from '../hooks/ThemeContext';

export const CREATOR_LINKEDIN_URL = 'https://www.linkedin.com/in/om-verma-713b19280/';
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
    cardBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.82) 0%, rgba(250, 247, 242, 0.72) 100%)',
    cardBorder: '1px solid rgba(189, 119, 98, 0.26)',
    cardShadow: '0 18px 42px rgba(28, 27, 26, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
    textPrimary: '#1C1B1A',
    textMuted: '#5b564f',
    textWarmMuted: '#7c5346',
    headerLabel: '#a45742',
    closeBg: 'rgba(28, 27, 26, 0.06)',
    closeBorder: '1px solid rgba(28, 27, 26, 0.14)',
    closeColor: '#4b4640',
    divider: 'linear-gradient(to bottom, transparent, rgba(28, 27, 26, 0.14), transparent)',
    liRowBg: 'linear-gradient(135deg, rgba(10, 102, 194, 0.08), rgba(37, 99, 235, 0.04))',
    liRowBorder: '1px solid rgba(10, 102, 194, 0.22)',
    liLabel: '#0a66c2',
    agRowBg: 'linear-gradient(135deg, rgba(189, 119, 98, 0.12), rgba(245, 158, 11, 0.06))',
    agRowBorder: '1px solid rgba(189, 119, 98, 0.28)',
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

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  const p = getGlassPalette(theme === 'dark');

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="Show Developer & AI Credits"
        style={{
          position: 'fixed',
          right: '18px',
          bottom: '18px',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          padding: '8px 14px',
          borderRadius: '999px',
          border: p.cardBorder,
          background: p.cardBg,
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          color: p.textPrimary,
          fontSize: '0.74rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: p.cardShadow,
        }}
      >
        <span style={{ color: '#d97757', display: 'inline-flex' }}><AntigravityGlyph size={12} /></span>
        <span>Om Verma × Antigravity</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Developer and AI Engineering Credits"
      style={{
        position: 'fixed',
        right: '18px',
        bottom: '18px',
        zIndex: 900,
        width: '264px',
        borderRadius: '20px',
        padding: '13px 14px',
        background: p.cardBg,
        backdropFilter: 'blur(24px) saturate(180%)',
        WebkitBackdropFilter: 'blur(24px) saturate(180%)',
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
          <span style={{ color: p.liLabel, fontSize: '0.82rem', fontWeight: 700 }}>↗</span>
        </a>

        <a
          href={ANTIGRAVITY_URL}
          target="_blank"
          rel="noopener noreferrer"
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
          <span style={{ color: p.agArrow, fontSize: '0.82rem', fontWeight: 700 }}>↗</span>
        </a>
      </div>
    </aside>
  );
}

/**
 * Design 4: Split Creator & AI Banner (always side-by-side 2-column layout below Login card).
 * Adapts cleanly to both Light and Dark themes.
 */
export function SplitCreatorBanner() {
  const { theme } = useTheme();
  const p = getGlassPalette(theme === 'dark');

  return (
    <div
      style={{
        marginTop: '16px',
        borderRadius: '18px',
        padding: '13px 14px',
        background: p.cardBg,
        backdropFilter: 'blur(22px) saturate(180%)',
        WebkitBackdropFilter: 'blur(22px) saturate(180%)',
        border: p.cardBorder,
        boxShadow: p.cardShadow,
        color: p.textPrimary,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 1px minmax(0, 1fr)',
        alignItems: 'stretch',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '9px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #0a66c2 0%, #3b82f6 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.7rem',
              fontWeight: 800,
              flexShrink: 0,
              boxShadow: '0 3px 10px rgba(37, 99, 235, 0.35)',
            }}
          >
            OV
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Om Verma
            </div>
            <div style={{ fontSize: '0.64rem', color: p.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              ITER Student
            </div>
          </div>
        </div>
        <a
          href={CREATOR_LINKEDIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            padding: '7px 8px',
            borderRadius: '9px',
            background: 'linear-gradient(135deg, #0a66c2 0%, #1d4ed8 100%)',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.71rem',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 12px rgba(10, 102, 194, 0.3)',
          }}
        >
          <LinkedInGlyph size={12} />
          <span>LinkedIn ↗</span>
        </a>
      </div>

      <div style={{ width: '1px', background: p.divider }} />

      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '9px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #BD7762 0%, #f59e0b 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 3px 10px rgba(245, 158, 11, 0.32)',
            }}
          >
            <AntigravityGlyph size={14} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Antigravity
            </div>
            <div style={{ fontSize: '0.64rem', color: p.textWarmMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              AI Partner
            </div>
          </div>
        </div>
        <a
          href={ANTIGRAVITY_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            padding: '7px 8px',
            borderRadius: '9px',
            background: 'linear-gradient(135deg, #BD7762 0%, #c26d53 100%)',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.71rem',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 12px rgba(189, 119, 98, 0.28)',
          }}
        >
          <AntigravityGlyph size={12} />
          <span>Antigravity ↗</span>
        </a>
      </div>
    </div>
  );
}
