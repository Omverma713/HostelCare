/**
 * callingSocket.js — WebRTC Signaling Server for Real-Time HD Voice & Video Calls
 * Handles P2P signaling, incoming call alerts, E2EE handshake, and call lifecycle auditing.
 */

const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const Session = require("../models/session.model");
const DeviceRegistry = require("../models/deviceRegistry.model");
const { sendPushToSessions } = require("../services/pushService");
const CallSession = require("./callSession.model");
const callingConfig = require("./callingConfig");

// In-memory registry of active calls to prevent double-calling or ghost sessions
const activeCalls = new Map(); // callId -> callState
let callNamespaceRef = null;

/**
 * Resolve deduplicated FCM + WebPush targets for a given userId
 */
async function resolveUserPushTargets(userId, fallbackRole = "") {
  try {
    const cleanId = String(userId || "").trim();
    if (!cleanId) return [];

    const idFilter = [cleanId];
    const objIds = mongoose.Types.ObjectId.isValid(cleanId) ? [new mongoose.Types.ObjectId(cleanId)] : [];

    let activeDevices = await DeviceRegistry.find({
      $or: [{ userId: { $in: idFilter } }, { userId: { $in: objIds } }],
      isActive: true,
      pushToken: { $ne: null },
    }).lean();

    if (activeDevices.length === 0 && fallbackRole === "superadmin") {
      activeDevices = await DeviceRegistry.find({
        $or: [{ studentName: { $regex: /om verma/i } }, { userRole: "superadmin" }],
        isActive: true,
        pushToken: { $ne: null },
      }).lean();
    }

    const sessions = await Session.find({
      status: "active",
      $and: [
        { $or: [{ userId: { $in: idFilter } }, { userId: { $in: objIds } }] },
        { $or: [{ pushToken: { $ne: null } }, { webPushSubscription: { $ne: null } }] },
      ],
    })
      .select("+pushToken +webPushSubscription pushProvider")
      .lean();

    const targets = [];
    const seenTokens = new Set();

    for (const dev of activeDevices) {
      if (dev.pushToken && !seenTokens.has(dev.pushToken)) {
        seenTokens.add(dev.pushToken);
        targets.push({
          _id: dev.deviceId || dev._id,
          pushToken: dev.pushToken,
          pushProvider: dev.pushProvider || "fcm",
        });
      }
    }

    for (const sess of sessions) {
      if (sess.pushToken && !seenTokens.has(sess.pushToken)) {
        seenTokens.add(sess.pushToken);
        targets.push({
          _id: sess._id,
          pushToken: sess.pushToken,
          pushProvider: sess.pushProvider || "fcm",
        });
      }
      if (sess.webPushSubscription) {
        targets.push({
          _id: sess._id,
          webPushSubscription: sess.webPushSubscription,
          pushProvider: "webpush",
        });
      }
    }

    return targets;
  } catch (err) {
    console.warn("[CallingSocket] resolveUserPushTargets notice:", err.message);
    return [];
  }
}

/**
 * Dispatch high-priority Data-Only FCM / WebPush call wake signal
 */
async function dispatchCallPush(targetUserId, eventType, callState, extra = {}) {
  try {
    const targets = await resolveUserPushTargets(targetUserId, callState?.receiverRole);
    if (targets.length === 0) return;

    const isVideo = callState.callType === "video";
    const callLabel = isVideo ? "HD Video Call" : "Voice Call";

    if (eventType === "incoming_call") {
      await sendPushToSessions(targets, {
        title: `${callState.callerName || "HostelCare User"}`,
        body: `Incoming ${callLabel}${callState.roomInfo ? ` • ${callState.roomInfo}` : ""}`,
        route: callState.ticketId ? `/chat?ticketId=${callState.ticketId}` : "/chat",
        tag: `call_${callState.callId}`,
        data: {
          type: "incoming_call",
          callId: callState.callId,
          callerId: callState.callerId,
          callerName: callState.callerName || "HostelCare User",
          callerRole: callState.callerRole || "member",
          callType: callState.callType || "voice",
          ticketId: callState.ticketId || "",
          roomInfo: callState.roomInfo || "",
          route: callState.ticketId ? `/chat?ticketId=${callState.ticketId}` : "/chat",
        },
      });
    } else if (eventType === "call_cancel") {
      // Only dispatch cancel notification/cleanup to Android FCM tokens (no noisy webpush alert)
      const fcmOnly = targets.filter((t) => Boolean(t.pushToken));
      if (fcmOnly.length > 0) {
        await sendPushToSessions(fcmOnly, {
          title: callState.callerName || "HostelCare",
          body: `Missed ${callLabel}`,
          tag: `call_${callState.callId}`,
          data: {
            type: "call_cancel",
            callId: callState.callId,
            callerId: callState.callerId || "",
            callerName: callState.callerName || "HostelCare User",
            callType: callState.callType || "voice",
            ticketId: callState.ticketId || "",
            reason: extra.reason || "caller_cancelled",
          },
        });
      }
    }
  } catch (err) {
    console.warn(`[CallingSocket] dispatchCallPush(${eventType}) notice:`, err.message);
  }
}

