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

function getSurfacePalette(isDark) {
  if (isDark) {
    return {
      glassBg: 'linear-gradient(145deg, rgba(26, 28, 36, 0.88) 0%, rgba(16, 18, 24, 0.92) 100%)',
      glassBorder: '1px solid rgba(255, 255, 255, 0.16)',
      glassShadow: '0 16px 38px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
      textPrimary: '#f5f5f7',
      textMuted: '#a1a1aa',
      closeBg: 'rgba(255, 255, 255, 0.08)',
      closeColor: '#d4d4d8',
      arcStroke: 'rgba(189, 119, 98, 0.35)',
    };
  }
  return {
    glassBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.92) 0%, rgba(250, 246, 240, 0.88) 100%)',
    glassBorder: '1px solid rgba(189, 119, 98, 0.25)',
    glassShadow: '0 14px 34px rgba(28, 27, 26, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.98)',
    textPrimary: '#1C1B1A',
    textMuted: '#6b645c',
    closeBg: 'rgba(28, 27, 26, 0.06)',
    closeColor: '#4b4640',
    arcStroke: 'rgba(189, 119, 98, 0.32)',
  };
}

/**
 * Design 1: Radial Orbiting Orb Widget (Bottom-Right Corner).
 * Circular frosted glass orb ("OV ✦") that fans out LinkedIn & Antigravity bubbles along radial arcs.
 */
function RadialOrbitOrb({ palette }) {
  const [open, setOpen] = useState(false);
  const orbRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (orbRef.current && !orbRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={orbRef} className={`hc-orb-root ${open ? 'is-open' : ''}`}>
      {/* Faint radial orbit arcs */}
      <svg className="hc-orb-arcs" viewBox="0 0 170 170" fill="none" aria-hidden="true">
        <path
          d="M 140 28 A 112 112 0 0 0 28 140"
          stroke={palette.arcStroke}
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <path
          d="M 140 58 A 82 82 0 0 0 58 140"
          stroke={palette.arcStroke}
          strokeWidth="1"
          strokeDasharray="3 4"
        />
      </svg>

      {open && (
        <>
          <a
            href={CREATOR_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-orb-bubble pos-top"
            title="Om Verma on LinkedIn"
            style={{
              background: palette.glassBg,
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              border: palette.glassBorder,
              boxShadow: palette.glassShadow,
              color: palette.textPrimary,
            }}
          >
            <span
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                background: '#0a66c2',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <LinkedInGlyph size={12} />
            </span>
            <span>Om Verma</span>
          </a>

          <a
            href={ANTIGRAVITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-orb-bubble pos-left"
            title="Built with Antigravity"
            style={{
              background: palette.glassBg,
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              border: palette.glassBorder,
              boxShadow: palette.glassShadow,
              color: palette.textPrimary,
            }}
          >
            <span
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #BD7762 0%, #f59e0b 100%)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AntigravityGlyph size={12} />
            </span>
            <span>Antigravity</span>
          </a>
        </>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Toggle Creator and AI Credits Orb"
        aria-expanded={open}
        title="Om Verma × Antigravity"
        className="hc-orb-btn"
        style={{
          background: palette.glassBg,
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
          boxShadow: palette.glassShadow,
          color: palette.textPrimary,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontWeight: 800, fontSize: '0.78rem', letterSpacing: '-0.02em' }}>
          <span>OV</span>
          <span className="hc-sparkle-anim" style={{ color: '#BD7762', fontSize: '0.72rem' }}>✦</span>
        </span>
      </button>
    </div>
  );
}

/**
 * Design 4: Top-Center Dynamic Notch / Credit Island.
 * Compact centered notch that expands downward into a frosted drop-card with LinkedIn & Antigravity CTAs.
 */
function DynamicTopNotch({ palette }) {
  const [expanded, setExpanded] = useState(false);
  const notchRef = useRef(null);

  useEffect(() => {
    if (!expanded) return undefined;
    const onDown = (e) => {
      if (notchRef.current && !notchRef.current.contains(e.target)) {
        setExpanded(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  return (
    <div ref={notchRef} className="hc-notch-wrap">
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="hc-notch-pill"
          title="Click to view creator & AI links"
          style={{
            background: palette.glassBg,
            backdropFilter: 'blur(22px) saturate(180%)',
            WebkitBackdropFilter: 'blur(22px) saturate(180%)',
            border: palette.glassBorder,
            boxShadow: palette.glassShadow,
            color: palette.textPrimary,
          }}
        >
          <span className="hc-sparkle-anim" style={{ color: '#BD7762' }}>
            <AntigravityGlyph size={12} />
          </span>
          <span>Crafted by Om Verma • Antigravity</span>
          <span style={{ fontSize: '0.68rem', color: palette.textMuted }}>▾</span>
        </button>
      ) : (
        <div
          className="hc-notch-card"
          style={{
            background: palette.glassBg,
            backdropFilter: 'blur(26px) saturate(190%)',
            WebkitBackdropFilter: 'blur(26px) saturate(190%)',
            border: palette.glassBorder,
            boxShadow: palette.glassShadow,
            color: palette.textPrimary,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '11px', gap: '8px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700 }}>
              <span className="hc-sparkle-anim" style={{ color: '#BD7762' }}>
                <AntigravityGlyph size={12} />
              </span>
              <span>Crafted by Om Verma • Antigravity</span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Collapse credit island"
              style={{
                width: '22px',
                height: '22px',
                borderRadius: '50%',
                border: 'none',
                background: palette.closeBg,
                color: palette.closeColor,
                fontSize: '11px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ✕
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
            <a
              href={CREATOR_LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hc-notch-cta"
              style={{
                background: 'linear-gradient(135deg, #0a66c2 0%, #1d4ed8 100%)',
                color: '#ffffff',
                boxShadow: '0 6px 16px rgba(10, 102, 194, 0.28)',
              }}
            >
              <LinkedInGlyph size={13} />
              <span>Connect on LinkedIn ↗</span>
            </a>

            <a
              href={ANTIGRAVITY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hc-notch-cta"
              style={{
                background: 'linear-gradient(135deg, #BD7762 0%, #c96d51 100%)',
                color: '#ffffff',
                boxShadow: '0 6px 16px rgba(189, 119, 98, 0.28)',
              }}
            >
              <AntigravityGlyph size={13} />
              <span>Built with Antigravity ↗</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Renders both Design 1 (Radial Orbiting Orb) and Design 4 (Top-Center Dynamic Notch) on web.
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const { theme } = useTheme();

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  const palette = getSurfacePalette(theme === 'dark');

  return (
    <>
      <DynamicTopNotch palette={palette} />
      <RadialOrbitOrb palette={palette} />
    </>
  );
}
