const ChatTicket = require("../models/chatTicket.model");
const ChatMessage = require("../models/chatMessage.model");
const User = require("../models/user.model");

/**
 * POST /api/v1/chat/tickets
 * Creates a new support ticket and automatically assigns a developer (SuperAdmin)
 */
async function createTicket(req, res) {
  try {
    const student = req.user;
    const { subject, category = "Technical Help", priority = "medium", initialEncryptedMessage, iv } = req.body;

    if (!subject || !subject.trim()) {
      return res.status(400).json({
        success: false,
        message: "Subject is required to open a support ticket.",
      });
    }

    // 1. Allot Developer (Super Admin)
    const developers = await User.find({
      role: "superadmin",
      accountStatus: { $ne: "deactivated" },
    }).select("_id name role");

    let allottedDev = null;
    if (developers.length > 0) {
      // Randomly allocate among available developers / superadmins
      const randomIndex = Math.floor(Math.random() * developers.length);
      allottedDev = developers[randomIndex];
    } else {
      // Fallback: search for any staff user
      allottedDev = await User.findOne({ role: { $in: ["superadmin", "superintendent"] } });
    }

    if (!allottedDev) {
      allottedDev = {
        _id: student.id || student._id,
        name: "Lead System Developer",
        role: "superadmin",
      };
    }

    // 2. Generate unique TKT-XXXXXX ID
    const ticketId = await ChatTicket.generateTicketId();

    const ticket = await ChatTicket.create({
      ticketId,
      student: student.id || student._id,
      studentName: student.name || "Student",
      studentRegNo: student.registrationNumber || "UNKNOWN",
      studentHostel: student.hostel || "BH-1",
      studentRoom: student.roomNumber || "",
      developer: allottedDev._id,
      developerName: allottedDev.name || "Dev Support",
      developerRole: allottedDev.role || "superadmin",
      subject: subject.trim(),
      category,
      priority,
      status: "open",
      unreadStudent: 0,
      unreadDeveloper: 1,
      lastMessage: {
        preview: "New ticket opened",
        senderRole: student.role || "student",
        senderName: student.name || "Student",
        at: new Date(),
      },
    });

    // 3. Create initial encrypted message if provided
    if (initialEncryptedMessage && iv) {
      await ChatMessage.create({
        ticketId,
        sender: student.id || student._id,
        senderRole: student.role || "student",
        senderName: student.name || "Student",
        encryptedContent: initialEncryptedMessage,
        iv,
        contentType: "text",
        read: false,
      });

      ticket.lastMessage.preview = "Initial message sent";
      await ticket.save();
    }

    return res.status(201).json({
      success: true,
      message: `Support ticket ${ticketId} created and developer ${ticket.developerName} assigned.`,
      ticket,
    });
  } catch (error) {
    console.error("createTicket error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create support ticket",
      error: error.message,
    });
  }
}

/**
 * GET /api/v1/chat/tickets
 * Lists tickets for the authenticated user (students see own tickets, developers see all)
 */
async function getTickets(req, res) {
  try {
    const user = req.user;
    const isDeveloper = user.role === "superadmin";
    const { status, search } = req.query;

    const query = {};
    if (!isDeveloper) {
      // Students see only their own tickets
      query.student = user.id || user._id;
    }

    if (typeof status === "string" && status.trim() && status !== "all") {
      query.status = status.trim();
    }

    if (typeof search === "string" && search.trim()) {
      const escaped = search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      query.$or = [
        { ticketId: regex },
        { subject: regex },
        { studentName: regex },
        { studentRegNo: regex },
      ];
    }

    const tickets = await ChatTicket.find(query)
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: tickets.length,
      tickets,
    });
  } catch (error) {
    console.error("getTickets error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch tickets",
      error: error.message,
    });
  }
}

/**
 * GET /api/v1/chat/tickets/:ticketId
 * Retrieves ticket details
 */
