const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const { execFile } = require("child_process");
const multer = require("multer");
const ChatTicket = require("../models/chatTicket.model");
const ChatMessage = require("../models/chatMessage.model");

let FFMPEG_BIN = "ffmpeg";
try {
  const staticBin = require("ffmpeg-static");
  if (staticBin) FFMPEG_BIN = staticBin;
} catch (_) {}

const TEMP_RELAY_DIR = path.resolve(__dirname, "../../uploads/chat-temp-relay");
const MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB max attachment size
const MAX_CHUNK_BYTES = 12 * 1024 * 1024; // 8 MB raw chunk + framing/encryption overhead
const RELAY_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours max temporary retention

// In-memory registry of active chunked upload sessions (fileId -> { ticketId, userId, createdAt })
const pendingChunkSessions = new Map();
// Short-lived 1-time export tokens (token -> { filePath, fileName, mimeType, expiresAt })
const oneTimeExportTokens = new Map();

if (!fs.existsSync(TEMP_RELAY_DIR)) {
  fs.mkdirSync(TEMP_RELAY_DIR, { recursive: true });
}

function isValidFileId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
}

function getRelayFilePath(fileId) {
  if (!isValidFileId(fileId)) return null;
  const resolved = path.resolve(TEMP_RELAY_DIR, `${fileId}.enc`);
  if (!resolved.startsWith(TEMP_RELAY_DIR + path.sep)) return null;
  return resolved;
}

function deleteRelayFile(fileId) {
  try {
    pendingChunkSessions.delete(fileId);
    const filePath = getRelayFilePath(fileId);
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (_) {}
  return false;
}

// Background 48h TTL cleanup so temp-relay never accumulates stale files
const cleanupTimer = setInterval(() => {
  try {
    if (!fs.existsSync(TEMP_RELAY_DIR)) return;
    const now = Date.now();
    for (const [fid, sess] of pendingChunkSessions.entries()) {
      if (now - sess.createdAt > 6 * 60 * 60 * 1000) pendingChunkSessions.delete(fid);
    }
    for (const entry of fs.readdirSync(TEMP_RELAY_DIR)) {
      const fullPath = path.join(TEMP_RELAY_DIR, entry);
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > RELAY_TTL_MS) {
          fs.unlinkSync(fullPath);
        }
      } catch (_) {}
    }
  } catch (_) {}
}, 60 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

const singleUploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(TEMP_RELAY_DIR)) {
      fs.mkdirSync(TEMP_RELAY_DIR, { recursive: true });
    }
    cb(null, TEMP_RELAY_DIR);
  },
  filename: (req, _file, cb) => {
    const fileId = `att_${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    req.generatedFileId = fileId;
    cb(null, `${fileId}.enc`);
  },
});

const uploadSingleMiddleware = multer({
  storage: singleUploadStorage,
  limits: { fileSize: 105 * 1024 * 1024 },
}).single("file");

const uploadChunkMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHUNK_BYTES },
}).single("chunk");

async function authorizeTicketWriter(ticketId, user) {
  if (!ticketId) return { ok: false, status: 400, message: "ticketId is required." };
  const ticket = await ChatTicket.findOne({ ticketId }).select("student developer status").lean();
  if (!ticket) return { ok: false, status: 404, message: "Ticket not found." };

  const isStudent = String(ticket.student) === String(user.id);
  const isSuperAdmin = user.role === "superadmin";
  if (!isStudent && !isSuperAdmin) {
    return { ok: false, status: 403, message: "Unauthorized for this ticket." };
  }
  if (ticket.status === "resolved" && isStudent) {
    return { ok: false, status: 403, message: "Reopen ticket before sending attachments." };
  }
  return { ok: true, ticket };
}

/**
 * POST /api/v1/chat/attachments/init
 * Initializes a chunked GB-scale encrypted upload session.
 */
async function initChunkedAttachment(req, res) {
  try {
    const ticketId = typeof req.body?.ticketId === "string" ? req.body.ticketId.trim() : "";
    const fileSize = Number(req.body?.fileSize) || 0;

    if (fileSize <= 0 || fileSize > MAX_TOTAL_BYTES) {
      return res.status(400).json({
        success: false,
        message: "Attachment size must be between 1 byte and 2 GB.",
      });
    }

    const authz = await authorizeTicketWriter(ticketId, req.user);
    if (!authz.ok) {
      return res.status(authz.status).json({ success: false, message: authz.message });
    }

    const fileId = `att_${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const filePath = getRelayFilePath(fileId);
    if (!filePath) {
      return res.status(500).json({ success: false, message: "Failed to allocate relay path." });
    }

    fs.writeFileSync(filePath, Buffer.alloc(0));
    pendingChunkSessions.set(fileId, {
      ticketId,
      userId: String(req.user.id),
      createdAt: Date.now(),
    });

    return res.status(201).json({
      success: true,
      fileId,
      chunkSize: 8 * 1024 * 1024,
      expiresAt: new Date(Date.now() + RELAY_TTL_MS).toISOString(),
    });
  } catch (error) {
    console.error("[ChatAttachment] init error:", error);
    return res.status(500).json({ success: false, message: "Failed to initialize chunked upload." });
  }
}

