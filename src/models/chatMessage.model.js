const mongoose = require("mongoose");

/**
 * ChatMessage Schema
 * Stores End-to-End Encrypted (E2EE) messages for ChatTicket.
 * Raw message content is NEVER stored as plaintext on the server.
 */
const chatMessageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderRole: {
      type: String,
      required: true,
      enum: ["student", "superadmin", "caretaker", "warden", "superintendent", "system"],
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    encryptedContent: {
      type: String,
      required: true,
    },
    iv: {
      type: String,
      required: true,
    },
    authTag: {
      type: String,
      default: "",
    },
    contentType: {
      type: String,
      enum: ["text", "code", "system", "image", "file"],
      default: "text",
    },
    attachment: {
      fileId: { type: String, default: "" },
      fileName: { type: String, default: "" },
      fileExt: { type: String, default: "" },
      mimeType: { type: String, default: "" },
      fileSize: { type: Number, default: 0 },
      fileIv: { type: String, default: "" },
      thumb: { type: String, default: "" },
      relayedDeleted: { type: Boolean, default: false },
      expiresAt: { type: Date, default: null },
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    delivered: {
      type: Boolean,
      default: false,
      index: true,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    mediaSize: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fast timeline queries within a ticket
chatMessageSchema.index({ ticketId: 1, createdAt: 1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
