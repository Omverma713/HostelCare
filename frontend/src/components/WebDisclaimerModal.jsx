import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  ANTIGRAVITY_URL,
  AntigravityGlyph,
  CREATOR_LINKEDIN_URL,
  LinkedInGlyph,
} from './DeveloperCreditWidgets';

const SESSION_KEY = 'hc_web_disclaimer_dismissed';

/**
 * Design 6: Editorial Warm Linen Signature Card + Unofficial ITER/SOA Disclaimer Modal.
 * Shown on website visits (both logged-out and already logged-in sessions).
 */
export default function WebDisclaimerModal() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (Capacitor.isNativePlatform()) return false;
    try {
      return window.sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const handleClose = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage errors in private browsing modes
    }
  };

  useEffect(() => {
    if (!visible) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  if (!visible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="web-disclaimer-title"
      onClick={handleClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(18, 16, 14, 0.74)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '470px',
          borderRadius: '24px',
          overflow: 'hidden',
          background: 'linear-gradient(180deg, #FDFBF7 0%, #F7F2EA 100%)',
          color: '#1C1B1A',
          border: '1px solid rgba(189, 119, 98, 0.34)',
          boxShadow: '0 32px 72px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            height: '4px',
            background: 'linear-gradient(90deg, #587360 0%, #BD7762 55%, #d99b52 100%)',
          }}
        />

        <div style={{ padding: '24px 24px 22px' }}>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close notice"
            title="Close"
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: '1px solid rgba(28, 27, 26, 0.14)',
              background: 'rgba(28, 27, 26, 0.05)',
              color: '#1C1B1A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '15px',
              lineHeight: 1,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              background: 'rgba(88, 115, 96, 0.12)',
              color: '#46614e',
              border: '1px solid rgba(88, 115, 96, 0.28)',
              marginBottom: '14px',
            }}
          >
            <span>✦</span>
            <span>Unofficial Student Testing Project</span>
          </div>

          <h2
            id="web-disclaimer-title"
            style={{
              margin: '0 0 10px',
              paddingRight: '28px',
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '1.52rem',
              fontWeight: 700,
              lineHeight: 1.22,
              letterSpacing: '-0.01em',
              color: '#1C1B1A',
            }}
          >
            Crafted by an ITER Student
          </h2>

          <p
            style={{
              margin: '0 0 18px',
              fontSize: '0.91rem',
              lineHeight: 1.62,
              color: '#524c45',
            }}
          >
            This website is <strong style={{ color: '#1C1B1A' }}>not an official website of ITER or SOA University</strong>. It is an independent personal project built by a student from ITER strictly for testing and development.
          </p>

          <div
            style={{
              height: '1px',
              background: 'linear-gradient(90deg, rgba(189, 119, 98, 0.25), rgba(88, 115, 96, 0.2), transparent)',
              marginBottom: '16px',
            }}
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <a
              href={CREATOR_LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                padding: '10px 12px',
                borderRadius: '999px',
                background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '0.78rem',
                fontWeight: 600,
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.22)',
                whiteSpace: 'nowrap',
              }}
            >
              <LinkedInGlyph size={14} />
              <span>Om Verma on LinkedIn ↗</span>
            </a>

            <a
              href={ANTIGRAVITY_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                padding: '10px 12px',
                borderRadius: '999px',
                background: 'linear-gradient(135deg, #BD7762 0%, #a85e49 100%)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '0.78rem',
                fontWeight: 600,
                boxShadow: '0 6px 16px rgba(189, 119, 98, 0.3)',
                whiteSpace: 'nowrap',
              }}
            >
              <AntigravityGlyph size={14} />
              <span>Built with Antigravity ↗</span>
            </a>
          </div>

          <button
            type="button"
            onClick={handleClose}
            style={{
              width: '100%',
              padding: '11px 16px',
              borderRadius: '13px',
              border: '1px solid rgba(28, 27, 26, 0.12)',
              background: '#1C1B1A',
              color: '#FAF7F2',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: '0 6px 16px rgba(28, 27, 26, 0.16)',
            }}
          >
            I Understand — Continue
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