/**
 * POST /api/v1/chat/attachments/chunk
 * Appends an 8MB encrypted framed chunk to the temporary relay file (bypasses proxy body limits).
 */
function uploadAttachmentChunk(req, res) {
  uploadChunkMiddleware(req, res, async (err) => {
    if (err) {
      const isTooLarge = err.code === "LIMIT_FILE_SIZE";
      return res.status(isTooLarge ? 413 : 400).json({
        success: false,
        message: isTooLarge ? "Chunk exceeds 12 MB limit." : "Failed to receive chunk.",
      });
    }

    try {
      const fileId = typeof req.body?.fileId === "string" ? req.body.fileId.trim() : "";
      const session = pendingChunkSessions.get(fileId);
      const filePath = getRelayFilePath(fileId);

      if (!session || !filePath || !req.file?.buffer) {
        return res.status(400).json({ success: false, message: "Invalid or expired upload session." });
      }

      if (session.userId !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: "Unauthorized chunk upload." });
      }

      const currentStat = fs.existsSync(filePath) ? fs.statSync(filePath) : { size: 0 };
      if (currentStat.size + req.file.buffer.length > MAX_TOTAL_BYTES + 64 * 1024 * 1024) {
        deleteRelayFile(fileId);
        return res.status(413).json({ success: false, message: "Attachment exceeds 2 GB maximum limit." });
      }

      await fs.promises.appendFile(filePath, req.file.buffer);
      return res.status(200).json({
        success: true,
        receivedBytes: currentStat.size + req.file.buffer.length,
      });
    } catch (error) {
      console.error("[ChatAttachment] chunk error:", error);
      return res.status(500).json({ success: false, message: "Failed to append chunk." });
    }
  });
}

/**
 * POST /api/v1/chat/attachments/upload (single-request fallback for smaller files)
 */
function uploadChatAttachment(req, res) {
  uploadSingleMiddleware(req, res, async (err) => {
    const cleanupUploaded = () => {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
    };

    if (err) {
      cleanupUploaded();
      const isTooLarge = err.code === "LIMIT_FILE_SIZE";
      return res.status(isTooLarge ? 413 : 400).json({
        success: false,
        message: isTooLarge ? "Single-shot upload exceeds 100 MB; use chunked upload." : "Failed to upload attachment.",
      });
    }

    try {
      const ticketId = typeof req.body?.ticketId === "string" ? req.body.ticketId.trim() : "";
      if (!ticketId || !req.file) {
        cleanupUploaded();
        return res.status(400).json({ success: false, message: "ticketId and file are required." });
      }

      const authz = await authorizeTicketWriter(ticketId, req.user);
      if (!authz.ok) {
        cleanupUploaded();
        return res.status(authz.status).json({ success: false, message: authz.message });
      }

      return res.status(201).json({
        success: true,
        fileId: req.generatedFileId,
        storedBytes: req.file.size,
        expiresAt: new Date(Date.now() + RELAY_TTL_MS).toISOString(),
      });
    } catch (error) {
      cleanupUploaded();
      console.error("[ChatAttachment] upload error:", error);
      return res.status(500).json({ success: false, message: "Failed to store temporary attachment." });
    }
  });
}

/**
 * GET /api/v1/chat/attachments/:fileId
 * High-speed streaming download (256 KB buffer + HTTP Range support) for authorized participants.
 */