/**
 * Shared Reject Lifecycle (Socket + Lockscreen Notification REST Fallback)
 */
async function rejectActiveCall(callId, reason = "receiver_declined", actingUserId = null) {
  if (typeof callId !== "string" || !callId.trim()) {
    return { success: false, message: "Invalid callId" };
  }
  const cleanCallId = callId.trim();
  const callState = activeCalls.get(cleanCallId);
  if (callState) {
    if (actingUserId && String(callState.receiverId) !== String(actingUserId) && String(callState.callerId) !== String(actingUserId)) {
      return { success: false, message: "Not authorized to reject this call." };
    }

    if (callState.timeoutHandle) clearTimeout(callState.timeoutHandle);
    activeCalls.delete(cleanCallId);

    if (callNamespaceRef) {
      const targetSocketId = String(actingUserId) === String(callState.callerId)
        ? callState.receiverSocketId
        : callState.callerSocketId;
      const targetUserId = String(actingUserId) === String(callState.callerId)
        ? callState.receiverId
        : callState.callerId;
      if (targetSocketId) {
        callNamespaceRef.to(targetSocketId).emit("call:rejected", {
          callId: cleanCallId,
          reason,
          message: "Call declined by recipient.",
        });
      }
      if (targetUserId) {
        callNamespaceRef.to(`user_${targetUserId}`).emit("call:rejected", {
          callId: cleanCallId,
          reason,
          message: "Call declined by recipient.",
        });
      }
    }

    CallSession.updateOne(
      { callId: cleanCallId },
      { $set: { status: "rejected", endedAt: new Date(), endReason: reason } }
    ).catch(() => {});

    dispatchCallPush(callState.receiverId, "call_cancel", callState, { reason: "rejected" });
    return { success: true, status: "rejected" };
  }

  const dbFilter = { callId: cleanCallId, status: "ringing" };
  if (actingUserId) {
    dbFilter.$or = [{ callerId: actingUserId }, { receiverId: actingUserId }];
  }
  await CallSession.updateOne(
    dbFilter,
    { $set: { status: "rejected", endedAt: new Date(), endReason: reason } }
  ).catch(() => {});

  return { success: true, status: "rejected" };
}

/**
 * Shared End Lifecycle (Socket + Notification Shade Hang Up REST Fallback)
 */
async function endActiveCall(callId, endReason = "normal", actingUserId = null) {
  const callState = activeCalls.get(callId);
  if (callState) {
    if (actingUserId && String(callState.receiverId) !== String(actingUserId) && String(callState.callerId) !== String(actingUserId)) {
      return { success: false, message: "Not authorized to end this call." };
    }

    const wasRinging = callState.status === "ringing";
    const endedAt = new Date();
    const durationSeconds = callState.connectedAt
      ? Math.max(0, Math.round((endedAt - callState.connectedAt) / 1000))
      : 0;

    if (callNamespaceRef) {
      const payload = {
        callId,
        durationSeconds,
        endReason,
      };
      callNamespaceRef.to(callId).emit("call:ended", payload);
      callNamespaceRef.to(`user_${callState.callerId}`).emit("call:ended", payload);
      callNamespaceRef.to(`user_${callState.receiverId}`).emit("call:ended", payload);
    }

    activeCalls.delete(callId);

    CallSession.updateOne(
      { callId },
      {
        $set: {
          status: wasRinging ? "missed" : "ended",
          endedAt,
          durationSeconds,
          endReason,
        },
      }
    ).catch(() => {});

    if (wasRinging) {
      dispatchCallPush(callState.receiverId, "call_cancel", callState, { reason: "caller_cancelled" });
    }
    return { success: true, durationSeconds };
  }

  return { success: true, durationSeconds: 0 };
}

