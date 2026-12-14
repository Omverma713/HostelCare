import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';

const SESSION_KEY = 'hc_web_disclaimer_dismissed';

/**
 * Unofficial student-project disclaimer popup shown on website visits
 * (both logged-out and already logged-in sessions).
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
        background: 'rgba(10, 12, 18, 0.72)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '440px',
          borderRadius: '18px',
          padding: '24px 22px 20px',
          background: 'var(--bg-secondary, #181a20)',
          color: 'var(--text-primary, #f5f5f7)',
          border: '1px solid var(--border-color, rgba(255, 255, 255, 0.14))',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          fontFamily: 'inherit',
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close notice"
          title="Close"
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid var(--border-color, rgba(255, 255, 255, 0.16))',
            background: 'rgba(255, 255, 255, 0.08)',
            color: 'var(--text-primary, #f5f5f7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '18px',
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
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            background: 'rgba(245, 158, 11, 0.16)',
            color: '#f59e0b',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            marginBottom: '12px',
          }}
        >
          <span>⚠️</span>
          <span>Disclaimer Notice</span>
        </div>

        <h2
          id="web-disclaimer-title"
          style={{
            margin: '0 0 10px',
            paddingRight: '28px',
            fontSize: '1.15rem',
            fontWeight: 700,
            lineHeight: 1.3,
          }}
        >
          Not an Official ITER / SOA Website
        </h2>

        <p
          style={{
            margin: '0 0 18px',
            fontSize: '0.92rem',
            lineHeight: 1.55,
            color: 'var(--text-secondary, #b8bec9)',
          }}
        >
          This website is <strong style={{ color: 'var(--text-primary, #ffffff)' }}>not affiliated with or operated by ITER or SOA University</strong>. It is an independent project created by a student from ITER strictly for testing and development purposes.
        </p>

        <button
          type="button"
          onClick={handleClose}
          style={{
            width: '100%',
            padding: '10px 16px',
            borderRadius: '10px',
            border: 'none',
            background: 'var(--primary, #d97757)',
            color: '#ffffff',
            fontSize: '0.92rem',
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
