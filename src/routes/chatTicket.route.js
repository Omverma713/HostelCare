const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const requireSuperAdmin = require("../middleware/superAdmin.middleware");
const {
  createTicket,
  getTickets,
  getTicketById,
  getTicketMessages,
  sendTicketMessage,
  updateTicketStatus,
  rateTicket,
  editMessage,
  deleteMessage,
  getChatNotificationConfig,
  updateChatNotificationConfig,
  flushChatTicket,
  testChatPush,
} = require("../controllers/chatTicket.controller");
const {
  initChunkedAttachment,
  uploadAttachmentChunk,
  finalizeVideoAttachment,
  uploadChatAttachment,
  downloadChatAttachment,
  ackChatAttachmentDelivery,
} = require("../controllers/chatAttachment.controller");

// All chat ticket operations require authenticated user sessions
router.use(authMiddleware);

router.post("/test-push", testChatPush);
router.post("/tickets", createTicket);
router.get("/tickets", getTickets);
router.get("/tickets/:ticketId", getTicketById);
router.get("/tickets/:ticketId/messages", getTicketMessages);
router.post("/tickets/:ticketId/messages", sendTicketMessage);
router.patch("/tickets/:ticketId/messages/:messageId", editMessage);
router.delete("/tickets/:ticketId/messages/:messageId", deleteMessage);
router.patch("/tickets/:ticketId/status", updateTicketStatus);
router.delete("/tickets/:ticketId/flush", flushChatTicket);
router.post("/tickets/:ticketId/rating", rateTicket);

// Universal Mobile-First Temp-Relay File Attachments (any format up to 2 GB via 8MB chunked relay)
router.post("/attachments/init", initChunkedAttachment);
router.post("/attachments/chunk", uploadAttachmentChunk);
router.post("/attachments/finalize-video", finalizeVideoAttachment);
router.post("/attachments/upload", uploadChatAttachment);
router.get("/attachments/:fileId", downloadChatAttachment);
router.post("/attachments/:fileId/ack", ackChatAttachmentDelivery);

// Super Admin Dev Chat Notification Controls
router.get("/notifications/config", requireSuperAdmin, getChatNotificationConfig);
router.patch("/notifications/config", requireSuperAdmin, updateChatNotificationConfig);

module.exports = router;