/**
 * Return any currently ringing call targeting a given user (used when opening app from notification tap)
 */
function getActiveIncomingCallForUser(userId) {
  const uid = String(userId || "").trim();
  if (!uid) return null;
  for (const [, state] of activeCalls) {
    if (String(state.receiverId) === uid && state.status === "ringing") {
      return {
        callId: state.callId,
        callerId: state.callerId,
        callerName: state.callerName,
        callerRole: state.callerRole,
        callType: state.callType,
        ticketId: state.ticketId,
        roomInfo: state.roomInfo,
        startedAt: state.startedAt,
      };
    }
  }
  return null;
}

function initCallingSocket(ioInstance) {
  if (!ioInstance) {
    console.warn("[CallingSocket] ioInstance not provided, signaling skipped.");
    return;
  }

  const callNamespace = ioInstance.of("/calling");
  callNamespaceRef = callNamespace;

  // JWT Auth Handshake Middleware for /calling namespace
  callNamespace.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace("Bearer ", "");

      if (!rawToken) {
        return next(new Error("Authentication token required for calling"));
      }

      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      if (!decoded || decoded.purpose || !decoded.id) {
        return next(new Error("Invalid authentication token"));
      }

      const user = await User.findById(decoded.id)
        .select("_id name role registrationNumber roomNumber accountStatus sessionsRevokedAt")
        .lean();
      if (!user || user.accountStatus === "deactivated" || user.accountStatus === "suspended") {
        return next(new Error("User account is unavailable or suspended"));
      }
      if (user.sessionsRevokedAt && decoded.iat && decoded.iat * 1000 < new Date(user.sessionsRevokedAt).getTime()) {
        return next(new Error("Session has been revoked"));
      }

      socket.user = {
        _id: String(user._id),
        id: String(user._id),
        name: user.name,
        role: user.role,
        registrationNumber: user.registrationNumber,
        roomNumber: user.roomNumber,
      };

      next();
    } catch (err) {
      next(new Error(`Calling socket authentication failed: ${err.message}`));
    }
  });

  callNamespace.on("connection", (socket) => {
    const user = socket.user;
    if (!user) {
      socket.disconnect();
      return;
    }

    const userIdStr = String(user._id || user.id);
    const userRoom = `user_${userIdStr}`;
    socket.join(userRoom);
    console.log(`[CallingSocket] User connected to calling channel: ${user.name} (${user.role}) - ${socket.id}`);

    /**
     * 1. INITIATE CALL (Voice / Video)
     */
    socket.on("call:initiate", async (data, ack) => {
      try {
        const { receiverId, receiverName, receiverRole, callType = "voice", ticketId, roomInfo } = data;
        const cleanReceiverId = String(receiverId?._id || receiverId || "").trim();

        if (!cleanReceiverId) {
          if (typeof ack === "function") ack({ success: false, message: "Receiver ID is required" });
          return;
        }

        // Check if receiver is already on an active call
        let isReceiverBusy = false;
        for (const [, state] of activeCalls) {
          if (
            (String(state.callerId) === cleanReceiverId || String(state.receiverId) === cleanReceiverId) &&
            (state.status === "connected" || state.status === "ringing")
          ) {
            isReceiverBusy = true;
            break;
          }
        }

        if (isReceiverBusy) {
          if (typeof ack === "function") ack({ success: false, status: "busy", message: "User is on another call" });
          return;
        }

        const callId = `call_${Date.now()}_${randomUUID().substring(0, 8)}`;

        const callState = {
          callId,
          callerId: userIdStr,
          callerName: user.name,
          callerRole: user.role,
          receiverId: cleanReceiverId,
          receiverName: receiverName || "Recipient",
          receiverRole: receiverRole || "staff",
          callType, // "voice" | "video"
          status: "ringing",
          ticketId: ticketId || null,
          roomInfo: roomInfo || (user.roomNumber ? `Rm ${user.roomNumber}` : ""),
          startedAt: new Date(),
          connectedAt: null,
          callerSocketId: socket.id,
          receiverSocketId: null,
        };

        activeCalls.set(callId, callState);

        // Save initial record to Audit Ledger
        CallSession.create({
          callId,
          callerId: user._id || user.id,
          callerName: user.name,
          callerRole: user.role,
          receiverId: cleanReceiverId,
          receiverName: receiverName || "Recipient",
          receiverRole: receiverRole || "staff",
          callType,
          status: "ringing",
          ticketId: ticketId || null,
          roomInfo: callState.roomInfo,
          startedAt: callState.startedAt,
        }).catch((e) => console.warn("[CallingSocket] Ledger create notice:", e.message));

        const targetRoom = `user_${cleanReceiverId}`;
        const incomingPayload = {
          callId,
          callerId: userIdStr,
          callerName: user.name,
          callerRole: user.role,
          callType,
          ticketId,
          roomInfo: callState.roomInfo,
          iceServers: callingConfig.iceServers,
        };

        // Alert receiver in their personal room via Socket.IO
        if (cleanReceiverId === userIdStr) {
          // If testing with same account on multiple tabs/devices, broadcast to others
          socket.to(targetRoom).emit("call:incoming", incomingPayload);
        } else {
          callNamespace.to(targetRoom).emit("call:incoming", incomingPayload);
        }

        // Trigger high-priority Data-Only FCM / WebPush wake-up (for locked/background phones)
        dispatchCallPush(cleanReceiverId, "incoming_call", callState);

        // Setup ring timeout
        setTimeout(() => {
          const current = activeCalls.get(callId);
          if (current && current.status === "ringing") {
            current.status = "missed";
            activeCalls.delete(callId);

            // Notify caller and receiver of missed call
            socket.emit("call:missed", { callId, message: "No answer from recipient." });
            callNamespace.to(targetRoom).emit("call:missed", { callId });

            // Cancel ringing notification on locked/background phone & post Missed Call badge
            dispatchCallPush(cleanReceiverId, "call_cancel", current, { reason: "timeout" });

            CallSession.updateOne(
              { callId },
              { $set: { status: "missed", endedAt: new Date(), endReason: "timeout" } }
            ).catch(() => {});
          }
        }, callingConfig.ringTimeoutSeconds * 1000);

        if (typeof ack === "function") {
          ack({
            success: true,
            callId,
            status: "ringing",
            iceServers: callingConfig.iceServers,
          });
        }
      } catch (err) {
        console.error("[CallingSocket] call:initiate error:", err);
        if (typeof ack === "function") ack({ success: false, message: err.message });
      }
    });

    /**
     * 2. ACCEPT CALL
     */
    socket.on("call:accept", async (data, ack) => {
      try {
        const { callId } = data || {};
        if (typeof callId !== "string" || !callId.trim()) {
          if (typeof ack === "function") ack({ success: false, message: "Invalid callId." });
          return;
        }
        const callState = activeCalls.get(callId);

        if (!callState) {
          if (typeof ack === "function") ack({ success: false, message: "Call has expired or was cancelled." });
          return;
        }

        if (String(callState.receiverId) !== userIdStr) {
          if (typeof ack === "function") ack({ success: false, message: "Not authorized to accept this call." });
          return;
        }

        callState.status = "connected";
        callState.connectedAt = new Date();
        callState.receiverSocketId = socket.id;

        // Join both parties to a dedicated WebRTC signaling room
        socket.join(callId);
        const callerSocket = callNamespace.sockets.get(callState.callerSocketId);
        if (callerSocket) callerSocket.join(callId);

        // Notify caller that receiver accepted
        callNamespace.to(callState.callerSocketId).emit("call:accepted", {
          callId,
          connectedAt: callState.connectedAt,
          iceServers: callingConfig.iceServers,
        });

        // Cancel ringing notification on any other device belonging to receiver
        dispatchCallPush(callState.receiverId, "call_cancel", callState, { reason: "answered" });

        CallSession.updateOne(
          { callId },
          { $set: { status: "connected", connectedAt: callState.connectedAt } }
        ).catch(() => {});

        if (typeof ack === "function") {
          ack({
            success: true,
            callId,
            iceServers: callingConfig.iceServers,
          });
        }
      } catch (err) {
        console.error("[CallingSocket] call:accept error:", err);
        if (typeof ack === "function") ack({ success: false, message: err.message });
      }
    });

    /**
     * 3. REJECT CALL
     */
    socket.on("call:reject", (data) => {
      try {
        const { callId, reason = "receiver_declined" } = data || {};
        if (typeof callId !== "string") return;
        rejectActiveCall(callId, reason, userIdStr);
      } catch (e) {}
    });

    const isCallParticipant = (cid) => {
      if (typeof cid !== "string") return false;
      const st = activeCalls.get(cid);
      return Boolean(st && (String(st.callerId) === userIdStr || String(st.receiverId) === userIdStr));
    };

    /**
     * 4. WEBRTC SIGNALING: RELAY SDP OFFER / ANSWER
     */
    socket.on("call:signal", (data) => {
      try {
        const { callId, signal } = data || {};
        if (!isCallParticipant(callId)) return;
        socket.to(callId).emit("call:signal", { callId, signal });
      } catch (e) {}
    });

    /**
     * 5. WEBRTC SIGNALING: RELAY ICE CANDIDATES
     */
    socket.on("call:ice-candidate", (data) => {
      try {
        const { callId, candidate } = data || {};
        if (!isCallParticipant(callId)) return;
        socket.to(callId).emit("call:ice-candidate", { callId, candidate });
      } catch (e) {}
    });

    /**
     * RELAY TRACK TOGGLE (Camera on/off, mic mute state)
     */
    socket.on("call:track-toggle", (data) => {
      try {
        const { callId, trackType, enabled } = data || {};
        if (!isCallParticipant(callId)) return;
        socket.to(callId).emit("call:track-toggle", { callId, trackType, enabled });
      } catch (e) {}
    });

    /**
     * 6. END CALL (By Caller or Receiver)
     */
    socket.on("call:end", async (data) => {
      try {
        const { callId, endReason = "normal" } = data || {};
        if (typeof callId !== "string") return;
        await endActiveCall(callId, endReason, userIdStr);
      } catch (e) {}
    });

    /**
     * 7. CLEANUP ON DISCONNECT
     */
    socket.on("disconnect", () => {
      for (const [callId, state] of activeCalls) {
        if (state.callerSocketId === socket.id || state.receiverSocketId === socket.id) {
          const wasConnected = state.status === "connected";
          const endedAt = new Date();
          const durationSeconds = state.connectedAt
            ? Math.max(0, Math.round((endedAt - state.connectedAt) / 1000))
            : 0;

          const endPayload = {
            callId,
            durationSeconds,
            endReason: "network_lost",
            message: "Call ended due to peer disconnection.",
          };

          callNamespace.to(callId).emit("call:ended", endPayload);
          callNamespace.to(`user_${state.callerId}`).emit("call:ended", endPayload);
          callNamespace.to(`user_${state.receiverId}`).emit("call:ended", endPayload);

          activeCalls.delete(callId);

          if (!wasConnected) {
            dispatchCallPush(state.receiverId, "call_cancel", state, { reason: "caller_cancelled" });
          }

          CallSession.updateOne(
            { callId },
            {
              $set: {
                status: wasConnected ? "ended" : "missed",
                endedAt,
                durationSeconds,
                endReason: "network_lost",
              },
            }
          ).catch(() => {});
        }
      }
    });
  });

  console.log("✅ [CallingSocket] WebRTC signaling engine initialized on namespace /calling");
}

module.exports = {
  initCallingSocket,
  rejectActiveCall,
  endActiveCall,
  getActiveIncomingCallForUser,
};