async function getTicketById(req, res) {
  try {
    const { ticketId } = req.params;
    const user = req.user;

    const ticket = await ChatTicket.findOne({ ticketId }).lean();
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: `Ticket ${ticketId} not found.`,
      });
    }

    const isStudent = String(ticket.student) === String(user.id || user._id);
    const isDeveloper = user.role === "superadmin";

    if (!isStudent && !isDeveloper) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You are not a participant on this ticket.",
      });
    }

    return res.status(200).json({
      success: true,
      ticket,
    });
  } catch (error) {
    console.error("getTicketById error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve ticket details",
      error: error.message,
    });
  }
}

/**
 * GET /api/v1/chat/tickets/:ticketId/messages
 * Retrieves encrypted chat history for a ticket and marks messages as read
 */
async function getTicketMessages(req, res) {
  try {
    const { ticketId } = req.params;
    const user = req.user;

    const ticket = await ChatTicket.findOne({ ticketId });
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: `Ticket ${ticketId} not found.`,
      });
    }

    const isStudent = String(ticket.student) === String(user.id || user._id);
    const isDeveloper = user.role === "superadmin";

    if (!isStudent && !isDeveloper) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You cannot read messages from this ticket.",
      });
    }

    const messages = await ChatMessage.find({ ticketId })
      .sort({ createdAt: 1 })
      .lean();

    // Reset unread counters and stacked notification previews on ticket
    if (isStudent && ticket.unreadStudent > 0) {
      ticket.unreadStudent = 0;
      ticket.unreadPreviews = [];
      await ticket.save();
      await ChatMessage.updateMany(
        { ticketId, senderRole: { $ne: "student" }, read: false },
        { $set: { read: true, readAt: new Date(), delivered: true, deliveredAt: new Date() } }
      );
    } else if (isDeveloper && ticket.unreadDeveloper > 0) {
      ticket.unreadDeveloper = 0;
      ticket.unreadPreviews = [];
      await ticket.save();
      await ChatMessage.updateMany(
        { ticketId, senderRole: "student", read: false },
        { $set: { read: true, readAt: new Date(), delivered: true, deliveredAt: new Date() } }
      );
    }

    return res.status(200).json({
      success: true,
      ticketId,
      e2eeSalt: ticket.e2eeSalt,
      count: messages.length,
      messages,
    });
  } catch (error) {
    console.error("getTicketMessages error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch chat messages",
      error: error.message,
    });
  }
}

/**
 * PATCH /api/v1/chat/tickets/:ticketId/status
 * Updates status of the ticket (open, in_progress, resolved, closed)
 */
