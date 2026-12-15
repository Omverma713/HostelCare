import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';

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

/**
 * Design 3: Floating Glass Credit Mini-Card (bottom-right corner on web).
 * Collapsible into a compact pill so it never blocks mobile or dashboard controls.
 */
export function FloatingCreditCard() {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  if (Capacitor.isNativePlatform()) return null;
  if (location.pathname === '/chat' || location.pathname === '/feedback') return null;

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="Show Creator & AI Credits"
        style={{
          position: 'fixed',
          right: '16px',
          bottom: '16px',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '7px 12px',
          borderRadius: '999px',
          border: '1px solid rgba(189, 119, 98, 0.38)',
          background: 'rgba(20, 22, 28, 0.86)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          color: '#f5f5f7',
          fontSize: '0.75rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
        }}
      >
        <span style={{ color: '#BD7762' }}>✦</span>
        <span>Om Verma × Antigravity</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Developer and AI Engineering Credits"
      style={{
        position: 'fixed',
        right: '16px',
        bottom: '16px',
        zIndex: 900,
        width: '250px',
        borderRadius: '16px',
        padding: '12px 13px',
        background: 'rgba(20, 22, 28, 0.88)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: '1px solid rgba(189, 119, 98, 0.32)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
        color: '#f5f5f7',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <span style={{ fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#BD7762' }}>
          Developer &amp; AI Credit
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Minimize credit card"
          title="Minimize"
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(255, 255, 255, 0.08)',
            color: '#c8cdd6',
            fontSize: '12px',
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <a
          href={CREATOR_LINKEDIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '7px 10px',
            borderRadius: '10px',
            background: 'rgba(10, 102, 194, 0.16)',
            border: '1px solid rgba(10, 102, 194, 0.38)',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <span style={{ color: '#60a5fa', display: 'inline-flex' }}><LinkedInGlyph size={14} /></span>
            <span>
              <span style={{ display: 'block', fontSize: '0.62rem', color: '#94a3b8', fontWeight: 500, lineHeight: 1.1 }}>Creator</span>
              Om Verma
            </span>
          </span>
          <span style={{ color: '#93c5fd', fontSize: '0.75rem' }}>↗</span>
        </a>

        <a
          href={ANTIGRAVITY_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '7px 10px',
            borderRadius: '10px',
            background: 'rgba(189, 119, 98, 0.14)',
            border: '1px solid rgba(189, 119, 98, 0.34)',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <span style={{ color: '#f59e0b', display: 'inline-flex' }}><AntigravityGlyph size={14} /></span>
            <span>
              <span style={{ display: 'block', fontSize: '0.62rem', color: '#d6b4a9', fontWeight: 500, lineHeight: 1.1 }}>AI Engineering Partner</span>
              Antigravity
            </span>
          </span>
          <span style={{ color: '#fca58a', fontSize: '0.75rem' }}>↗</span>
        </a>
      </div>
    </aside>
  );
}

/**
 * Design 4: Split Creator & AI Banner (rendered below Login card).
 */
export function SplitCreatorBanner() {
  return (
    <div
      style={{
        marginTop: '18px',
        borderRadius: '16px',
        padding: '14px 16px',
        background: 'rgba(18, 20, 26, 0.92)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22)',
        color: '#f5f5f7',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '14px',
      }}
    >
      <div style={{ flex: '1 1 170px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #0a66c2 0%, #2563eb 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.78rem',
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            OV
          </div>
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, lineHeight: 1.2 }}>Om Verma</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ITER Student • Creator</div>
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
            gap: '6px',
            padding: '7px 11px',
            borderRadius: '9px',
            background: '#0a66c2',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.76rem',
            fontWeight: 600,
          }}
        >
          <LinkedInGlyph size={13} />
          <span>Connect on LinkedIn ↗</span>
        </a>
      </div>

      <div style={{ width: '1px', alignSelf: 'stretch', background: 'rgba(255, 255, 255, 0.1)', minHeight: '56px' }} />

      <div style={{ flex: '1 1 170px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #BD7762 0%, #f59e0b 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AntigravityGlyph size={16} />
          </div>
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, lineHeight: 1.2 }}>Antigravity AI</div>
            <div style={{ fontSize: '0.7rem', color: '#d6b4a9' }}>Co-Engineering Partner</div>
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
            gap: '6px',
            padding: '7px 11px',
            borderRadius: '9px',
            background: '#BD7762',
            color: '#ffffff',
            textDecoration: 'none',
            fontSize: '0.76rem',
            fontWeight: 600,
          }}
        >
          <AntigravityGlyph size={13} />
          <span>Explore Antigravity ↗</span>
        </a>
      </div>
    </div>
  );
}
