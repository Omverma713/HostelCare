/**
 * callingSocket.js — WebRTC Signaling Server for Real-Time HD Voice & Video Calls
 * Handles P2P signaling, incoming call alerts, E2EE handshake, and call lifecycle auditing.
 */

const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/user.model");
const CallSession = require("./callSession.model");
const callingConfig = require("./callingConfig");

// In-memory registry of active calls to prevent double-calling or ghost sessions
const activeCalls = new Map(); // callId -> callState

function initCallingSocket(ioInstance) {
  if (!ioInstance) {
    console.warn("[CallingSocket] ioInstance not provided, signaling skipped.");
    return;
  }

  const callNamespace = ioInstance.of("/calling");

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
      if (!decoded || !decoded.id) {
        return next(new Error("Invalid authentication token"));
      }

      const user = await User.findById(decoded.id)
        .select("_id name role registrationNumber roomNumber")
        .lean();
      if (!user) {
        return next(new Error("User account not found"));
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

        // Alert receiver in their personal room
        if (cleanReceiverId === userIdStr) {
          // If testing with same account on multiple tabs/devices, broadcast to others
          socket.to(targetRoom).emit("call:incoming", incomingPayload);
        } else {
          callNamespace.to(targetRoom).emit("call:incoming", incomingPayload);
        }

        // Setup ring timeout
        setTimeout(() => {
          const current = activeCalls.get(callId);
          if (current && current.status === "ringing") {
            current.status = "missed";
            activeCalls.delete(callId);

            // Notify caller of missed call
            socket.emit("call:missed", { callId, message: "No answer from recipient." });
            callNamespace.to(`user_${receiverId}`).emit("call:missed", { callId });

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
        const { callId } = data;
        const callState = activeCalls.get(callId);

        if (!callState) {
          if (typeof ack === "function") ack({ success: false, message: "Call has expired or was cancelled." });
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
      const { callId, reason = "receiver_declined" } = data;
      const callState = activeCalls.get(callId);

      if (callState) {
        callNamespace.to(callState.callerSocketId).emit("call:rejected", {
          callId,
          reason,
          message: "Call declined by recipient.",
        });

        activeCalls.delete(callId);

        CallSession.updateOne(
          { callId },
          { $set: { status: "rejected", endedAt: new Date(), endReason: reason } }
        ).catch(() => {});
      }
    });

    /**
     * 4. WEBRTC SIGNALING: RELAY SDP OFFER / ANSWER
     */
    socket.on("call:signal", (data) => {
      const { callId, signal } = data;
      // Relay signal to the other peer in the callId room
      socket.to(callId).emit("call:signal", { callId, signal });
    });

    /**
     * 5. WEBRTC SIGNALING: RELAY ICE CANDIDATES
     */
    socket.on("call:ice-candidate", (data) => {
      const { callId, candidate } = data;
      socket.to(callId).emit("call:ice-candidate", { callId, candidate });
    });

    /**
     * RELAY TRACK TOGGLE (Camera on/off, mic mute state)
     */
    socket.on("call:track-toggle", (data) => {
      const { callId, trackType, enabled } = data;
      socket.to(callId).emit("call:track-toggle", { callId, trackType, enabled });
    });

    /**
     * 6. END CALL (By Caller or Receiver)
     */
    socket.on("call:end", async (data) => {
      const { callId, endReason = "normal" } = data;
      const callState = activeCalls.get(callId);

      if (callState) {
        const endedAt = new Date();
        const durationSeconds = callState.connectedAt
          ? Math.max(0, Math.round((endedAt - callState.connectedAt) / 1000))
          : 0;

        callNamespace.to(callId).emit("call:ended", {
          callId,
          durationSeconds,
          endReason,
        });

        activeCalls.delete(callId);

        CallSession.updateOne(
          { callId },
          {
            $set: {
              status: "ended",
              endedAt,
              durationSeconds,
              endReason,
            },
          }
        ).catch(() => {});
      }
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

          callNamespace.to(callId).emit("call:ended", {
            callId,
            durationSeconds,
            endReason: "network_lost",
            message: "Call ended due to peer disconnection.",
          });

          activeCalls.delete(callId);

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
};