async function downloadChatAttachment(req, res) {
  try {
    const { fileId } = req.params;
    const filePath = getRelayFilePath(fileId);
    if (!filePath) {
      return res.status(400).json({ success: false, message: "Invalid attachment id." });
    }

    const msg = await ChatMessage.findOne({ "attachment.fileId": fileId })
      .select("ticketId sender attachment")
      .lean();
    if (!msg) {
      return res.status(404).json({ success: false, message: "Attachment record not found." });
    }

    const ticket = await ChatTicket.findOne({ ticketId: msg.ticketId })
      .select("student developer")
      .lean();
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket not found." });
    }

    const isParticipant =
      String(ticket.student) === String(req.user.id) ||
      String(ticket.developer) === String(req.user.id) ||
      req.user.role === "superadmin";
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: "Unauthorized to access attachment." });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(410).json({
        success: false,
        code: "RELAY_EXPIRED_OR_DELIVERED",
        message: "Temporary server copy was already delivered or expired.",
      });
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const rangeHeader = req.headers.range;

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", 'attachment; filename="encrypted.bin"');
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "no-store");

    if (rangeHeader && /^bytes=\d+-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
      const start = parseInt(startStr, 10);
      const end = endStr ? Math.min(totalSize - 1, parseInt(endStr, 10)) : totalSize - 1;
      if (start < totalSize && start <= end) {
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
        res.setHeader("Content-Length", end - start + 1);
        return fs.createReadStream(filePath, { start, end, highWaterMark: 256 * 1024 }).pipe(res);
      }
    }

    res.setHeader("Content-Length", totalSize);
    return fs.createReadStream(filePath, { highWaterMark: 256 * 1024 }).pipe(res);
  } catch (error) {
    console.error("[ChatAttachment] download error:", error);
    return res.status(500).json({ success: false, message: "Failed to stream attachment." });
  }
}

/**
 * POST /api/v1/chat/attachments/:fileId/ack
 * Receiver confirms local phone save -> immediately deletes server temp copy (0 server storage).
 */
async function ackChatAttachmentDelivery(req, res) {
  try {
    const { fileId } = req.params;
    if (!isValidFileId(fileId)) {
      return res.status(400).json({ success: false, message: "Invalid attachment id." });
    }

    const msg = await ChatMessage.findOne({ "attachment.fileId": fileId }).select("ticketId sender attachment");
    if (!msg) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const ticket = await ChatTicket.findOne({ ticketId: msg.ticketId }).select("student developer").lean();
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket not found." });
    }

    const isParticipant =
      String(ticket.student) === String(req.user.id) ||
      String(ticket.developer) === String(req.user.id) ||
      req.user.role === "superadmin";
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: "Unauthorized." });
    }

    const isSender = String(msg.sender) === String(req.user.id);
    let deletedFromRelay = false;
    if (!isSender) {
      deletedFromRelay = deleteRelayFile(fileId);
      msg.attachment.relayedDeleted = true;
      await msg.save();
    }

    return res.status(200).json({
      success: true,
      relayedDeleted: deletedFromRelay || Boolean(msg.attachment.relayedDeleted),
    });
  } catch (error) {
    console.error("[ChatAttachment] ack error:", error);
    return res.status(500).json({ success: false, message: "Failed to acknowledge attachment." });
  }
}

/**
 * POST /api/v1/chat/attachments/finalize-video
 * Fast audio-only AAC transcode (-c:v copy -c:a aac -movflags +faststart) so any
 * desktop/VLC/MKV/MOV video plays with full sound inside Android WebView & Web browsers.
 */
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile(FFMPEG_BIN, args, { timeout: 5 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 }, (err, _stdout, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message));
      } else {
        resolve();
      }
    });
  });
}

