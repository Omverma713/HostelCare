import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import {
  getAttachmentLocal,
  downloadAndDecryptAttachment,
  openOrSaveAttachment,
  getExtensionBadgeMeta,
  inferMimeType,
  captureVideoThumbnail,
} from '../utils/chatAttachmentStore';

const PdfCanvasViewer = lazy(() => import('./PdfCanvasViewer'));
const DocxViewer = lazy(() => import('./DocxViewer'));

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i >= 2 ? 1 : 0))} ${sizes[i]}`;
}

function formatDuration(secs) {
  if (!Number.isFinite(secs) || secs <= 0) return '';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function isVideoAttachment(attachment) {
  if (!attachment) return false;
  const mime = String(attachment.mimeType || '').toLowerCase();
  const ext = String(attachment.fileExt || attachment.fileName?.split('.').pop() || '').toUpperCase();
  return mime.startsWith('video/') || ['MP4', 'WEBM', 'MOV', 'MKV'].includes(ext);
}

export default function WhatsAppAttachmentCard({
  attachment,
  ticketId,
  e2eeSalt,
  isMine,
  isPendingUpload = false,
  uploadProgress = 0,
  uploadSpeedMbps = 0,
}) {
  const [localRecord, setLocalRecord] = useState(null);
  const [objectUrl, setObjectUrl] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadSpeedMbps, setDownloadSpeedMbps] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [videoDuration, setVideoDuration] = useState('');
  const [posterUrl, setPosterUrl] = useState(attachment?.thumb || '');
  const [previewModal, setPreviewModal] = useState(null); // { kind: 'text'|'pdf', content: string, url: string }
  const abortRef = useRef(null);
  const videoRef = useRef(null);

  const fileId = attachment?.fileId || '';
  const fileName = attachment?.fileName || 'Attachment';
  const fileExt = (attachment?.fileExt || fileName.split('.').pop() || '').toUpperCase();
  const mimeType = attachment?.mimeType || '';
  const fileSize = attachment?.fileSize || 0;
  const badge = getExtensionBadgeMeta(fileExt);

  const isVideo = isVideoAttachment(attachment);
  const isAudio =
    mimeType.startsWith('audio/') || ['MP3', 'WAV', 'OGG', 'M4A'].includes(fileExt);
  const isPdf = mimeType === 'application/pdf' || fileExt === 'PDF';
  const isDocx =
    fileExt === 'DOCX' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isImageDoc =
    mimeType.startsWith('image/') ||
    ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG'].includes(fileExt);
  const isTextLike = [
    'TXT', 'MD', 'JSON', 'CSV', 'LOG', 'PY', 'JS', 'JSX', 'TS', 'TSX', 'HTML', 'CSS', 'XML', 'YML', 'YAML', 'C', 'CPP', 'JAVA', 'SH', 'SQL', 'ENV',
  ].includes(fileExt);

  useEffect(() => {
    let active = true;
    if (!fileId) return undefined;
    getAttachmentLocal(fileId).then((rec) => {
      if (!active || !rec?.blob) return;
      const resolvedMime = inferMimeType(fileExt, mimeType || rec.blob.type);
      const fixedBlob =
        rec.blob.type && rec.blob.type !== 'application/octet-stream'
          ? rec.blob
          : new Blob([rec.blob], { type: resolvedMime });
      setLocalRecord({ ...rec, blob: fixedBlob, mimeType: resolvedMime });
      if (isVideo || isAudio) {
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(fixedBlob);
        });
      }
      if (isVideo && !attachment?.thumb) {
        captureVideoThumbnail(fixedBlob).then((captured) => {
          if (active && captured) setPosterUrl(captured);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [fileId, isVideo, isAudio]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const openLocalRecord = async (rec) => {
    if (!rec?.blob) return;
    const hasNativeBridge = Boolean(window?.Capacitor?.Plugins?.FileBridgePlugin?.beginWrite);

    if (isTextLike && rec.blob.size <= 2 * 1024 * 1024) {
      const text = await rec.blob.text();
      setPreviewModal({ kind: 'text', content: text });
      return;
    }

    // Open PDFs directly inside app via PdfCanvasViewer on BOTH mobile & web
    if (isPdf) {
      setPreviewModal({ kind: 'pdf', blob: rec.blob });
      return;
    }

    // Open Word (.docx) directly inside app on BOTH mobile & web
    if (isDocx) {
      setPreviewModal({ kind: 'docx', blob: rec.blob });
      return;
    }

    // Open image documents directly inside app
    if (isImageDoc) {
      const imgUrl = URL.createObjectURL(rec.blob);
      setPreviewModal({ kind: 'image', url: imgUrl });
      return;
    }

    const isCapacitorNative = Boolean(window?.Capacitor?.isNativePlatform?.());
    const res = await openOrSaveAttachment(rec);
    if (isCapacitorNative && !hasNativeBridge && res?.method === 'browser') {
      setErrorMsg('Saved in app cache. Install latest APK to save/open in phone apps.');
    }
    // On desktop/web or if OS cannot open inline, also show a clean Save/Open card
    if (!isCapacitorNative) {
      setPreviewModal({ kind: 'binary', blob: rec.blob });
    }
  };

  const handleDownload = async () => {
    if (downloading || isPendingUpload) return;
    if (localRecord) {
      if (isVideo && videoRef.current) {
        videoRef.current.muted = false;
        videoRef.current.volume = 1;
        setIsPlayingVideo(true);
        videoRef.current.play().catch(() => {});
        return;
      }
      await openLocalRecord(localRecord);
      return;
    }
    setErrorMsg('');
    setDownloading(true);
    setProgress(4);
    setDownloadSpeedMbps(0);
    try {
      const rec = await downloadAndDecryptAttachment({
        fileId,
        fileIv: attachment?.fileIv || '',
        fileName,
        fileExt,
        mimeType,
        fileSize,
        ticketId,
        e2eeSalt,
        isMine,
        onProgress: (info) => {
          if (typeof info === 'number') {
            setProgress(info);
          } else if (info && typeof info === 'object') {
            setProgress(info.pct || 0);
            setDownloadSpeedMbps(info.mbps || 0);
          }
        },
        abortCtrlRef: abortRef,
      });
      setLocalRecord(rec);
      if ((isVideo || isAudio) && rec?.blob) {
        setObjectUrl(URL.createObjectURL(rec.blob));
        if (isVideo && !posterUrl) {
          captureVideoThumbnail(rec.blob).then((captured) => {
            if (captured) setPosterUrl(captured);
          });
        }
      }
    } catch (err) {
      if (err?.message !== 'Download cancelled') {
        setErrorMsg(err?.message || 'Download failed');
      }
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleCancel = (e) => {
    e.stopPropagation();
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setDownloading(false);
    setProgress(0);
  };

  const activePct = isPendingUpload ? uploadProgress : downloading ? progress : 0;
  const circumference = 100.53;
  const dashOffset = circumference - (circumference * Math.max(4, Math.min(100, activePct))) / 100;

  // ─── WHATSAPP-EXACT EDGE-TO-EDGE VIDEO BUBBLE ───────────────────────────────
  if (isVideo) {
    return (
      <div className="wa-video-bubble" onClick={handleDownload}>
        {localRecord && objectUrl ? (
          <>
            <video
              ref={videoRef}
              src={objectUrl}
              poster={posterUrl || undefined}
              controls={isPlayingVideo}
              muted={false}
              playsInline
              preload="metadata"
              className={isPlayingVideo ? 'wa-video-player' : 'wa-video-player-hidden'}
              onLoadedMetadata={(e) => {
                e.currentTarget.muted = false;
                e.currentTarget.volume = 1;
                const dur = formatDuration(e.currentTarget.duration);
                if (dur) setVideoDuration(dur);
              }}
              onEnded={() => setIsPlayingVideo(false)}
            />
            {!isPlayingVideo && (
              posterUrl ? (
                <img src={posterUrl} alt="Video preview" className="wa-video-player" />
              ) : (
                <div className="wa-video-placeholder wa-video-placeholder-compact" />
              )
            )}
            <button
              type="button"
              className="wa-video-save-btn"
              onClick={(e) => {
                e.stopPropagation();
                openOrSaveAttachment(localRecord);
              }}
              title="Save / Open in external player"
              aria-label="Save video"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 20h14" />
              </svg>
            </button>
            {!isPlayingVideo && (
              <>
                <div className="wa-video-scrim" />
                <button
                  type="button"
                  className="wa-video-play-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPlayingVideo(true);
                    if (videoRef.current) {
                      videoRef.current.muted = false;
                      videoRef.current.volume = 1;
                      videoRef.current.play().catch(() => {});
                    }
                  }}
                  aria-label="Play video"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
                    <path d="M8 5.14v14l11-7-11-7z" />
                  </svg>
                </button>
                <div className="wa-video-bottom-left">
                  <span className="wa-hd-badge">HD</span>
                  <span>{videoDuration || formatFileSize(fileSize)}</span>
                </div>
              </>
            )}
          </>
        ) : (
          <div className="wa-video-placeholder">
            {posterUrl && (
              <img src={posterUrl} alt="Video thumbnail" className="wa-video-thumb-blurred" />
            )}
            <div className="wa-video-scrim" />
            {isPendingUpload || downloading ? (
              <div className="wa-video-center-overlay" onClick={handleCancel}>
                <div className="wa-ring-btn active" style={{ width: '48px', height: '48px' }}>
                  <svg className="wa-ring-svg" viewBox="0 0 38 38" aria-hidden="true">
                    <circle className="wa-ring-track" cx="19" cy="19" r="16" />
                    <circle
                      className="wa-ring-progress"
                      cx="19"
                      cy="19"
                      r="16"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="wa-ring-center" style={{ fontSize: '0.9rem' }}>✕</span>
                </div>
                <span className="wa-video-speed-tag">
                  {activePct}%{(isPendingUpload ? uploadSpeedMbps : downloadSpeedMbps) ? ` • ${isPendingUpload ? uploadSpeedMbps : downloadSpeedMbps} MB/s` : ''}
                </span>
              </div>
            ) : (
              <div className="wa-video-center-overlay">
                <button
                  type="button"
                  className="download-pill-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownload();
                  }}
                >
                  <span className="dl-icon">⬇</span>
                  <span>{formatFileSize(fileSize)}</span>
                </button>
                {errorMsg && <span className="wa-video-speed-tag">{errorMsg}</span>}
              </div>
            )}
            <div className="wa-video-bottom-left">
              <span className="wa-hd-badge">HD</span>
              <span>{formatFileSize(fileSize)}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── DOCUMENT / AUDIO / BINARY CARD (.pkt, .apk, .docx, .pdf, .zip) ────────
  return (
    <div className="wa-file-card">
      {localRecord && objectUrl && isAudio && (
        <div className="wa-file-media-box">
          <audio src={objectUrl} controls preload="metadata" className="wa-file-audio-player" />
        </div>
      )}

      <div
        className="wa-file-row"
        onClick={handleDownload}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleDownload();
        }}
      >
        <div className="wa-file-ext-badge" style={{ background: badge.bg }}>
          <span>{badge.label}</span>
        </div>

        <div className="wa-file-info">
          <div className="wa-file-name" title={fileName}>
            {fileName}
          </div>
          <div className="wa-file-sub">
            {isPendingUpload
              ? `Uploading ${uploadProgress}%${uploadSpeedMbps ? ` • ${uploadSpeedMbps} MB/s` : ''} • ${formatFileSize(fileSize)}`
              : downloading
                ? `Downloading ${progress}%${downloadSpeedMbps ? ` • ${downloadSpeedMbps} MB/s` : ''} • ${formatFileSize(fileSize)}`
                : errorMsg
                  ? errorMsg
                  : localRecord
                    ? `${formatFileSize(fileSize)} • ${badge.label} • Saved on device`
                    : `${formatFileSize(fileSize)} • ${badge.label}`}
          </div>
        </div>

        <div className="wa-file-action">
          {isPendingUpload || downloading ? (
            <button
              type="button"
              className="wa-ring-btn active"
              onClick={handleCancel}
              title="Cancel"
              aria-label="Cancel transfer"
            >
              <svg className="wa-ring-svg" viewBox="0 0 38 38" aria-hidden="true">
                <circle className="wa-ring-track" cx="19" cy="19" r="16" />
                <circle
                  className="wa-ring-progress"
                  cx="19"
                  cy="19"
                  r="16"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="wa-ring-center">✕</span>
            </button>
          ) : localRecord ? (
            <button
              type="button"
              className="wa-ring-btn saved"
              onClick={(e) => {
                e.stopPropagation();
                openOrSaveAttachment(localRecord);
              }}
              title="Download to phone"
              aria-label="Download to phone"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 20h14" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className="wa-ring-btn idle"
              onClick={(e) => {
                e.stopPropagation();
                handleDownload();
              }}
              title="Download attachment"
              aria-label="Download attachment"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v12" />
                <path d="m7 11 5 5 5-5" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* In-App Text / Code / PDF Preview Modal rendered via Portal above all headers */}
      {previewModal && typeof document !== 'undefined' && createPortal(
        <div
          className="wa-preview-backdrop"
          onClick={() => {
            if (previewModal.url) URL.revokeObjectURL(previewModal.url);
            setPreviewModal(null);
          }}
        >
          <div className="wa-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="wa-preview-header">
              <span className="wa-preview-title">{fileName}</span>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="wa-preview-btn"
                  onClick={() => openOrSaveAttachment(localRecord)}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="wa-preview-btn close"
                  onClick={() => {
                    if (previewModal.url) URL.revokeObjectURL(previewModal.url);
                    setPreviewModal(null);
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
            {previewModal.kind === 'text' ? (
              <pre className="wa-preview-code">{previewModal.content}</pre>
            ) : previewModal.kind === 'pdf' ? (
              <Suspense fallback={<div className="wa-pdf-status">Loading PDF reader...</div>}>
                <PdfCanvasViewer blob={previewModal.blob} />
              </Suspense>
            ) : previewModal.kind === 'docx' ? (
              <Suspense fallback={<div className="wa-pdf-status">Loading Word document...</div>}>
                <DocxViewer blob={previewModal.blob} />
              </Suspense>
            ) : previewModal.kind === 'image' ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', overflow: 'auto', background: '#0b0e14' }}>
                <img src={previewModal.url} alt={fileName} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '8px' }} />
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '28px', textAlign: 'center', gap: '12px' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: badge.bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.95rem' }}>
                  {badge.label}
                </div>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>{fileName}</div>
                <div style={{ fontSize: '0.84rem', opacity: 0.72 }}>{formatFileSize(fileSize)} • Ready to save &amp; open</div>
                <button
                  type="button"
                  className="wa-preview-btn"
                  style={{ padding: '10px 18px', fontSize: '0.88rem' }}
                  onClick={() => openOrSaveAttachment(localRecord)}
                >
                  ⬇ Download &amp; Open File
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