async function updateTicketStatus(req, res) {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;
    const user = req.user;

    const validStatuses = ["open", "in_progress", "resolved", "closed"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status: ${status}. Must be one of: ${validStatuses.join(", ")}`,
      });
    }

    const ticket = await ChatTicket.findOne({ ticketId });
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: `Ticket ${ticketId} not found.`,
      });
    }

    const isStudent = String(ticket.student) === String(user.id || user._id);
    const isDeveloper = user.role === "superadmin";

    if (!isStudent && !isDeveloper) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Not authorized to modify this ticket.",
      });
    }

    // Requirement: ONLY Super Admin can mark a ticket as resolved
    if (status === "resolved" && !isDeveloper) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin has permission to mark tickets as resolved.",
      });
    }

    ticket.status = status;
    if (status === "resolved" || status === "closed") {
      ticket.resolvedAt = new Date();
    } else if (status === "open" || status === "in_progress") {
      ticket.resolvedAt = null;
    }
    await ticket.save();

    return res.status(200).json({
      success: true,
      message: `Ticket ${ticketId} status updated to ${status}.`,
      ticket,
    });
  } catch (error) {
    console.error("updateTicketStatus error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update ticket status",
      error: error.message,
    });
  }
}

/**
 * DELETE /api/v1/chat/tickets/:ticketId/flush
 * Permanently flushes a resolved ticket and its messages to free up storage and server memory.
 */
async function flushChatTicket(req, res) {
  try {
    const { ticketId } = req.params;
    const user = req.user;

    if (user.role !== "superadmin") {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin is authorized to flush support tickets.",
      });
    }

    const ticket = await ChatTicket.findOne({ ticketId });
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: `Ticket ${ticketId} not found.`,
      });
    }

    const attachmentMsgs = await ChatMessage.find({ ticketId, "attachment.fileId": { $ne: "" } })
      .select("attachment.fileId")
      .lean();
    if (attachmentMsgs.length > 0) {
      const { deleteRelayFile } = require("./chatAttachment.controller");
      for (const m of attachmentMsgs) {
        if (m.attachment?.fileId) deleteRelayFile(m.attachment.fileId);
      }
    }

    const delMessages = await ChatMessage.deleteMany({ ticketId });
    await ChatTicket.deleteOne({ ticketId });

    try {
      const { getChatIO } = require("../sockets/chatSocket");
      const io = getChatIO ? getChatIO() : null;
      if (io) {
        io.to(`room_${ticketId}`).emit("ticket_flushed", {
          ticketId,
          message: "Ticket permanently purged by Super Admin.",
        });
      }
    } catch (socketErr) {
      console.warn("Socket broadcast error during ticket flush:", socketErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `Ticket ${ticketId} and ${delMessages.deletedCount || 0} messages permanently purged. Storage & memory freed.`,
      deletedCount: delMessages.deletedCount || 0,
    });
  } catch (error) {
    console.error("flushChatTicket error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to flush ticket",
      error: error.message,
    });
  }
}

/**
 * POST /api/v1/chat/tickets/:ticketId/rating
 * Student rates the resolution of their ticket
 */
async function rateTicket(req, res) {
  try {
    const { ticketId } = req.params;
    const { score, feedback } = req.body;
    const user = req.user;

    const ticket = await ChatTicket.findOne({ ticketId });
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket not found" });
    }

    if (String(ticket.student) !== String(user.id || user._id)) {
      return res.status(403).json({ success: false, message: "Only the ticket owner can submit a rating." });
    }

    ticket.rating = {
      score: Math.max(1, Math.min(5, Number(score) || 5)),
      feedback: feedback ? String(feedback).slice(0, 500) : "",
      givenAt: new Date(),
    };
    await ticket.save();

    return res.status(200).json({
      success: true,
      message: "Thank you for rating your developer support experience!",
      ticket,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * POST /api/v1/chat/tickets/:ticketId/messages
 * Sends an encrypted message via REST API
 */
async function sendTicketMessage(req, res) {
  try {
    const { ticketId } = req.params;
    const { encryptedContent, iv, authTag = "", contentType = "text", previewText = "", mediaSize = 0, attachment = null } = req.body;
    const user = req.user;

    if (!ticketId || !encryptedContent || !iv) {
      return res.status(400).json({
        success: false,
        message: "ticketId, encryptedContent, and iv are required.",
      });
    }

    const ticket = await ChatTicket.findOne({ ticketId });
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: `Ticket ${ticketId} not found.`,
      });
    }

    const isStudent = String(ticket.student) === String(user.id || user._id);
    const isDeveloper = user.role === "superadmin";

    if (!isStudent && !isDeveloper) {
      return res.status(403).json({
        success: false,
        message: "Unauthorized to send messages in this ticket.",
      });
    }

    if (ticket.status === "resolved" && isStudent) {
      return res.status(403).json({
        success: false,
        message: "This ticket has been marked as resolved by Support. Please reopen the ticket to send messages.",
      });
    }

    const safeAttachment =
      contentType === "file" && attachment && typeof attachment === "object"
        ? {
            fileId: typeof attachment.fileId === "string" ? attachment.fileId.trim().slice(0, 80) : "",
            fileName: typeof attachment.fileName === "string" ? attachment.fileName.trim().slice(0, 180) : "file",
            fileExt: typeof attachment.fileExt === "string" ? attachment.fileExt.trim().toLowerCase().slice(0, 16) : "",
            mimeType: typeof attachment.mimeType === "string" ? attachment.mimeType.trim().slice(0, 120) : "application/octet-stream",
            fileSize: Number(attachment.fileSize) || 0,
            fileIv: typeof attachment.fileIv === "string" ? attachment.fileIv.trim().slice(0, 64) : "",
            thumb: typeof attachment.thumb === "string" && attachment.thumb.startsWith("data:image/") ? attachment.thumb.slice(0, 50000) : "",
            relayedDeleted: false,
            expiresAt: attachment.expiresAt ? new Date(attachment.expiresAt) : new Date(Date.now() + 48 * 60 * 60 * 1000),
          }
        : undefined;

    const message = await ChatMessage.create({
      ticketId,
      sender: user.id || user._id,
      senderRole: user.role,
      senderName: user.name,
      encryptedContent,
      iv,
      authTag: authTag || "",
      contentType,
      mediaSize: Number(mediaSize) || safeAttachment?.fileSize || 0,
      ...(safeAttachment ? { attachment: safeAttachment } : {}),
      read: false,
      delivered: false,
    });

    const currentPreview = previewText && previewText.trim()
      ? (contentType === "image" ? (previewText.startsWith("📷") ? previewText : `📷 ${previewText}`) : previewText.trim())
      : (contentType === "image" ? "📷 Image" : contentType === "file" ? `📎 ${safeAttachment?.fileName || "Attachment"}` : "New message");

    ticket.lastMessage = {
      preview: currentPreview,
      senderRole: user.role,
      senderName: user.name,
      at: new Date(),
    };

    const prevUnread = isStudent ? ticket.unreadDeveloper : ticket.unreadStudent;
    if (!prevUnread || prevUnread <= 0 || !Array.isArray(ticket.unreadPreviews) || ticket.unreadPreviews.length === 0) {
      ticket.unreadPreviews = [currentPreview];
    } else {
      ticket.unreadPreviews.push(currentPreview);
      if (ticket.unreadPreviews.length > 7) {
        ticket.unreadPreviews = ticket.unreadPreviews.slice(-7);
      }
    }

    if (isStudent) {
      ticket.unreadDeveloper = (ticket.unreadDeveloper || 0) + 1;
    } else {
      ticket.unreadStudent = (ticket.unreadStudent || 0) + 1;
    }

    if (ticket.status === "open" && isDeveloper) {
      ticket.status = "in_progress";
    }

    await ticket.save();

    // Broadcast via Socket.IO if active
    try {
      const { getChatIO } = require("../sockets/chatSocket");
      const io = getChatIO();
      if (io) {
        const broadcastPayload = {
          _id: message._id,
          ticketId: message.ticketId,
          sender: message.sender,
          senderRole: message.senderRole,
          senderName: message.senderName,
          encryptedContent: message.encryptedContent,
          iv: message.iv,
          contentType: message.contentType,
          read: message.read,
          createdAt: message.createdAt,
        };

        const targetUserId = isStudent ? String(ticket.developer) : String(ticket.student);
        io.to(`ticket_${ticketId}`).emit("new_message", broadcastPayload);
        io.to(`user_${targetUserId}`).emit("new_message", broadcastPayload);
        io.to(`user_${targetUserId}`).emit("ticket_activity", {
          ticketId,
          lastMessage: ticket.lastMessage,
          unreadCount: isStudent ? ticket.unreadDeveloper : ticket.unreadStudent,
        });
      }

      // Trigger High-Priority Push Notification (FCM / WebPush)
      const { dispatchDevChatPushNotification } = require("../sockets/chatSocket");
      if (typeof dispatchDevChatPushNotification === "function") {
        dispatchDevChatPushNotification(ticket, message, user, contentType, previewText);
      }
    } catch (broadcastErr) {
      console.warn("Socket broadcast error in sendTicketMessage:", broadcastErr.message);
    }

    return res.status(201).json({
      success: true,
      message,
    });
  } catch (error) {
    console.error("sendTicketMessage error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to post message",
      error: error.message,
    });
  }
}

/**
 * PATCH /api/v1/chat/tickets/:ticketId/messages/:messageId
 * Edit message content (Student for own message, Super Admin for any)
 */
async function editMessage(req, res) {
  try {
    const { ticketId, messageId } = req.params;
    const { encryptedContent, iv, authTag } = req.body;
    const user = req.user;

    if (!encryptedContent || !iv) {
      return res.status(400).json({ success: false, message: "Encrypted content and IV are required" });
    }

    const msg = await ChatMessage.findById(messageId);
    if (!msg || msg.ticketId !== ticketId) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    if (msg.isDeleted) {
      return res.status(400).json({ success: false, message: "Cannot edit a deleted message" });
    }

    const isSuperAdmin = user.role === "superadmin";
    const isSender = String(msg.sender) === String(user.id || user._id);

    if (!isSuperAdmin && !isSender) {
      return res.status(403).json({ success: false, message: "Unauthorized to edit this message" });
    }

    msg.encryptedContent = encryptedContent;
    msg.iv = iv;
    msg.authTag = authTag || "";
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const payload = {
      _id: msg._id,
      ticketId: msg.ticketId,
      encryptedContent: msg.encryptedContent,
      iv: msg.iv,
      authTag: msg.authTag,
      isEdited: true,
      editedAt: msg.editedAt,
    };

    try {
      const { getChatIO } = require("../sockets/chatSocket");
      const io = getChatIO();
      if (io) {
        io.to(`ticket_${ticketId}`).emit("message_edited", payload);
      }
    } catch (e) {
      // pass
    }

    return res.status(200).json({ success: true, message: payload });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * DELETE /api/v1/chat/tickets/:ticketId/messages/:messageId
 * Delete a message (Super Admin only)
 */
async function deleteMessage(req, res) {
  try {
    const { ticketId, messageId } = req.params;
    const user = req.user;

    const isSuperAdmin = user.role === "superadmin";
    if (!isSuperAdmin) {
      return res.status(403).json({ success: false, message: "Only Super Admin can delete messages" });
    }

    const msg = await ChatMessage.findById(messageId);
    if (!msg || msg.ticketId !== ticketId) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    msg.isDeleted = true;
    msg.deletedAt = new Date();
    msg.deletedBy = user.id || user._id;
    await msg.save();

    const payload = {
      _id: msg._id,
      ticketId: msg.ticketId,
      isDeleted: true,
      deletedAt: msg.deletedAt,
    };

    try {
      const { getChatIO } = require("../sockets/chatSocket");
      const io = getChatIO();
      if (io) {
        io.to(`ticket_${ticketId}`).emit("message_deleted", payload);
      }
    } catch (e) {
      // pass
    }

    return res.status(200).json({ success: true, message: payload });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * GET /api/v1/chat/notifications/config
 * Get notification configuration for chat
 */
async function getChatNotificationConfig(req, res) {
  try {
    const SystemConfig = require("../models/systemConfig.model");
    const config = await SystemConfig.getEffectiveConfig();
    return res.status(200).json({
      success: true,
      config: config.devChatNotifications || {
        enabled: true,
        notifyStudent: true,
        notifySuperAdmin: true,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * PATCH /api/v1/chat/notifications/config
 * Super Admin updates chat notification settings
 */
async function updateChatNotificationConfig(req, res) {
  try {
    const user = req.user;
    if (user.role !== "superadmin") {
      return res.status(403).json({ success: false, message: "Only Super Admin can configure chat notifications" });
    }

    const { enabled, notifyStudent, notifySuperAdmin } = req.body;
    const SystemConfig = require("../models/systemConfig.model");
    const config = await SystemConfig.getEffectiveConfig();

    if (!config.devChatNotifications) {
      config.devChatNotifications = {};
    }

    if (typeof enabled === "boolean") config.devChatNotifications.enabled = enabled;
    if (typeof notifyStudent === "boolean") config.devChatNotifications.notifyStudent = notifyStudent;
    if (typeof notifySuperAdmin === "boolean") config.devChatNotifications.notifySuperAdmin = notifySuperAdmin;

    await config.save();

    return res.status(200).json({
      success: true,
      message: "Chat notification settings updated successfully",
      config: config.devChatNotifications,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * POST /api/v1/chat/test-push
 * Direct WhatsApp-Grade FCM notification trigger for immediate mobile testing
 */
async function testChatPush(req, res) {
  try {
    const user = req.user;
    const { ticketId } = req.body || {};
    const DeviceRegistry = require("../models/deviceRegistry.model");
    const { sendPushToSessions } = require("../services/pushService");
    const mongoose = require("mongoose");

    const effectiveUserId = user.id || user._id;
    const objectId = mongoose.Types.ObjectId.isValid(effectiveUserId)
      ? new mongoose.Types.ObjectId(effectiveUserId)
      : null;

    const devices = await DeviceRegistry.find({
      $or: [
        { userId: effectiveUserId },
        ...(objectId ? [{ userId: objectId }] : []),
      ],
      isActive: true,
      pushToken: { $ne: null },
    }).lean();

    if (!devices || devices.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active push-registered device found for your account.",
      });
    }

    const cleanTicketId = typeof ticketId === "string" && ticketId.trim() ? ticketId.trim() : null;
    const chatRoute = cleanTicketId ? `/chat?ticketId=${cleanTicketId}` : "/chat";

    // Progressive WhatsApp Multi-line Demonstration Sequence
    const sampleSequence = [
      "Hello! Your support ticket has been received.",
      "Our hostel desk team is checking the details.",
      "Update: Maintenance request has been assigned.",
      "Everything is set — let us know if you need more help!",
    ];

    const ChatTicket = require("../models/chatTicket.model");
    let ticketDoc = cleanTicketId ? await ChatTicket.findOne({ ticketId: cleanTicketId }) : null;
    if (ticketDoc && String(ticketDoc.student) !== String(effectiveUserId) && user.role !== "superadmin") {
      return res.status(403).json({
        success: false,
        message: "Not authorized to send test push for this ticket.",
      });
    }
    let stackLines = [];

    if (ticketDoc) {
      if (!Array.isArray(ticketDoc.unreadPreviews) || ticketDoc.unreadPreviews.length === 0) {
        ticketDoc.unreadPreviews = [sampleSequence[0]];
      } else {
        const nextIdx = ticketDoc.unreadPreviews.length % sampleSequence.length;
        ticketDoc.unreadPreviews.push(sampleSequence[nextIdx]);
        if (ticketDoc.unreadPreviews.length > 7) {
          ticketDoc.unreadPreviews = ticketDoc.unreadPreviews.slice(-7);
        }
      }
      stackLines = ticketDoc.unreadPreviews;
      await ticketDoc.save();
    } else {
      stackLines = sampleSequence.slice(0, 3);
    }

    const notifBody = stackLines.join("\n");
    const latestMessage = stackLines[stackLines.length - 1] || "New message";
    const stableTag = `chat_${ticketId || "test_alert"}`;
    const titleWithCount = "💬 HostelCare Support";

    const report = await sendPushToSessions(
      devices.map((d) => ({
        _id: d.deviceId || d._id,
        pushToken: d.pushToken,
        pushProvider: d.pushProvider || "fcm",
      })),
      {
        title: titleWithCount,
        // Collapsed mode shows ONLY the latest message smoothly replacing the previous line
        body: latestMessage,
        route: chatRoute,
        channelId: "hostelcare_custom_channel",
        tag: stableTag,
        notificationCount: stackLines.length > 1 ? stackLines.length : undefined,
        data: {
          type: "chat_message",
          ticketId: ticketId || "TEST",
          senderName: "HostelCare Support",
          route: chatRoute,
          previewText: latestMessage,
          latestMessage: latestMessage,
          stackedBody: notifBody,
          lines: JSON.stringify(stackLines),
          messageCount: String(stackLines.length),
          unreadCount: String(stackLines.length),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: "Test push sent successfully",
      report,
    });
  } catch (error) {
    console.error("testChatPush error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to send test push",
      error: error.message,
    });
  }
}

module.exports = {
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
};