async function finalizeVideoAttachment(req, res) {
  const fileId = typeof req.body?.fileId === "string" ? req.body.fileId.trim() : "";
  const rawExt = typeof req.body?.fileExt === "string" ? req.body.fileExt.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "mp4";
  const safeExt = ["mp4", "mkv", "mov", "webm", "avi", "m4v"].includes(rawExt) ? rawExt : "mp4";

  const session = pendingChunkSessions.get(fileId);
  const relayPath = getRelayFilePath(fileId);

  if (!session || !relayPath || !fs.existsSync(relayPath)) {
    return res.status(400).json({ success: false, message: "Invalid or expired video upload session." });
  }
  if (session.userId !== String(req.user.id)) {
    return res.status(403).json({ success: false, message: "Unauthorized video finalize request." });
  }

  const inPath = path.resolve(TEMP_RELAY_DIR, `${fileId}_raw.${safeExt}`);
  const outPath = path.resolve(TEMP_RELAY_DIR, `${fileId}_aac.mp4`);

  try {
    fs.renameSync(relayPath, inPath);

    try {
      // Fast path: keep original video track untouched, re-encode audio to stereo AAC + faststart
      await runFfmpeg([
        "-y",
        "-i", inPath,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "128k",
        "-ac", "2",
        "-movflags", "+faststart",
        outPath,
      ]);
    } catch (_) {
      // Fallback path if input video codec isn't MP4-copyable (e.g. VP8/VP9 .webm or .avi)
      await runFfmpeg([
        "-y",
        "-i", inPath,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "24",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "128k",
        "-ac", "2",
        "-movflags", "+faststart",
        outPath,
      ]);
    }

    fs.renameSync(outPath, relayPath);
    if (fs.existsSync(inPath)) fs.unlinkSync(inPath);
    const stat = fs.statSync(relayPath);

    return res.status(200).json({
      success: true,
      fileId,
      fileSize: stat.size,
      fileExt: "mp4",
      mimeType: "video/mp4",
      fileIv: "",
    });
  } catch (err) {
    console.warn("[ChatAttachment] ffmpeg finalize fallback:", err.message);
    try {
      if (!fs.existsSync(relayPath) && fs.existsSync(inPath)) {
        fs.renameSync(inPath, relayPath);
      }
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch (_) {}
    const stat = fs.existsSync(relayPath) ? fs.statSync(relayPath) : { size: 0 };
    return res.status(200).json({
      success: true,
      fileId,
      fileSize: stat.size,
      fileExt: safeExt,
      mimeType: safeExt === "webm" ? "video/webm" : "video/mp4",
      fileIv: "",
      transcoded: false,
    });
  }
}

const uploadExportTempMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      if (!fs.existsSync(TEMP_RELAY_DIR)) fs.mkdirSync(TEMP_RELAY_DIR, { recursive: true });
      cb(null, TEMP_RELAY_DIR);
    },
    filename: (_req, _file, cb) => {
      cb(null, `exp_${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 14)}.tmp`);
    },
  }),
  limits: { fileSize: 250 * 1024 * 1024 },
}).single("file");

/**
 * POST /api/v1/chat/attachments/export-temp (authenticated)
 * Creates a 2-minute single-use HTTPS download URL so Android WebView can hand off
 * decrypted files directly to the Android OS DownloadManager / Chrome Downloads.
 */
function createOneTimeExportUrl(req, res) {
  uploadExportTempMiddleware(req, res, (err) => {
    if (err || !req.file?.path) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
      return res.status(400).json({ success: false, message: "Failed to prepare mobile download." });
    }

    const rawName = typeof req.body?.fileName === "string" ? req.body.fileName.trim() : "hostelcare-file";
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 140) || "hostelcare-file";
    const mimeType = typeof req.body?.mimeType === "string" && req.body.mimeType.trim()
      ? req.body.mimeType.trim().slice(0, 120)
      : "application/octet-stream";

    const token = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "").slice(0, 16);
    const filePath = req.file.path;

    oneTimeExportTokens.set(token, {
      filePath,
      fileName: safeName,
      mimeType,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    // Auto-expire after 2 minutes if never fetched
    const timer = setTimeout(() => {
      const entry = oneTimeExportTokens.get(token);
      if (entry) {
        oneTimeExportTokens.delete(token);
        try { if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath); } catch (_) {}
      }
    }, 2 * 60 * 1000);
    if (timer.unref) timer.unref();

    return res.status(200).json({
      success: true,
      token,
      fileName: safeName,
    });
  });
}

/**
 * GET /api/v1/chat/attachments/export-dl/:token/:fileName
 * Single-use capability-token download for Android system DownloadManager, auto-deletes after stream.
 */
function streamOneTimeExport(req, res) {
  const { token } = req.params;
  const entry = typeof token === "string" ? oneTimeExportTokens.get(token) : null;
  if (!entry || Date.now() > entry.expiresAt || !fs.existsSync(entry.filePath)) {
    if (entry) {
      oneTimeExportTokens.delete(token);
      try { if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath); } catch (_) {}
    }
    return res.status(410).send("Download link expired. Please tap Save again.");
  }

  oneTimeExportTokens.delete(token);
  const stat = fs.statSync(entry.filePath);
  res.setHeader("Content-Type", entry.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${entry.fileName}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Length", stat.size);
  res.setHeader("Cache-Control", "no-store");

  const stream = fs.createReadStream(entry.filePath, { highWaterMark: 256 * 1024 });
  const cleanup = () => {
    try { if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath); } catch (_) {}
  };
  stream.on("close", cleanup);
  stream.on("error", cleanup);
  stream.pipe(res);
}

module.exports = {
  initChunkedAttachment,
  uploadAttachmentChunk,
  finalizeVideoAttachment,
  uploadChatAttachment,
  downloadChatAttachment,
  ackChatAttachmentDelivery,
  createOneTimeExportUrl,
  streamOneTimeExport,
  deleteRelayFile,
};
