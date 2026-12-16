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
      glassBorder: '1px solid rgba(255, 255, 255, 0.18)',
      glassShadow: '0 16px 38px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
      textPrimary: '#f5f5f7',
      arcStroke: 'rgba(189, 119, 98, 0.4)',
    };
  }
  return {
    glassBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.94) 0%, rgba(250, 246, 240, 0.9) 100%)',
    glassBorder: '1px solid rgba(189, 119, 98, 0.28)',
    glassShadow: '0 14px 34px rgba(28, 27, 26, 0.14), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
    textPrimary: '#1C1B1A',
    arcStroke: 'rgba(189, 119, 98, 0.38)',
  };
}

/**
 * Interactive Polymorphic Radial Orbiting Orb Widget (Bottom-Right Corner).
 * Liquid morphing glass orb ("OV ✦") with 3D magnetic tilt, pulse ripple,
 * and flowing radial orbit arcs that fan out LinkedIn & Antigravity bubbles.
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const orbRef = useRef(null);

  const handleOrbMove = (e) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = ((x / rect.width) - 0.5) * 2;
    const dy = ((y / rect.height) - 0.5) * 2;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    el.style.setProperty('--rx', `${(-dy * 9).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(dx * 9).toFixed(2)}deg`);
  };

  const handleOrbLeave = (e) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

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

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  const palette = getSurfacePalette(theme === 'dark');

  return (
    <div ref={orbRef} className={`hc-orb-root ${open ? 'is-open' : ''}`}>
      {/* Flowing dashed radial orbit arcs */}
      <svg className="hc-orb-arcs" viewBox="0 0 185 185" fill="none" aria-hidden="true">
        <path
          className="hc-orb-arc-path"
          d="M 152 30 A 122 122 0 0 0 30 152"
          stroke={palette.arcStroke}
          strokeWidth="1.3"
          strokeDasharray="4 4"
        />
        <path
          className="hc-orb-arc-path"
          d="M 152 62 A 90 90 0 0 0 62 152"
          stroke={palette.arcStroke}
          strokeWidth="1.1"
          strokeDasharray="3 5"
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
              backdropFilter: 'blur(22px) saturate(190%)',
              WebkitBackdropFilter: 'blur(22px) saturate(190%)',
              border: palette.glassBorder,
              boxShadow: palette.glassShadow,
              color: palette.textPrimary,
            }}
          >
            <span
              style={{
                width: '25px',
                height: '25px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0a66c2 0%, #2563eb 100%)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 3px 10px rgba(10, 102, 194, 0.35)',
              }}
            >
              <LinkedInGlyph size={12} />
            </span>
            <span>Om Verma</span>
            <span className="hc-bubble-arrow">↗</span>
          </a>

          <a
            href={ANTIGRAVITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hc-orb-bubble pos-left"
            title="Built with Antigravity"
            style={{
              background: palette.glassBg,
              backdropFilter: 'blur(22px) saturate(190%)',
              WebkitBackdropFilter: 'blur(22px) saturate(190%)',
              border: palette.glassBorder,
              boxShadow: palette.glassShadow,
              color: palette.textPrimary,
            }}
          >
            <span
              style={{
                width: '25px',
                height: '25px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #BD7762 0%, #f59e0b 100%)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 3px 10px rgba(245, 158, 11, 0.32)',
              }}
            >
              <AntigravityGlyph size={12} />
            </span>
            <span>Antigravity</span>
            <span className="hc-bubble-arrow">↗</span>
          </a>
        </>
      )}

      <span className="hc-orb-ripple" aria-hidden="true" />

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onMouseMove={handleOrbMove}
        onMouseLeave={handleOrbLeave}
        aria-label="Toggle Creator and AI Credits Orb"
        aria-expanded={open}
        title="Om Verma × Antigravity"
        className="hc-orb-btn"
        style={{
          background: palette.glassBg,
          backdropFilter: 'blur(24px) saturate(190%)',
          WebkitBackdropFilter: 'blur(24px) saturate(190%)',
          boxShadow: palette.glassShadow,
          color: palette.textPrimary,
        }}
      >
        <span className="hc-orb-icon-wrap" style={{ fontWeight: 800, fontSize: '0.8rem', letterSpacing: '-0.02em' }}>
          {open ? (
            <span style={{ fontSize: '0.92rem', lineHeight: 1 }}>✕</span>
          ) : (
            <>
              <span>OV</span>
              <span className="hc-sparkle-anim" style={{ color: '#BD7762', fontSize: '0.74rem' }}>✦</span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}
