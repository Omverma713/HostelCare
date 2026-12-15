import React from 'react';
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

/**
 * Warm Champagne Dual-Chip Floating Credit Pill (bottom-right corner on web).
 * Direct 1-click hyperlinks to Om Verma's LinkedIn & Antigravity.
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const { theme } = useTheme();

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  const isDark = theme === 'dark';

  return (
    <aside
      aria-label="Developer and AI Engineering Credits"
      className={`hc-champagne-pill ${isDark ? 'is-dark' : 'is-light'}`}
    >
      <a
        href={CREATOR_LINKEDIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hc-micro-chip hc-chip-linkedin"
        title="Connect with Om Verma on LinkedIn"
      >
        <LinkedInGlyph size={14} />
        <span>Om Verma</span>
      </a>

      <a
        href={ANTIGRAVITY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hc-micro-chip hc-chip-antigravity"
        title="Built with Antigravity"
      >
        <span className="hc-chip-sparkle">
          <AntigravityGlyph size={13} />
        </span>
        <span>Antigravity</span>
      </a>
    </aside>
  );
}
