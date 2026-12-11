import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export default function PdfCanvasViewer({ blob }) {
  const containerRef = useRef(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let pdfDoc = null;

    async function renderPdf() {
      if (!blob || !containerRef.current) return;
      setLoading(true);
      setError('');
      try {
        const buffer = await blob.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        setNumPages(pdfDoc.numPages);
        const container = containerRef.current;
        container.innerHTML = '';

        const availWidth = Math.max(280, (container.clientWidth || window.innerWidth) - 24);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const unscaledVp = page.getViewport({ scale: 1 });
          const fitScale = (availWidth / unscaledVp.width) * scale;
          const viewport = page.getViewport({ scale: fitScale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'wa-pdf-page-canvas';

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            container.appendChild(canvas);
            await page.render({ canvasContext: ctx, viewport }).promise;
          }
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Unable to render PDF');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
      if (pdfDoc && typeof pdfDoc.destroy === 'function') {
        pdfDoc.destroy().catch(() => {});
      }
    };
  }, [blob, scale]);

  return (
    <div className="wa-pdf-viewer-wrap">
      <div className="wa-pdf-toolbar">
        <span className="wa-pdf-pages">
          {numPages > 0 ? `${numPages} page${numPages > 1 ? 's' : ''}` : 'Loading PDF...'}
        </span>
        <div className="wa-pdf-zoom-group">
          <button
            type="button"
            className="wa-preview-btn"
            onClick={() => setScale((s) => Math.max(0.75, +(s - 0.2).toFixed(2)))}
          >
            −
          </button>
          <span className="wa-pdf-zoom-lbl">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="wa-preview-btn"
            onClick={() => setScale((s) => Math.min(2.2, +(s + 0.2).toFixed(2)))}
          >
            +
          </button>
        </div>
      </div>

      {loading && (
        <div className="wa-pdf-status">Rendering PDF pages...</div>
      )}
      {error && (
        <div className="wa-pdf-status error">{error}</div>
      )}
      <div ref={containerRef} className="wa-pdf-pages-scroll" />
    </div>
  );
}
