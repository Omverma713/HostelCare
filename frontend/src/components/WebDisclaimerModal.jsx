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
        background: 'rgba(18, 16, 14, 0.72)',
        backdropFilter: 'blur(7px)',
        WebkitBackdropFilter: 'blur(7px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '460px',
          borderRadius: '22px',
          padding: '28px 24px 22px',
          background: '#FAF7F2',
          color: '#1C1B1A',
          border: '1px solid rgba(189, 119, 98, 0.28)',
          boxShadow: '0 28px 64px rgba(0, 0, 0, 0.36)',
          fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close notice"
          title="Close"
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid rgba(28, 27, 26, 0.14)',
            background: 'rgba(28, 27, 26, 0.06)',
            color: '#1C1B1A',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '16px',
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
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.07em',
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
            fontSize: '1.42rem',
            fontWeight: 700,
            lineHeight: 1.25,
            color: '#1C1B1A',
          }}
        >
          Crafted by an ITER Student
        </h2>

        <p
          style={{
            margin: '0 0 18px',
            fontSize: '0.91rem',
            lineHeight: 1.6,
            color: '#4f4a44',
          }}
        >
          This website is <strong style={{ color: '#1C1B1A' }}>not an official website of ITER or SOA University</strong>. It is an independent personal project created by a student from ITER strictly for learning, testing, and development.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '16px',
          }}
        >
          <a
            href={CREATOR_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              flex: '1 1 180px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              padding: '9px 14px',
              borderRadius: '999px',
              background: '#1e293b',
              color: '#ffffff',
              textDecoration: 'none',
              fontSize: '0.8rem',
              fontWeight: 600,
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
              flex: '1 1 180px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              padding: '9px 14px',
              borderRadius: '999px',
              background: '#BD7762',
              color: '#ffffff',
              textDecoration: 'none',
              fontSize: '0.8rem',
              fontWeight: 600,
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
            borderRadius: '12px',
            border: '1px solid rgba(28, 27, 26, 0.12)',
            background: '#1C1B1A',
            color: '#FAF7F2',
            fontSize: '0.9rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          I Understand — Continue
        </button>
      </div>
    </div>,
    document.body
  );
}
