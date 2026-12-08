import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/ThemeContext';
import { appUpdateService } from '../services/appUpdateService';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Download,
  ShieldCheck,
  Settings as SettingsIcon,
  RefreshCw,
  ArrowDownCircle,
  PackageCheck,
  ExternalLink,
  Zap,
} from 'lucide-react';

const CELESTIAL_PILL_STARS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 73) % 100) / 100,
  y: ((i * 41) % 100) / 100,
  phase: i * 0.9,
  r: i % 3 === 0 ? 1.4 : 0.9,
}));

function drawPillPath(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function CelestialPerimeterPill({ version, percent, speedMbps, fontBody, onExpand }) {
  const canvasRef = useRef(null);
  const targetPctRef = useRef(Math.max(0.04, Math.min(1, (Number(percent) || 0) / 100)));

  useEffect(() => {
    targetPctRef.current = Math.max(0.04, Math.min(1, (Number(percent) || 0) / 100));
  }, [percent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let t = 0;
    let smoothProgress = targetPctRef.current;

    const render = () => {
      t += 0.024;
      smoothProgress += (targetPctRef.current - smoothProgress) * 0.14;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Twinkling micro-stars
      for (let i = 0; i < CELESTIAL_PILL_STARS.length; i++) {
        const s = CELESTIAL_PILL_STARS[i];
        const alpha = 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2 + s.phase));
        ctx.fillStyle = `rgba(255, 240, 210, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft aurora progress glow
      const glowW = w * smoothProgress;
      const ag = ctx.createLinearGradient(0, 0, Math.max(1, glowW), 0);
      ag.addColorStop(0, 'rgba(216, 139, 116, 0.22)');
      ag.addColorStop(1, 'rgba(251, 191, 36, 0.14)');
      ctx.fillStyle = ag;
      ctx.fillRect(0, 0, glowW, h);

      // Perimeter rounded-pill progress comet stroke
      const pad = 2 * dpr;
      const rw = Math.max(2, w - pad * 2);
      const rh = Math.max(2, h - pad * 2);
      const rad = rh / 2;

      ctx.save();
      ctx.lineWidth = 2.5 * dpr;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      drawPillPath(ctx, pad, pad, rw, rh, rad);
      ctx.stroke();

      const perim = 2 * (rw - rh) + Math.PI * rh;
      ctx.setLineDash([perim * smoothProgress, perim]);
      ctx.lineCap = 'round';
      const sg = ctx.createLinearGradient(0, 0, w, 0);
      sg.addColorStop(0, '#D88B74');
      sg.addColorStop(1, '#FBBF24');
      ctx.strokeStyle = sg;
      ctx.shadowColor = '#FBBF24';
      ctx.shadowBlur = 8 * dpr;
      ctx.beginPath();
      drawPillPath(ctx, pad, pad, rw, rh, rad);
      ctx.stroke();
      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={onExpand}
      style={{
        position: 'fixed',
        bottom: '18px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 999999,
        overflow: 'hidden',
        borderRadius: '9999px',
        border: 'none',
        background: '#0E1122',
        color: '#F4EFEA',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
        padding: '10px 18px',
        minHeight: '42px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        fontFamily: fontBody,
        fontSize: '0.82rem',
        fontWeight: 600,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      />
      <span
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '9999px',
            background: '#FBBF24',
            boxShadow: '0 0 8px #FBBF24',
            flexShrink: 0,
          }}
        />
        <span>
          v{version} • {percent}%{speedMbps ? ` (${speedMbps} MB/s)` : ''}
        </span>
      </span>
      <span
        style={{
          position: 'relative',
          zIndex: 2,
          fontSize: '0.74rem',
          color: '#FCD34D',
          fontWeight: 700,
        }}
      >
        Expand ↑
      </span>
    </button>
  );
}

/**
 * Renders release notes text with responsive, mobile-first embedded screenshots, GIFs, and videos
 */
function ChangelogMediaRenderer({ releaseNotes, releaseMedia = [], isDark = true }) {
  const [activePreview, setActivePreview] = useState(null);

  const parsed = useMemo(() => {
    if (!releaseNotes && (!releaseMedia || releaseMedia.length === 0)) {
      return { textLines: [], mediaItems: [] };
    }

    const lines = (releaseNotes || '').split('\n');
    const textLines = [];
    const mediaItems = [];

    function getYouTubeEmbedUrl(url) {
      if (!url) return null;
      const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      return match ? `https://www.youtube.com/embed/${match[1]}?rel=0&modestbranding=1` : null;
    }

    function getGoogleDriveEmbedUrl(url) {
      if (!url) return null;
      const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
      return match ? `https://drive.google.com/file/d/${match[1]}/preview` : null;
    }

    function getLoomEmbedUrl(url) {
      if (!url) return null;
      const match = url.match(/loom\.com\/share\/([a-zA-Z0-9_-]+)/);
      return match ? `https://www.loom.com/embed/${match[1]}` : null;
    }

    function getVimeoEmbedUrl(url) {
      if (!url) return null;
      const match = url.match(/vimeo\.com\/(\d+)/);
      return match ? `https://player.vimeo.com/video/${match[1]}` : null;
    }

    function isDirectVideo(url) {
      return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
    }

    function isImageUrl(url) {
      return /\.(gif|png|jpe?g|webp|svg)(\?.*)?$/i.test(url) || (typeof url === 'string' && url.startsWith('data:image/'));
    }

    function classifyMedia(url, fallbackAlt = 'Release media') {
      if (!url || typeof url !== 'string') return null;
      const cleanUrl = url.trim();

      const yt = getYouTubeEmbedUrl(cleanUrl);
      if (yt) return { type: 'youtube', embedUrl: yt, url: cleanUrl, alt: 'YouTube video' };

      const drive = getGoogleDriveEmbedUrl(cleanUrl);
      if (drive) return { type: 'gdrive', embedUrl: drive, url: cleanUrl, alt: 'Google Drive preview' };

      const loom = getLoomEmbedUrl(cleanUrl);
      if (loom) return { type: 'loom', embedUrl: loom, url: cleanUrl, alt: 'Loom video' };

      const vimeo = getVimeoEmbedUrl(cleanUrl);
      if (vimeo) return { type: 'vimeo', embedUrl: vimeo, url: cleanUrl, alt: 'Vimeo video' };

      if (isDirectVideo(cleanUrl)) return { type: 'video', url: cleanUrl, alt: fallbackAlt || 'Video clip' };

      if (isImageUrl(cleanUrl)) return { type: 'image', url: cleanUrl, alt: fallbackAlt || 'Release screenshot' };

      return { type: 'external_link', url: cleanUrl, alt: fallbackAlt || 'Media link' };
    }

    const mdImageRegex = /!\[(.*?)\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)/g;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // 1. Markdown image syntax ![alt](url)
      let hasMdMedia = false;
      const stripped = line.replace(mdImageRegex, (m, alt, url) => {
        hasMdMedia = true;
        const classified = classifyMedia(url, alt || 'Release visual');
        if (classified) mediaItems.push(classified);
        return '';
      }).trim();

      if (hasMdMedia) {
        if (stripped) textLines.push(stripped);
        continue;
      }

      // 2. Direct media URL on its own line
      if (line.startsWith('http://') || line.startsWith('https://') || line.startsWith('data:image/')) {
        const classified = classifyMedia(line, 'Release media');
        if (classified && classified.type !== 'external_link') {
          mediaItems.push(classified);
          continue;
        }
      }

      // 3. Regular text line
      textLines.push(line);
    }

    // 4. Merge any explicit releaseMedia array URLs
    if (Array.isArray(releaseMedia)) {
      for (const url of releaseMedia) {
        if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:image/'))) {
          if (!mediaItems.some((m) => m.url === url)) {
            const classified = classifyMedia(url, 'Release attachment');
            if (classified) mediaItems.push(classified);
          }
        }
      }
    }

    return { textLines, mediaItems };
  }, [releaseNotes, releaseMedia]);

  const renderFormattedText = (text) => {
    if (!text) return null;
    const parts = String(text).split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={i} style={{ color: isDark ? '#ffffff' : '#1E1D1B', fontWeight: 700 }}>
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  return (
    <div style={{ width: '100%', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
      {/* Text bullet items */}
      {parsed.textLines.length > 0 && (
        <div style={{ marginBottom: parsed.mediaItems.length > 0 ? '0.75rem' : 0 }}>
          {parsed.textLines.map((line, idx) => {
            // Header 1: # Title
            if (line.startsWith('# ')) {
              return (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.925rem',
                    fontWeight: 800,
                    color: isDark ? '#ffffff' : '#1F1D1B',
                    marginTop: idx > 0 ? '10px' : '2px',
                    marginBottom: '4px',
                    borderBottom: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #E5DEC9',
                    paddingBottom: '3px',
                  }}
                >
                  {renderFormattedText(line.replace(/^#\s+/, ''))}
                </div>
              );
            }
            // Header 2: ## Subtitle
            if (line.startsWith('## ')) {
              return (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: isDark ? '#e0e7ff' : '#9C5B49',
                    marginTop: idx > 0 ? '8px' : '2px',
                    marginBottom: '3px',
                  }}
                >
                  {renderFormattedText(line.replace(/^##\s+/, ''))}
                </div>
              );
            }
            // Header 3: ### Section
            if (line.startsWith('### ')) {
              return (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: isDark ? '#38bdf8' : '#0284c7',
                    marginTop: idx > 0 ? '6px' : '2px',
                    marginBottom: '3px',
                  }}
                >
                  {renderFormattedText(line.replace(/^###\s+/, ''))}
                </div>
              );
            }

            const isBullet = line.startsWith('•') || line.startsWith('-') || line.startsWith('*');
            return (
              <div
                key={idx}
                style={{
                  fontSize: '0.78rem',
                  color: isDark ? 'rgba(255, 255, 255, 0.85)' : '#44413C',
                  lineHeight: 1.45,
                  marginBottom: '5px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '6px',
                }}
              >
                {isBullet ? (
                  <>
                    <span style={{ color: isDark ? '#818cf8' : '#C07660', fontWeight: 800, flexShrink: 0, marginTop: '1px' }}>•</span>
                    <span style={{ flex: 1 }}>{renderFormattedText(line.replace(/^[•\-*]\s*/, ''))}</span>
                  </>
                ) : (
                  <span>{renderFormattedText(line)}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Media Gallery (Screenshots / GIFs / Videos) */}
      {parsed.mediaItems.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
          {parsed.mediaItems.map((item, idx) => (
            <div
              key={idx}
              style={{
                borderRadius: '10px',
                overflow: 'hidden',
                background: 'rgba(0, 0, 0, 0.45)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
              }}
            >
              {item.type === 'youtube' || item.type === 'gdrive' || item.type === 'loom' || item.type === 'vimeo' ? (
                <div style={{ position: 'relative', width: '100%', paddingBottom: '56.25%', height: 0, overflow: 'hidden', background: '#000' }}>
                  <iframe
                    src={item.embedUrl}
                    title={item.alt || 'Release video clip'}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : item.type === 'video' ? (
                <video
                  src={item.url}
                  controls
                  playsInline
                  preload="metadata"
                  style={{
                    width: '100%',
                    maxHeight: '220px',
                    display: 'block',
                    background: '#000',
                    borderRadius: '10px',
                    objectFit: 'contain',
                  }}
                />
              ) : item.type === 'image' ? (
                <div
                  onClick={() => setActivePreview(item.url)}
                  style={{ cursor: 'pointer', position: 'relative' }}
                  title="Tap to preview full size"
                >
                  <img
                    src={item.url}
                    alt={item.alt}
                    loading="lazy"
                    style={{
                      width: '100%',
                      maxHeight: '200px',
                      objectFit: 'contain',
                      display: 'block',
                      background: 'rgba(0, 0, 0, 0.25)',
                    }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  {item.alt && item.alt !== 'Release screenshot' && item.alt !== 'Release visual' && item.alt !== 'Release media' && item.alt !== 'Release attachment' && (
                    <div
                      style={{
                        padding: '4px 8px',
                        fontSize: '0.65rem',
                        color: 'rgba(255, 255, 255, 0.75)',
                        background: 'rgba(0, 0, 0, 0.65)',
                        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                      }}
                    >
                      {item.alt}
                    </div>
                  )}
                </div>
              ) : (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 14px',
                    color: '#93c5fd',
                    textDecoration: 'none',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    background: 'rgba(255, 255, 255, 0.05)',
                  }}
                >
                  <span>▶️ Open Video / Media Attachment</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal on Tap */}
      {activePreview && (
        <div
          onClick={() => setActivePreview(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999999,
            background: 'rgba(0, 0, 0, 0.92)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <img
            src={activePreview}
            alt="Full Preview"
            style={{
              maxWidth: '96%',
              maxHeight: '90vh',
              objectFit: 'contain',
              borderRadius: '12px',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.8)',
            }}
          />
          <button
            type="button"
            onClick={() => setActivePreview(null)}
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              background: 'rgba(255, 255, 255, 0.2)',
              border: 'none',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              color: '#ffffff',
              fontSize: '1.2rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppUpdateModal() {
  const [state, setState] = useState(() => appUpdateService.updateState);
  const [rechecking, setRechecking] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [speedMbps, setSpeedMbps] = useState(null);
  const [etaSeconds, setEtaSeconds] = useState(null);
  const speedTrackerRef = React.useRef({ lastBytes: 0, lastTs: 0, smoothedSpeed: 0 });
  const { user } = useAuth();

  useEffect(() => {
    // Only initialize and listen for app updates on native mobile apps
    if (!Capacitor.isNativePlatform()) return;

    appUpdateService.initialize();
    const unsubscribe = appUpdateService.subscribe((updatedState) => {
      setState(updatedState);
      if (updatedState?.downloadStatus === 'downloading') {
        const bytes = updatedState?.downloadProgress?.bytesDownloaded || 0;
        const total = updatedState?.downloadProgress?.totalBytes || 0;
        const now = Date.now();
        const tracker = speedTrackerRef.current;
        if (tracker.lastTs > 0 && now - tracker.lastTs >= 350 && bytes >= tracker.lastBytes) {
          const dtSec = (now - tracker.lastTs) / 1000;
          const instantMbps = ((bytes - tracker.lastBytes) / (1024 * 1024)) / dtSec;
          const nextSpeed = tracker.smoothedSpeed > 0
            ? tracker.smoothedSpeed * 0.65 + instantMbps * 0.35
            : instantMbps;
          tracker.smoothedSpeed = nextSpeed;
          tracker.lastBytes = bytes;
          tracker.lastTs = now;
          if (nextSpeed > 0.01) {
            setSpeedMbps(nextSpeed.toFixed(1));
            if (total > bytes) {
              setEtaSeconds(Math.max(1, Math.round(((total - bytes) / (1024 * 1024)) / nextSpeed)));
            }
          }
        } else if (tracker.lastTs === 0) {
          tracker.lastBytes = bytes;
          tracker.lastTs = now;
        }
      } else {
        speedTrackerRef.current = { lastBytes: 0, lastTs: 0, smoothedSpeed: 0 };
        setSpeedMbps(null);
        setEtaSeconds(null);
      }
      if (
        updatedState?.downloadStatus === 'ready_to_install' ||
        updatedState?.downloadStatus === 'permission_required' ||
        updatedState?.downloadStatus === 'error'
      ) {
        setIsMinimized(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Whenever the authenticated user changes (e.g. login/switch account), re-check for targeted updates
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (user?.registrationNumber) {
      appUpdateService.checkForUpdates();
    }
  }, [user?.registrationNumber]);

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const isSuperAdmin =
    user?.role === 'superadmin' ||
    pathname.startsWith('/superadmin') ||
    (pathname === '/login' && search.includes('admin'));

  // 1. Super Admin is ALWAYS exempt from all update popups
  if (isSuperAdmin) {
    return null;
  }

  // 2. Never show mobile APK updater on regular web browsers
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  // 3. If release is suspended, suppress all update prompts
  if (state?.isSuspended && state?.downloadStatus === 'idle') {
    return null;
  }

  // 4. Live OTA Web Update: 100% silent background auto-updates
  // NEVER show a blocking modal or forced update popup for web bundle OTA updates.
  // Modals are strictly reserved for full native APK updates where Android package installation is required.
  if (!state?.requiresNativeApk && !state?.manualCheck) {
    return null;
  }

  // Determine whether modal should be visible
  const isDownloadingOrActive =
    state?.downloadStatus === 'downloading' ||
    state?.downloadStatus === 'ready_to_install' ||
    state?.downloadStatus === 'permission_required' ||
    state?.downloadStatus === 'installing' ||
    state?.downloadStatus === 'error';

  const isUpdatePromptVisible =
    (state?.updateAvailable && (!state?.isDismissed || state?.forceUpdate)) || isDownloadingOrActive;

  const isManualResultVisible =
    state?.manualCheck &&
    (state?.manualCheckStatus === 'up_to_date' || state?.manualCheckStatus === 'error');

  if (!isUpdatePromptVisible && !isManualResultVisible) {
    return null;
  }

  const handleDismiss = () => {
    if (state?.forceUpdate) return;
    appUpdateService.dismissUpdate();
  };

  const handleUpdate = () => {
    appUpdateService.performUpdate();
  };

  const handleCancelDownload = () => {
    appUpdateService.cancelDownload();
  };

  const handleOpenSettings = () => {
    appUpdateService.openInstallPermissionSettings();
  };

  const handleRetryInstall = () => {
    appUpdateService.installDownloadedApk();
  };

  const handleResetAndRetry = () => {
    appUpdateService.resetDownloadState();
    appUpdateService.startInAppDownload();
  };

  const handleOpenBrowserDownload = () => {
    const url = state?.updateUrl || 'https://github.com/Omverma713/HostelCare/releases/latest';
    window.open(url, '_blank');
  };

  const handleRecheck = async () => {
    setRechecking(true);
    try {
      await appUpdateService.checkForUpdates({ manual: true });
    } catch (e) {
      console.warn('Recheck update error:', e);
    } finally {
      setTimeout(() => setRechecking(false), 500);
    }
  };

  // Helper formatting for downloaded bytes
  const bytesDownloadedMb = (
    ((state?.downloadProgress?.bytesDownloaded) || 0) /
    (1024 * 1024)
  ).toFixed(1);
  const totalBytesMb = (state?.downloadProgress?.totalBytes || 0) > 0
    ? ((state.downloadProgress.totalBytes) / (1024 * 1024)).toFixed(1)
    : null;
  const percent = Math.max(0, Math.min(100, state?.downloadProgress?.percent || 0));

  const isDownloading = state?.downloadStatus === 'downloading';
  const isPermissionRequired = state?.downloadStatus === 'permission_required';
  const isInstalling = state?.downloadStatus === 'installing';
  const isDownloadError = state?.downloadStatus === 'error';
  const isOtaMode = Boolean(state?.otaAvailable && !state?.requiresNativeApk);
  const isOtaDownloading = state?.otaStatus === 'downloading';

  // Warm Linen (Light) & Espresso Luxury (Dark) Theme Styling
  let isDark = false;
  try {
    const themeCtx = useTheme();
    isDark = themeCtx?.theme === 'dark';
  } catch (e) {
    isDark = false;
  }
  if (!isDark && typeof document !== 'undefined') {
    isDark = document.documentElement.classList.contains('dark-theme') ||
      document.body.classList.contains('login-dark-theme') ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('theme') === 'dark');
  }

  const modalStyle = {
    overlayBg: isDark ? 'rgba(10, 8, 7, 0.78)' : 'rgba(38, 32, 28, 0.45)',
    dialogBg: isDark ? '#231E1A' : '#FFFFFF',
    border: state.forceUpdate
      ? '1px solid rgba(239, 68, 68, 0.45)'
      : (isDark ? '1px solid #383028' : '1px solid #E6E0D5'),
    boxShadow: state.forceUpdate
      ? '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 35px rgba(239, 68, 68, 0.2)'
      : (isDark 
          ? '0 25px 60px rgba(0, 0, 0, 0.75), 0 0 25px rgba(0, 0, 0, 0.5)' 
          : '0 20px 50px rgba(105, 93, 76, 0.18), 0 4px 16px rgba(0, 0, 0, 0.04)'),
    color: isDark ? '#FAF7F2' : '#272824',
    fontTitle: "var(--font-serif, 'Playfair Display', Georgia, serif)",
    fontBody: "var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif)",
    accentBar: state.forceUpdate || isDownloadError || state.manualCheckStatus === 'error'
      ? 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)'
      : (isDark ? 'linear-gradient(90deg, #C9826D 0%, #D88B74 100%)' : 'linear-gradient(90deg, #C07660 0%, #C9826D 100%)'),
    subText: isDark ? '#C9BFAF' : '#575854',
    mutedText: isDark ? '#8E867C' : '#8E8F8A',
    headerBtnBg: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F4EFE6',
    headerBtnColor: isDark ? '#C9BFAF' : '#575854',
    headerBtnBorder: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #E6E0D5',
    badgeUpToDateBg: isDark ? 'rgba(156, 91, 73, 0.22)' : '#F9EBE6',
    badgeUpToDateBorder: isDark ? '1px solid rgba(140, 169, 147, 0.35)' : '1px solid #F4D3C9',
    badgeUpToDateColor: isDark ? '#F8B4A6' : '#9C5B49',
    primaryBtnBg: isDark ? '#9C5B49' : '#9C5B49',
    primaryBtnColor: '#FFFFFF',
    primaryBtnShadow: isDark ? '0 4px 14px rgba(156, 91, 73, 0.35)' : '0 4px 14px rgba(156, 91, 73, 0.25)',
    actionBtnUpdateBg: 'linear-gradient(135deg, #C9826D 0%, #B8735F 100%)',
    actionBtnUpdateShadow: '0 4px 14px rgba(201, 130, 109, 0.35)',
    secondaryBtnBg: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F4EFE6',
    secondaryBtnBorder: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #DCD4C5',
    secondaryBtnColor: isDark ? '#FAF7F2' : '#272824',
    stickyFooterBg: isDark ? 'linear-gradient(to top, #231E1A 92%, rgba(35, 30, 26, 0.95) 100%)' : 'linear-gradient(to top, #FFFFFF 92%, rgba(255, 255, 255, 0.95) 100%)',
    stickyFooterBorder: isDark ? '1px solid #383028' : '1px solid #EFEAE0',
    cardBoxBg: isDark ? 'rgba(255, 255, 255, 0.04)' : '#FAF6EE',
    cardBoxBorder: isDark ? '1px solid rgba(255, 255, 255, 0.09)' : '1px solid #E3DAC8',
    whatsNewBg: isDark ? 'rgba(0, 0, 0, 0.35)' : '#F8F4EC',
    whatsNewBorder: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #E5DCCB',
    progressTrackBg: isDark ? 'rgba(255, 255, 255, 0.1)' : '#EAE2D4',
    accentInfoColor: isDark ? '#38bdf8' : '#0369a1',
    accentBadgeColor: isDark ? '#a5b4fc' : '#4338ca',
    emeraldColor: isDark ? '#34d399' : '#047857',
    pillBg: isDark ? 'rgba(255, 255, 255, 0.08)' : '#EFE9DC',
  };

  if (isMinimized && isDownloading) {
    return (
      <CelestialPerimeterPill
        version={state.latestVersion}
        percent={percent}
        speedMbps={speedMbps}
        fontBody={modalStyle.fontBody}
        onExpand={() => setIsMinimized(false)}
      />
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999999,
        background: modalStyle.overlayBg,
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      onClick={(e) => {
        if (!state.forceUpdate && !isDownloading && e.target === e.currentTarget) {
          handleDismiss();
        }
      }}
    >
      <style>{`
        @keyframes hcModalWaveSlosh {
          0%, 100% { transform: translateY(-2px) scaleY(1); }
          50% { transform: translateY(2px) scaleY(1.06); }
        }
        @keyframes hcModalEqBounce {
          0%, 100% { transform: scaleY(0.35); opacity: 0.65; }
          50% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes hcSheetUp {
          from { opacity: 0; transform: translateY(22px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .hc-modal-eq { display: inline-flex; align-items: flex-end; gap: 3px; height: 18px; }
        .hc-modal-eq span {
          width: 3px; height: 16px; border-radius: 999px;
          background: currentColor; transform-origin: bottom;
          animation: hcModalEqBounce 0.85s ease-in-out infinite;
        }
        .hc-modal-eq span:nth-child(2) { animation-delay: 0.15s; }
        .hc-modal-eq span:nth-child(3) { animation-delay: 0.3s; }
        .hc-modal-eq span:nth-child(4) { animation-delay: 0.45s; }
      `}</style>
      <div
        className="app-update-modal-dialog"
        style={{
          width: '100%',
          maxWidth: '430px',
          maxHeight: 'min(92vh, 700px)',
          display: 'flex',
          flexDirection: 'column',
          background: isDark ? '#1E1915' : '#FAF8F4',
          borderRadius: '28px',
          border: modalStyle.border,
          boxShadow: modalStyle.boxShadow,
          overflow: 'hidden',
          position: 'relative',
          color: modalStyle.color,
          fontFamily: modalStyle.fontBody,
          animation: 'hcSheetUp 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Tactile Bottom-Sheet Drag Handle */}
        <div
          style={{
            width: '44px',
            height: '4px',
            borderRadius: '999px',
            background: isDark ? '#4A3E35' : '#D7CFC2',
            margin: '10px auto 2px',
            flexShrink: 0,
          }}
        />

        {/* Close & Refresh Controls - Hidden during active downloading */}
        {!isDownloading && (
          <div
            style={{
              position: 'absolute',
              top: '14px',
              right: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              zIndex: 10,
            }}
          >
            <button
              type="button"
              onClick={handleRecheck}
              disabled={rechecking}
              aria-label="Refresh update status"
              title="Check server again for latest release"
              style={{
                background: modalStyle.headerBtnBg,
                border: modalStyle.headerBtnBorder,
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: modalStyle.headerBtnColor,
                cursor: rechecking ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s',
              }}
            >
              <RefreshCw size={15} style={{ animation: rechecking ? 'spin 0.8s linear infinite' : 'none' }} />
            </button>

            {!state.forceUpdate && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close dialog"
                style={{
                  background: modalStyle.headerBtnBg,
                  border: modalStyle.headerBtnBorder,
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: modalStyle.headerBtnColor,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}

        <div
          className="app-update-modal-body"
          style={{ padding: '1.25rem 1.5rem', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}
        >
          {/* ============================================================== */}
          {/* CASE 1: Manual Check - Up to date */}
          {/* ============================================================== */}
          {state.manualCheckStatus === 'up_to_date' && !state.updateAvailable && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <div
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '20px',
                  background: modalStyle.badgeUpToDateBg,
                  border: modalStyle.badgeUpToDateBorder,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.25rem',
                  color: modalStyle.badgeUpToDateColor,
                  boxShadow: isDark ? '0 4px 16px rgba(0,0,0,0.3)' : '0 4px 14px rgba(156, 91, 73, 0.15)',
                }}
              >
                <CheckCircle2 size={32} />
              </div>

              <h3 style={{ 
                margin: '0 0 0.6rem', 
                fontSize: '1.4rem', 
                fontWeight: 700, 
                fontFamily: modalStyle.fontTitle, 
                color: modalStyle.color,
                letterSpacing: '-0.01em'
              }}>
                You're up to date!
              </h3>
              <p style={{ 
                margin: '0 0 1.5rem', 
                fontSize: '0.92rem', 
                color: modalStyle.subText, 
                lineHeight: 1.55,
                fontFamily: modalStyle.fontBody
              }}>
                HostelCare <strong style={{ color: modalStyle.color }}>v{state.currentVersion}</strong> is currently the latest released version. No updates are required.
              </p>

              <button
                type="button"
                onClick={handleDismiss}
                style={{
                  width: '100%',
                  padding: '0.85rem',
                  borderRadius: '14px',
                  border: 'none',
                  background: modalStyle.primaryBtnBg,
                  color: modalStyle.primaryBtnColor,
                  fontWeight: 700,
                  fontSize: '0.94rem',
                  cursor: 'pointer',
                  boxShadow: modalStyle.primaryBtnShadow,
                  fontFamily: modalStyle.fontBody,
                  transition: 'transform 0.15s ease, opacity 0.15s ease',
                }}
              >
                Done
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* CASE 1B: Manual Check - Error */}
          {/* ============================================================== */}
          {state.manualCheckStatus === 'error' && !state.updateAvailable && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '16px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  color: '#ef4444',
                }}
              >
                <AlertCircle size={30} />
              </div>

              <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 800, color: modalStyle.color }}>
                Check for Updates
              </h3>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.875rem', color: modalStyle.subText, lineHeight: 1.5 }}>
                {state.manualCheckMessage || state.errorMessage || 'Unable to check for updates. Please check your internet connection and try again.'}
              </p>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleDismiss}
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: modalStyle.secondaryBtnBorder,
                    background: modalStyle.secondaryBtnBg,
                    color: modalStyle.secondaryBtnColor,
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleRecheck}
                  disabled={rechecking}
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: rechecking ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <RefreshCw size={14} style={{ animation: rechecking ? 'spin 0.8s linear infinite' : 'none' }} />
                  {rechecking ? 'Checking...' : 'Retry'}
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* CASE 2: Concept 6 — Arc Speedometer Gauge & Milestone Badges */}
          {/* ============================================================== */}
          {isDownloading && (() => {
            const clampedPct = Math.max(2, Math.min(100, percent));
            const arcRadius = 82;
            const arcLength = Math.PI * arcRadius * (240 / 180); // 240-deg speedometer arc
            const dashOffset = arcLength - (arcLength * clampedPct) / 100;
            const isVerifying = percent >= 90;
            const etaLabel = etaSeconds ? `${etaSeconds}s left` : `${bytesDownloadedMb}${totalBytesMb ? ` / ${totalBytesMb}` : ''} MB`;
            const arcSubText = speedMbps ? `${speedMbps} MB/s • ${etaLabel}` : etaLabel;

            return (
              <div style={{ textAlign: 'center', padding: '0.2rem 0 0.15rem' }}>
                <h3
                  style={{
                    margin: '0 0 0.2rem',
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    color: modalStyle.color,
                    letterSpacing: '-0.01em',
                  }}
                >
                  HostelCare Update
                </h3>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: modalStyle.subText, marginBottom: '0.5rem' }}>
                  v{state.latestVersion}
                </div>

                {/* 240-Degree Semi-Circular Arc Speedometer Gauge */}
                <div style={{ position: 'relative', width: '216px', height: '164px', margin: '0 auto 0.45rem' }}>
                  <svg viewBox="0 0 210 175" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
                    <defs>
                      <linearGradient id="hcArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#C9735B" />
                        <stop offset="55%" stopColor="#E39B6D" />
                        <stop offset="100%" stopColor="#F5C77E" />
                      </linearGradient>
                      <filter id="hcArcGlow" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="4" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>
                    {/* Track Arc */}
                    <path
                      d="M 34 146 A 82 82 0 1 1 176 146"
                      fill="none"
                      stroke={isDark ? '#322923' : '#E7DFD2'}
                      strokeWidth="14"
                      strokeLinecap="round"
                    />
                    {/* Active Progress Arc */}
                    <path
                      d="M 34 146 A 82 82 0 1 1 176 146"
                      fill="none"
                      stroke="url(#hcArcGrad)"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray={arcLength}
                      strokeDashoffset={dashOffset}
                      filter="url(#hcArcGlow)"
                      style={{ transition: 'stroke-dashoffset 0.3s cubic-bezier(0.22, 1, 0.36, 1)' }}
                    />
                  </svg>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingTop: '14px',
                    }}
                  >
                    <div
                      style={{
                        fontFamily: modalStyle.fontTitle,
                        fontSize: '2.55rem',
                        fontWeight: 700,
                        lineHeight: 1,
                        color: modalStyle.color,
                        marginBottom: '6px',
                      }}
                    >
                      {percent}%
                    </div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: modalStyle.subText }}>
                      {arcSubText}
                    </div>
                  </div>
                </div>

                {/* 3 Glowing Milestone Pill Badges */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexWrap: 'wrap',
                    gap: '6px',
                    marginBottom: '1.15rem',
                  }}
                >
                  <span
                    style={{
                      padding: '5px 10px',
                      borderRadius: '9999px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: isDark ? 'rgba(216, 179, 132, 0.14)' : '#F8EFE2',
                      border: '1px solid rgba(212, 165, 116, 0.55)',
                      color: isDark ? '#F3DFC1' : '#7D5229',
                      boxShadow: '0 0 12px rgba(212, 165, 116, 0.18)',
                    }}
                  >
                    ✓ Connected
                  </span>
                  <span
                    style={{
                      padding: '5px 10px',
                      borderRadius: '9999px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: !isVerifying
                        ? (isDark ? 'rgba(216, 139, 116, 0.22)' : '#FCEAE4')
                        : (isDark ? 'rgba(62, 102, 73, 0.25)' : '#E9F3EA'),
                      border: !isVerifying ? '1px solid #D88B74' : '1px solid #6FAF7C',
                      color: !isVerifying ? (isDark ? '#FFD8CC' : '#9C4832') : (isDark ? '#BFE0C5' : '#2D5037'),
                      boxShadow: !isVerifying ? '0 0 14px rgba(216, 139, 116, 0.3)' : 'none',
                    }}
                  >
                    ⚡ {isVerifying ? 'Downloaded' : 'Downloading'}
                  </span>
                  <span
                    style={{
                      padding: '5px 10px',
                      borderRadius: '9999px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      background: isVerifying
                        ? (isDark ? 'rgba(216, 139, 116, 0.22)' : '#FCEAE4')
                        : (isDark ? 'rgba(255, 255, 255, 0.05)' : '#F2ECE2'),
                      border: isVerifying ? '1px solid #D88B74' : modalStyle.cardBoxBorder,
                      color: isVerifying ? (isDark ? '#FFD8CC' : '#9C4832') : modalStyle.mutedText,
                    }}
                  >
                    🔒 {isVerifying ? 'SHA-256 Verify' : 'SHA-256 Next'}
                  </span>
                </div>

                {/* Primary Minimize Pill + Cancel */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                  {!state.forceUpdate && (
                    <button
                      type="button"
                      onClick={() => setIsMinimized(true)}
                      style={{
                        width: '100%',
                        padding: '0.82rem',
                        borderRadius: '9999px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #D88B74 0%, #C5755F 100%)',
                        color: '#1E1612',
                        fontWeight: 800,
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                        boxShadow: '0 6px 18px rgba(216, 139, 116, 0.35)',
                        fontFamily: modalStyle.fontBody,
                      }}
                    >
                      Minimize
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    style={{
                      width: '100%',
                      padding: '0.45rem',
                      borderRadius: '9999px',
                      border: 'none',
                      background: 'transparent',
                      color: modalStyle.subText,
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                      fontFamily: modalStyle.fontBody,
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenBrowserDownload}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      color: modalStyle.accentInfoColor,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      padding: '2px 4px 0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                    }}
                  >
                    <ExternalLink size={12} />
                    Slow on hostel Wi-Fi? Download directly via browser
                  </button>
                </div>
              </div>
            );
          })()}

          {/* ============================================================== */}
          {/* CASE 3: Permission Required to Install Unknown Apps (Android 8.0+) */}
          {/* ============================================================== */}
          {isPermissionRequired && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '16px',
                  background: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
                  border: isDark ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid #FDE68A',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  color: '#d97706',
                }}
              >
                <SettingsIcon size={28} />
              </div>

              <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 800, color: modalStyle.color }}>
                Install Permission Required
              </h3>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: modalStyle.subText, lineHeight: 1.5 }}>
                Android requires permission to install updates directly inside HostelCare. Please enable <strong style={{ color: modalStyle.color }}>"Allow from this source"</strong> in Settings, then return to the app.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  style={{
                    width: '100%',
                    padding: '0.8rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    boxShadow: '0 4px 15px rgba(245, 158, 11, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <SettingsIcon size={18} />
                  Open Android Settings
                </button>

                <button
                  type="button"
                  onClick={handleRetryInstall}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: modalStyle.secondaryBtnBorder,
                    background: modalStyle.secondaryBtnBg,
                    color: modalStyle.secondaryBtnColor,
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  I've Enabled It (Install Now)
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* CASE 4: System Installer Opened / Installing */}
          {/* ============================================================== */}
          {isInstalling && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <div
                style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '18px',
                  background: isDark ? 'rgba(56, 189, 248, 0.15)' : '#E0F2FE',
                  border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #BAE6FD',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.25rem',
                  color: modalStyle.accentInfoColor,
                }}
              >
                <PackageCheck size={32} />
              </div>

              <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem', fontWeight: 800, color: modalStyle.color }}>
                System Installer Launched
              </h3>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: modalStyle.subText, lineHeight: 1.5 }}>
                Android's installation screen is now active. Please tap <strong style={{ color: modalStyle.color }}>"Update"</strong> on your device screen to finish.
              </p>

              <button
                type="button"
                onClick={handleRetryInstall}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: '12px',
                  border: 'none',
                  background: modalStyle.actionBtnUpdateBg,
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  boxShadow: modalStyle.actionBtnUpdateShadow,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <RefreshCw size={16} />
                Relaunch Installer
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* CASE 5: Download or Verification Error */}
          {/* ============================================================== */}
          {isDownloadError && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '16px',
                  background: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2',
                  border: isDark ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid #FECACA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem',
                  color: '#ef4444',
                }}
              >
                <AlertCircle size={30} />
              </div>

              <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 800, color: modalStyle.color }}>
                Update Failed
              </h3>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: modalStyle.subText, lineHeight: 1.5 }}>
                {state.errorMessage || 'Unable to download the update package. Please check your internet connection and try again.'}
              </p>

              <div style={{ display: 'flex', gap: '10px' }}>
                {!state.forceUpdate && (
                  <button
                    type="button"
                    onClick={handleDismiss}
                    style={{
                      flex: 1,
                      padding: '0.75rem',
                      borderRadius: '12px',
                      border: modalStyle.secondaryBtnBorder,
                      background: modalStyle.secondaryBtnBg,
                      color: modalStyle.secondaryBtnColor,
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetAndRetry}
                  style={{
                    flex: state.forceUpdate ? 1 : 2,
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: modalStyle.actionBtnUpdateBg,
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                    boxShadow: modalStyle.actionBtnUpdateShadow,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <RefreshCw size={16} />
                  Retry Download
                </button>
              </div>

              {/* Direct Browser High-Speed Mirror Fallback */}
              <button
                type="button"
                onClick={handleOpenBrowserDownload}
                style={{
                  width: '100%',
                  marginTop: '10px',
                  padding: '0.72rem',
                  borderRadius: '12px',
                  border: isDark ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid #7DD3FC',
                  background: isDark ? 'rgba(56, 189, 248, 0.12)' : '#F0F9FF',
                  color: modalStyle.accentInfoColor,
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <ExternalLink size={16} />
                Download via Browser (Direct Mirror)
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* CASE 6: New Update Available Prompt (Idle state before click) */}
          {/* ============================================================== */}
          {!isDownloading && !isPermissionRequired && !isInstalling && !isDownloadError && state.updateAvailable && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem', paddingRight: '88px' }}>
                <div
                  style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '14px',
                    background: state.forceUpdate
                      ? (isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2')
                      : isOtaMode
                      ? (isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5')
                      : (isDark ? 'rgba(201, 130, 109, 0.2)' : '#F9EBE6'),
                    border: state.forceUpdate
                      ? '1px solid rgba(239, 68, 68, 0.4)'
                      : isOtaMode
                      ? '1px solid rgba(16, 185, 129, 0.4)'
                      : (isDark ? '1px solid rgba(201, 130, 109, 0.4)' : '1px solid #EBC7BB'),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: state.forceUpdate ? '#dc2626' : isOtaMode ? modalStyle.emeraldColor : (isDark ? '#D88B74' : '#9C5B49'),
                    flexShrink: 0,
                  }}
                >
                  {state.forceUpdate ? <AlertCircle size={24} /> : isOtaMode ? <Zap size={23} /> : <Sparkles size={23} />}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      color: state.forceUpdate ? '#dc2626' : isOtaMode ? modalStyle.emeraldColor : (isDark ? '#D88B74' : '#9C5B49'),
                      letterSpacing: '0.05em',
                      lineHeight: 1.25,
                      marginBottom: '2px',
                    }}
                  >
                    {state.forceUpdate ? 'CRITICAL UPDATE REQUIRED' : isOtaMode ? '⚡ LIVE OTA WEB UPDATE' : 'HOSTELCARE IN-APP UPDATE'}
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.16rem', fontWeight: 800, color: modalStyle.color, fontFamily: modalStyle.fontTitle, lineHeight: 1.2 }}>
                    {state.forceUpdate ? 'Update Required to Continue' : isOtaMode ? 'Instant Live Update Ready' : 'New Version Available!'}
                  </h3>
                </div>
              </div>

              {/* Version Comparison Card */}
              <div
                style={{
                  background: modalStyle.cardBoxBg,
                  borderRadius: '14px',
                  padding: '0.75rem 0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '6px',
                  fontSize: '0.8rem',
                  marginBottom: '0.9rem',
                  border: modalStyle.cardBoxBorder,
                }}
              >
                <span style={{ color: modalStyle.subText }}>
                  Current: <strong style={{ color: modalStyle.color }}>v{state.currentVersion}</strong>
                </span>
                <span style={{ color: isDark ? '#D88B74' : '#9C5B49', fontWeight: 800 }}>→</span>
                <span style={{ color: isOtaMode ? modalStyle.emeraldColor : modalStyle.accentInfoColor, fontWeight: 800 }}>
                  Available: <strong>v{isOtaMode ? (state.otaVersion || state.latestVersion) : state.latestVersion}</strong>
                  {isOtaMode && (
                    <span
                      style={{
                        marginLeft: '6px',
                        fontSize: '0.68rem',
                        padding: '2px 7px',
                        borderRadius: '999px',
                        background: isDark ? 'rgba(52, 211, 153, 0.15)' : '#D1FAE5',
                        color: modalStyle.emeraldColor,
                      }}
                    >
                      Live Bundle
                    </span>
                  )}
                </span>
              </div>

              {/* Live OTA Progress Indicator when applying */}
              {isOtaDownloading && (
                <div
                  style={{
                    background: modalStyle.cardBoxBg,
                    border: modalStyle.cardBoxBorder,
                    borderRadius: '12px',
                    padding: '0.75rem 0.9rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 700, color: modalStyle.emeraldColor, marginBottom: '6px' }}>
                    <span>⚡ Downloading Live OTA Bundle...</span>
                    <span>{state?.otaProgress || 0}%</span>
                  </div>
                  <div style={{ height: '8px', background: modalStyle.progressTrackBg, borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${state?.otaProgress || 0}%`,
                        background: 'linear-gradient(90deg, #059669 0%, #10b981 100%)',
                        transition: 'width 0.2s ease',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Message */}
              <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: modalStyle.subText, lineHeight: 1.55 }}>
                {state.updateMessage || 'A new update for HostelCare is ready to install directly inside the app.'}
              </p>

              {/* Release Notes with Media (Screenshots / GIFs / Videos) */}
              {(state.releaseNotes || (state.releaseMedia && state.releaseMedia.length > 0)) && (
                <div
                  className="app-update-whats-new-box"
                  style={{
                    background: modalStyle.whatsNewBg,
                    borderRadius: '14px',
                    padding: '0.85rem 0.95rem',
                    marginBottom: '1rem',
                    border: modalStyle.whatsNewBorder,
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: isDark ? '#D88B74' : '#9C5B49',
                      marginBottom: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>✨ What's New:</span>
                    </span>
                    {((state.releaseNotes || '').split('\n').length > 4 || (state.releaseMedia && state.releaseMedia.length > 0)) && (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          color: modalStyle.subText,
                          background: modalStyle.pillBg,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontWeight: 600,
                        }}
                      >
                        ↕️ Scroll to view all
                      </span>
                    )}
                  </div>

                  {/* Scroller Box for Notes & Media */}
                  <div
                    style={{
                      maxHeight: 'min(195px, 26vh)',
                      overflowY: 'auto',
                      WebkitOverflowScrolling: 'touch',
                      overscrollBehavior: 'contain',
                      paddingRight: '4px',
                    }}
                  >
                    <ChangelogMediaRenderer
                      releaseNotes={state.releaseNotes}
                      releaseMedia={state.releaseMedia}
                      isDark={isDark}
                    />
                  </div>
                </div>
              )}

              {/* Security Checksum Verification Badge */}
              {state.apkSha256 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: modalStyle.emeraldColor,
                    marginBottom: '1rem',
                    padding: '0.45rem 0.7rem',
                    background: isDark ? 'rgba(52, 211, 153, 0.1)' : '#ECFDF5',
                    borderRadius: '10px',
                    border: isDark ? '1px solid rgba(52, 211, 153, 0.25)' : '1px solid #A7F3D0',
                  }}
                >
                  <ShieldCheck size={14} style={{ flexShrink: 0 }} />
                  <span>Verified SHA-256 Release Security Check</span>
                </div>
              )}

              {/* Download link configuration warning */}
              {state.apkDownloadError && (
                <div
                  style={{
                    background: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2',
                    border: isDark ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid #FECACA',
                    borderRadius: '10px',
                    padding: '0.65rem 0.85rem',
                    marginBottom: '1rem',
                    fontSize: '0.75rem',
                    color: isDark ? '#fca5a5' : '#b91c1c',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{state.apkDownloadError}</span>
                </div>
              )}

              {/* Action Buttons - Sticky at Bottom */}
              <div
                style={{
                  position: 'sticky',
                  bottom: '-1.25rem',
                  left: 0,
                  right: 0,
                  margin: '0.5rem -1.5rem -1.25rem -1.5rem',
                  padding: '0.85rem 1.5rem 1.15rem',
                  background: modalStyle.stickyFooterBg,
                  display: 'flex',
                  gap: '8px',
                  flexWrap: 'wrap',
                  zIndex: 20,
                  borderTop: modalStyle.stickyFooterBorder,
                  boxShadow: isDark ? '0 -10px 25px rgba(0, 0, 0, 0.4)' : '0 -10px 25px rgba(105, 93, 76, 0.08)',
                }}
              >
                {!state.forceUpdate && (
                  <button
                    type="button"
                    onClick={handleDismiss}
                    style={{
                      flex: '1 1 70px',
                      padding: '0.75rem',
                      borderRadius: '12px',
                      border: modalStyle.secondaryBtnBorder,
                      background: modalStyle.secondaryBtnBg,
                      color: modalStyle.secondaryBtnColor,
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    Later
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRecheck}
                  disabled={rechecking}
                  style={{
                    flex: '1 1 105px',
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: modalStyle.secondaryBtnBorder,
                    background: modalStyle.secondaryBtnBg,
                    color: modalStyle.accentBadgeColor,
                    fontWeight: 600,
                    fontSize: '0.825rem',
                    cursor: rechecking ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                  title="Check server again for latest update details"
                >
                  <RefreshCw size={14} style={{ animation: rechecking ? 'spin 0.8s linear infinite' : 'none' }} />
                  {rechecking ? 'Checking...' : 'Check Again'}
                </button>
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={isOtaDownloading}
                  style={{
                    flex: state.forceUpdate ? '2 1 180px' : '2 1 135px',
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: state.forceUpdate
                      ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
                      : isOtaMode
                      ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                      : modalStyle.actionBtnUpdateBg,
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                    cursor: isOtaDownloading ? 'not-allowed' : 'pointer',
                    boxShadow: state.forceUpdate
                      ? '0 4px 15px rgba(239, 68, 68, 0.4)'
                      : isOtaMode
                      ? '0 4px 15px rgba(16, 185, 129, 0.4)'
                      : modalStyle.actionBtnUpdateShadow,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  {isOtaMode ? <Zap size={16} /> : <Download size={16} />}
                  {isOtaDownloading
                    ? `Applying Live Update (${state?.otaProgress || 0}%)...`
                    : isOtaMode
                    ? '⚡ Apply Live Update'
                    : state.forceUpdate
                    ? 'Update Now (Required)'
                    : 'Update Now'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
