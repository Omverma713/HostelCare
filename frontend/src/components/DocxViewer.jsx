import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth/mammoth.browser';

/**
 * Lightweight in-app .docx Word document renderer using mammoth.
 * Renders headings, paragraphs, lists, and tables directly inside the preview modal.
 */
export default function DocxViewer({ blob }) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!blob) return undefined;

    setLoading(true);
    setError('');

    blob
      .arrayBuffer()
      .then((arrayBuffer) => mammoth.convertToHtml({ arrayBuffer }))
      .then((result) => {
        if (!active) return;
        // Defense-in-depth: strip any unexpected script/iframe/inline event handlers
        const safeHtml = String(result?.value || '')
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
          .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '');
        setHtml(safeHtml || '<p>(Empty document)</p>');
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to preview this DOCX file.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [blob]);

  if (loading) {
    return <div className="wa-pdf-status">Rendering Word document...</div>;
  }

  if (error) {
    return (
      <div className="wa-pdf-status" style={{ color: '#f87171', padding: '24px', textAlign: 'center' }}>
        {error}
      </div>
    );
  }

  return (
    <div
      style={{
        flex: 1,
        overflowY: 'auto',
        background: '#ffffff',
        color: '#1e293b',
        padding: '24px 22px',
        lineHeight: 1.65,
        fontSize: '0.95rem',
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      }}
    >
      <style>{`
        .hc-docx-body h1, .hc-docx-body h2, .hc-docx-body h3 { color: #0f172a; margin: 1.1em 0 0.45em; font-weight: 700; line-height: 1.3; }
        .hc-docx-body h1 { font-size: 1.45rem; }
        .hc-docx-body h2 { font-size: 1.2rem; }
        .hc-docx-body h3 { font-size: 1.05rem; }
        .hc-docx-body p { margin: 0 0 0.85em; }
        .hc-docx-body ul, .hc-docx-body ol { margin: 0 0 0.9em; padding-left: 1.4em; }
        .hc-docx-body table { width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 0.88rem; }
        .hc-docx-body td, .hc-docx-body th { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
        .hc-docx-body img { max-width: 100%; height: auto; border-radius: 6px; }
      `}</style>
      <div className="hc-docx-body" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
