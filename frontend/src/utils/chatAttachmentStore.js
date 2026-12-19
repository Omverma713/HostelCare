import { encryptFramedChunk, decryptFramedPayload, decryptBinaryBuffer } from './e2eeCrypto';

const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? 'https://api.hostelcare.live/api/v1' : '/api/v1');

const DB_NAME = 'hc_chat_attachments_v1';
const STORE_NAME = 'files';
const INDEXEDDB_SAFE_MAX_BYTES = 250 * 1024 * 1024; // 250 MB safe WebView IndexedDB cache cap

function openAttachmentDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'fileId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open attachment DB'));
  });
}

export async function saveAttachmentLocal({ fileId, blob, fileName, fileExt, mimeType, fileSize }) {
  if (!blob || blob.size > INDEXEDDB_SAFE_MAX_BYTES) return false;
  try {
    const db = await openAttachmentDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        fileId,
        blob,
        fileName,
        fileExt,
        mimeType,
        fileSize,
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (err) {
    console.warn('[AttachmentStore] saveAttachmentLocal skipped (quota/size):', err?.message);
    return false;
  }
}

export async function getAttachmentLocal(fileId) {
  if (!fileId) return null;
  try {
    const db = await openAttachmentDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(fileId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    return null;
  }
}

function postChunkWithProgress(fileId, chunkBlob, token, onChunkLoaded, abortCtrlRef) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (abortCtrlRef) abortCtrlRef.current = () => xhr.abort();

    xhr.open('POST', `${API_BASE}/chat/attachments/chunk`, true);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && typeof onChunkLoaded === 'function') {
        onChunkLoaded(ev.loaded);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.success) {
          resolve(data);
        } else {
          reject(new Error(data.message || `Chunk upload failed (${xhr.status})`));
        }
      } catch (_) {
        reject(new Error(`Chunk upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during chunk upload'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));

    const formData = new FormData();
    formData.append('fileId', fileId);
    formData.append('chunk', chunkBlob, 'chunk.bin');
    xhr.send(formData);
  });
}

export function isVideoFileMeta(file) {
  const mime = String(file?.type || '').toLowerCase();
  const ext = String(file?.name?.split('.').pop() || '').toLowerCase();
  return mime.startsWith('video/') || ['mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v'].includes(ext);
}

/**
 * Captures a crisp 360px JPEG frame from a video File/Blob (~8-15 KB)
 * so both sender & receiver see a real video frame instead of Android's grey oval poster.
 */
export function captureVideoThumbnail(fileOrBlob) {
  return new Promise((resolve) => {
    if (!fileOrBlob || typeof document === 'undefined') {
      resolve('');
      return;
    }
    const url = URL.createObjectURL(fileOrBlob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (dataUrl = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      try { video.load(); } catch (_) {}
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };

    const timer = setTimeout(() => finish(''), 3500);

    video.onloadeddata = () => {
      try {
        const targetTime = Number.isFinite(video.duration) && video.duration > 0.6 ? 0.35 : 0.05;
        video.currentTime = targetTime;
      } catch (_) {
        finish('');
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 360;
        const vh = video.videoHeight || 200;
        const maxW = 360;
        const scale = Math.min(1, maxW / vw);
        const w = Math.max(1, Math.round(vw * scale));
        const h = Math.max(1, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        finish(dataUrl && dataUrl.startsWith('data:image/') ? dataUrl : '');
      } catch (_) {
        finish('');
      }
    };

    video.onerror = () => finish('');
    video.src = url;
  });
}

/**
 * Memory-safe 8 MB chunked upload supporting up to 2 GB with live % + MB/s speed.
 * Videos automatically run fast AAC audio compatibility transcoding (-c:v copy -c:a aac)
 * so desktop/VLC/MKV recordings play with 100% sound on Android WebView.
 */
export async function uploadFileChunkedE2EE({ file, ticketId, e2eeSalt, onProgress, abortRef }) {
  const token = localStorage.getItem('token');
  const videoCompat = isVideoFileMeta(file);
  const fileExt = String(file?.name?.split('.').pop() || '').toLowerCase();
  const thumbPromise = videoCompat ? captureVideoThumbnail(file) : Promise.resolve('');

  const initRes = await fetch(`${API_BASE}/chat/attachments/init`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ ticketId, fileSize: file.size }),
  });

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData.success) {
    throw new Error(initData.message || 'Failed to initialize upload');
  }

  const { fileId, chunkSize = 8 * 1024 * 1024, expiresAt } = initData;
  const totalBytes = file.size || 1;
  let uploadedRawBytes = 0;
  const startedAt = performance.now();

  for (let offset = 0; offset < totalBytes; offset += chunkSize) {
    const end = Math.min(totalBytes, offset + chunkSize);
    const slice = file.slice(offset, end);
    const chunkBlob = videoCompat
      ? slice
      : await encryptFramedChunk(new Uint8Array(await slice.arrayBuffer()), ticketId, e2eeSalt);

    const chunkRawSize = end - offset;
    await postChunkWithProgress(
      fileId,
      chunkBlob,
      token,
      (loadedInChunk) => {
        if (typeof onProgress === 'function') {
          const approxDone = Math.min(totalBytes, uploadedRawBytes + Math.min(chunkRawSize, loadedInChunk));
          const pct = Math.min(videoCompat ? 96 : 99, Math.round((approxDone / totalBytes) * 100));
          const elapsedSec = Math.max(0.15, (performance.now() - startedAt) / 1000);
          const mbps = Number((approxDone / (1024 * 1024) / elapsedSec).toFixed(1));
          onProgress({ pct, mbps });
        }
      },
      abortRef
    );

    uploadedRawBytes = end;
    if (typeof onProgress === 'function') {
      const pct = Math.min(videoCompat ? 97 : 100, Math.round((uploadedRawBytes / totalBytes) * 100));
      const elapsedSec = Math.max(0.15, (performance.now() - startedAt) / 1000);
      const mbps = Number((uploadedRawBytes / (1024 * 1024) / elapsedSec).toFixed(1));
      onProgress({ pct, mbps });
    }
  }

  if (videoCompat) {
    const finRes = await fetch(`${API_BASE}/chat/attachments/finalize-video`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ fileId, fileExt }),
    });
    const finData = await finRes.json().catch(() => ({}));
    const thumb = await thumbPromise;
    if (typeof onProgress === 'function') onProgress({ pct: 100, mbps: 0 });
    return {
      fileId,
      fileIv: '',
      fileExt: finData.fileExt || fileExt || 'mp4',
      mimeType: finData.mimeType || 'video/mp4',
      fileSize: finData.fileSize || file.size,
      thumb,
      expiresAt,
    };
  }

  return { fileId, fileIv: 'FRAMED_V1', fileExt, mimeType: file.type, fileSize: file.size, expiresAt };
}

/**
 * High-speed streaming download + live per-chunk decryption + MB/s speed tracking.
 */
export function inferMimeType(fileExt = '', fallbackMime = '') {
  if (fallbackMime && fallbackMime !== 'application/octet-stream') return fallbackMime;
  const ext = String(fileExt || '').replace(/^\./, '').toLowerCase();
  const map = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    csv: 'text/csv',
    txt: 'text/plain',
    md: 'text/markdown',
    json: 'application/json',
    xml: 'application/xml',
    html: 'text/html',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    apk: 'application/vnd.android.package-archive',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
  };
  return map[ext] || fallbackMime || 'application/octet-stream';
}

export async function downloadAndDecryptAttachment({
  fileId,
  fileIv,
  fileName,
  fileExt,
  mimeType,
  fileSize,
  ticketId,
  e2eeSalt,
  isMine,
  onProgress,
  abortCtrlRef,
}) {
  const token = localStorage.getItem('token');
  const controller = new AbortController();
  if (abortCtrlRef) abortCtrlRef.current = () => controller.abort();

  const response = await fetch(`${API_BASE}/chat/attachments/${encodeURIComponent(fileId)}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: controller.signal,
  });

  if (!response.ok) {
    let msg = `Download failed (${response.status})`;
    try {
      const parsed = await response.json();
      if (parsed?.message) msg = parsed.message;
    } catch (_) {}
    throw new Error(msg);
  }

  const totalHeader = Number(response.headers.get('content-length')) || fileSize || 1;
  const startedAt = performance.now();
  let receivedBytes = 0;

  const emitProg = (forcePct = null) => {
    if (typeof onProgress !== 'function') return;
    const elapsedSec = Math.max(0.15, (performance.now() - startedAt) / 1000);
    const mbps = Number((receivedBytes / (1024 * 1024) / elapsedSec).toFixed(1));
    const pct = forcePct !== null ? forcePct : Math.min(97, Math.round((receivedBytes / totalHeader) * 100));
    onProgress({ pct, mbps });
  };

  let finalBlob = null;

  if (fileIv === 'FRAMED_V1' && response.body?.getReader) {
    const reader = response.body.getReader();
    const decryptedParts = [];
    let pending = new Uint8Array(0);

    while (true) {
      const { done, value } = await reader.read();
      if (value && value.byteLength > 0) {
        receivedBytes += value.byteLength;
        const merged = new Uint8Array(pending.byteLength + value.byteLength);
        merged.set(pending, 0);
        merged.set(value, pending.byteLength);
        pending = merged;

        // Parse & decrypt complete frames immediately to keep RAM low
        while (pending.byteLength >= 8) {
          const isMagic =
            pending[0] === 0x48 &&
            pending[1] === 0x43 &&
            pending[2] === 0x31 &&
            pending[3] === 0x21;
          if (!isMagic) {
            throw new Error('Corrupted attachment stream header.');
          }
          const payloadLen = new DataView(pending.buffer, pending.byteOffset, 8).getUint32(4, true);
          if (pending.byteLength < 8 + payloadLen) break;

          const payload = pending.slice(8, 8 + payloadLen);
          pending = pending.slice(8 + payloadLen);

          const plainBuf = await decryptFramedPayload(payload, ticketId, e2eeSalt);
          decryptedParts.push(new Blob([plainBuf]));
        }
        emitProg();
      }
      if (done) break;
    }

    if (pending.byteLength > 0) {
      throw new Error('Incomplete attachment stream.');
    }

    const resolvedMime = inferMimeType(fileExt, mimeType);
    finalBlob = new Blob(decryptedParts, { type: resolvedMime });
  } else if (!fileIv && response.body?.getReader) {
    // High-speed streaming download for AAC-compatible video files
    const reader = response.body.getReader();
    const parts = [];
    while (true) {
      const { done, value } = await reader.read();
      if (value && value.byteLength > 0) {
        receivedBytes += value.byteLength;
        parts.push(new Blob([value]));
        emitProg();
      }
      if (done) break;
    }
    const resolvedMime = inferMimeType(fileExt, mimeType);
    finalBlob = new Blob(parts, { type: resolvedMime });
  } else {
    // Legacy single-IV or non-streaming fallback
    const buf = await response.arrayBuffer();
    receivedBytes = buf.byteLength;
    emitProg();
    const plainBuf = fileIv
      ? await decryptBinaryBuffer(buf, fileIv, ticketId, e2eeSalt)
      : buf;
    const resolvedMime = inferMimeType(fileExt, mimeType);
    finalBlob = new Blob([plainBuf], { type: resolvedMime });
  }

  const savedInIdb = await saveAttachmentLocal({
    fileId,
    blob: finalBlob,
    fileName,
    fileExt,
    mimeType: finalBlob.type,
    fileSize: fileSize || finalBlob.size,
  });

  emitProg(100);

  // For >250 MB files that exceed WebView IndexedDB cap, immediately save to device Downloads
  if (!savedInIdb) {
    openOrSaveAttachment({ blob: finalBlob, fileName });
  }

  if (!isMine) {
    fetch(`${API_BASE}/chat/attachments/${encodeURIComponent(fileId)}/ack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }).catch(() => {});
  }

  return {
    fileId,
    blob: finalBlob,
    fileName,
    fileExt,
    mimeType: finalBlob.type,
    fileSize: fileSize || finalBlob.size,
    savedInIdb,
  };
}

function uint8ToBase64(bytes) {
  let binary = '';
  const step = 8192;
  for (let i = 0; i < bytes.byteLength; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + step, bytes.byteLength)));
  }
  return btoa(binary);
}

export async function openOrSaveAttachment(record) {
  if (!record?.blob) return { method: 'none' };
  const resolvedType = inferMimeType(record.fileExt, record.mimeType || record.blob.type);
  const typedBlob =
    record.blob.type === resolvedType
      ? record.blob
      : new Blob([record.blob], { type: resolvedType });

  // 1. Native Android Capacitor FileBridgePlugin (saves to Downloads/HostelCare + opens in native app!)
  try {
    const FileBridge = window?.Capacitor?.Plugins?.FileBridgePlugin;
    if (FileBridge && typeof FileBridge.beginWrite === 'function') {
      const { token } = await FileBridge.beginWrite({ fileName: record.fileName || 'hostelcare-file' });
      const chunkSize = 512 * 1024; // 512 KB base64 chunks
      const total = typedBlob.size;
      for (let offset = 0; offset < total; offset += chunkSize) {
        const slice = typedBlob.slice(offset, Math.min(total, offset + chunkSize));
        const buf = new Uint8Array(await slice.arrayBuffer());
        await FileBridge.appendChunk({ token, base64Chunk: uint8ToBase64(buf) });
      }
      const res = await FileBridge.finishWrite({
        token,
        fileName: record.fileName || 'hostelcare-file',
        mimeType: resolvedType,
        openAfterSave: true,
      });
      return { method: 'native', ...res };
    }
  } catch (err) {
    console.warn('[AttachmentStore] FileBridgePlugin notice:', err?.message);
  }

  // 2. Capacitor Mobile without FileBridgePlugin yet -> 1-time HTTPS export URL for Android OS DownloadManager
  try {
    const isNative = Boolean(window?.Capacitor?.isNativePlatform?.());
    if (isNative && typedBlob.size <= 245 * 1024 * 1024) {
      const jwt = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('fileName', record.fileName || 'hostelcare-file');
      formData.append('mimeType', resolvedType);
      formData.append('file', typedBlob, record.fileName || 'hostelcare-file');

      const expRes = await fetch(`${API_BASE}/chat/attachments/export-temp`, {
        method: 'POST',
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
        body: formData,
      });
      const expData = await expRes.json().catch(() => ({}));
      if (expRes.ok && expData.success && expData.token) {
        const dlUrl = `${API_BASE}/chat/attachments/export-dl/${encodeURIComponent(expData.token)}/${encodeURIComponent(expData.fileName || record.fileName || 'file')}`;
        window.open(dlUrl, '_system');
        return { method: 'system_download', url: dlUrl };
      }
    }
  } catch (err) {
    console.warn('[AttachmentStore] export-temp fallback error:', err?.message);
  }

  // 3. Mobile Web Share fallback (non-Capacitor mobile browsers)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const fileObj = new File([typedBlob], record.fileName || 'hostelcare-attachment', { type: resolvedType });
      if (!navigator.canShare || navigator.canShare({ files: [fileObj] })) {
        await navigator.share({ files: [fileObj], title: record.fileName || 'HostelCare Media' });
        return { method: 'share' };
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') return { method: 'cancelled' };
  }

  // 3. Desktop Browser Blob Download
  const url = URL.createObjectURL(typedBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.fileName || 'hostelcare-attachment';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return { method: 'browser' };
}

export function getExtensionBadgeMeta(ext = '') {
  const clean = String(ext || '').replace(/^\./, '').toUpperCase().slice(0, 5) || 'FILE';
  const map = {
    PKT: { bg: '#7C3AED', label: 'PKT' },
    APK: { bg: '#059669', label: 'APK' },
    MP4: { bg: '#E11D48', label: 'MP4' },
    WEBM: { bg: '#E11D48', label: 'WEBM' },
    MOV: { bg: '#E11D48', label: 'MOV' },
    MKV: { bg: '#E11D48', label: 'MKV' },
    MP3: { bg: '#D97706', label: 'MP3' },
    WAV: { bg: '#D97706', label: 'WAV' },
    OGG: { bg: '#D97706', label: 'OGG' },
    PDF: { bg: '#DC2626', label: 'PDF' },
    DOC: { bg: '#2563EB', label: 'DOC' },
    DOCX: { bg: '#2563EB', label: 'DOCX' },
    XLS: { bg: '#16A34A', label: 'XLS' },
    XLSX: { bg: '#16A34A', label: 'XLSX' },
    PPTX: { bg: '#EA580C', label: 'PPTX' },
    ZIP: { bg: '#B45309', label: 'ZIP' },
    RAR: { bg: '#B45309', label: 'RAR' },
    TXT: { bg: '#475569', label: 'TXT' },
    PY: { bg: '#0284C7', label: 'PY' },
    JS: { bg: '#CA8A04', label: 'JS' },
  };
  return map[clean] || { bg: '#475569', label: clean };
}
