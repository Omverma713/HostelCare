const mongoose = require("mongoose");

const callSessionSchema = new mongoose.Schema(
  {
    callId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    callerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    callerName: {
      type: String,
      required: true,
    },
    callerRole: {
      type: String,
      enum: ["student", "caretaker", "warden", "superintendent", "superadmin"],
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiverName: {
      type: String,
      required: true,
    },
    receiverRole: {
      type: String,
      enum: ["student", "caretaker", "warden", "superintendent", "superadmin"],
      required: true,
    },
    callType: {
      type: String,
      enum: ["voice", "video"],
      default: "voice",
    },
    status: {
      type: String,
      enum: ["initiated", "ringing", "connected", "rejected", "missed", "busy", "ended", "failed"],
      default: "initiated",
    },
    ticketId: {
      type: String,
      default: null,
    },
    roomInfo: {
      type: String,
      default: "",
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    connectedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: 0,
    },
    endReason: {
      type: String,
      enum: ["normal", "caller_cancelled", "receiver_declined", "timeout", "network_lost", "reported_abuse"],
      default: "normal",
    },
    qualityMetrics: {
      packetLossPercent: { type: Number, default: 0 },
      averageLatencyMs: { type: Number, default: 0 },
      codecUsed: { type: String, default: "opus/vp8" },
    },
  },
  {
    timestamps: true,
  }
);

callSessionSchema.index({ callerId: 1, createdAt: -1 });
callSessionSchema.index({ receiverId: 1, createdAt: -1 });

module.exports = mongoose.model("CallSession", callSessionSchema);
