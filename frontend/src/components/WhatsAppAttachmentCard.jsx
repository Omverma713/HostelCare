import React, { useState, useEffect, useRef } from 'react';
import {
  getAttachmentLocal,
  downloadAndDecryptAttachment,
  openOrSaveAttachment,
  getExtensionBadgeMeta,
} from '../utils/chatAttachmentStore';

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i >= 2 ? 1 : 0))} ${sizes[i]}`;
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
  const abortRef = useRef(null);

  const fileId = attachment?.fileId || '';
  const fileName = attachment?.fileName || 'Attachment';
  const fileExt = (attachment?.fileExt || fileName.split('.').pop() || '').toUpperCase();
  const mimeType = attachment?.mimeType || '';
  const fileSize = attachment?.fileSize || 0;
  const badge = getExtensionBadgeMeta(fileExt);

  const isVideo =
    mimeType.startsWith('video/') || ['MP4', 'WEBM', 'MOV', 'MKV'].includes(fileExt);
  const isAudio =
    mimeType.startsWith('audio/') || ['MP3', 'WAV', 'OGG', 'M4A'].includes(fileExt);

  // Check local IndexedDB cache on mount (zero server calls if already on phone!)
  useEffect(() => {
    let active = true;
    if (!fileId) return undefined;
    getAttachmentLocal(fileId).then((rec) => {
      if (!active || !rec?.blob) return;
      setLocalRecord(rec);
      if (isVideo || isAudio) {
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(rec.blob);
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

  const handleDownload = async () => {
    if (downloading || isPendingUpload) return;
    if (localRecord) {
      openOrSaveAttachment(localRecord);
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
  const circumference = 100.53; // 2 * Math.PI * 16
  const dashOffset = circumference - (circumference * Math.max(4, Math.min(100, activePct))) / 100;

  return (
    <div className="wa-file-card">
      {/* Inline Video / Audio Player once saved locally */}
      {localRecord && objectUrl && isVideo && (
        <div className="wa-file-media-box">
          <video
            src={objectUrl}
            controls
            playsInline
            preload="metadata"
            className="wa-file-video-player"
          />
        </div>
      )}

      {localRecord && objectUrl && isAudio && (
        <div className="wa-file-media-box">
          <audio src={objectUrl} controls preload="metadata" className="wa-file-audio-player" />
        </div>
      )}

      {/* Main WhatsApp Document Row */}
      <div
        className="wa-file-row"
        onClick={handleDownload}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleDownload();
        }}
      >
        {/* Dynamic Color Extension Badge */}
        <div className="wa-file-ext-badge" style={{ background: badge.bg }}>
          <span>{badge.label}</span>
        </div>

        {/* File Name + Size / Status */}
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

        {/* WhatsApp Circular Progress / Download Button */}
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
              title="Save / Open file"
              aria-label="Save or open file"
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
    </div>
  );
}
