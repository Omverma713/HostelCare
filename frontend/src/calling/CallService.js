/**
 * CallService.js — Client-Side WebRTC HD Voice & Video Calling Engine
 * Manages RTCPeerConnection, HD camera/mic streams, track toggling, and procedural ringtones.
 */

import { io } from "socket.io-client";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";

const CallBridge = registerPlugin("CallBridgePlugin");

function getCallBridge() {
  if (
    typeof window !== "undefined" &&
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable("CallBridgePlugin")
  ) {
    return CallBridge;
  }
  return null;
}

function getApiBase() {
  const socketUrl = getSocketUrl();
  return `${socketUrl}/api/v1`;
}

// Fast Google Public STUN Servers (trimmed to avoid redundant ICE binding overhead)
const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function getSocketUrl() {
  const isNative = typeof window !== "undefined" && (
    (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
    Capacitor.isNativePlatform()
  );

  if (isNative) {
    return "https://api.hostelcare.live";
  }

  const currentHost = typeof window !== "undefined" ? window.location.hostname : "";
  const isLocalDev = currentHost === "localhost" || currentHost === "127.0.0.1";

  if (!import.meta.env.PROD && isLocalDev) {
    return "http://localhost:3000";
  }

  // Production web or remote server
  return "https://api.hostelcare.live";
}

class CallService {
  constructor() {
    this.socket = null;
    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;
    this.currentCall = null;
    this.iceServers = DEFAULT_ICE_SERVERS;
    this.facingMode = "user"; // "user" | "environment"
    this.isMuted = false;
    this.isVideoOff = false;
    this.remoteVideoOff = false;
    this.isSpeakerOn = true;
    this.iceCandidatesQueue = [];
    this.isInPiP = false;
    this.isMiniPip = false;
    this.isSwitchingCamera = false;
    this.resumeNonce = 0;
    this.nativeBridgeReady = false;
    this.lifecycleReady = false;
    this.lastToken = null;

    // Procedural Web Audio context for ringtones
    this.audioCtx = null;
    this.ringInterval = null;

    // Callbacks
    this.listeners = new Set();
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify() {
    const state = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(state);
      } catch (e) {
        console.warn("[CallService] Listener notify error:", e);
      }
    });
  }

  getState() {
    return {
      currentCall: this.currentCall,
      localStream: this.localStream,
      remoteStream: this.remoteStream,
      isMuted: this.isMuted,
      isVideoOff: this.isVideoOff,
      remoteVideoOff: this.remoteVideoOff,
      isSpeakerOn: this.isSpeakerOn,
      facingMode: this.facingMode,
      isInPiP: this.isInPiP,
      isMiniPip: this.isMiniPip,
      resumeNonce: this.resumeNonce,
    };
  }

  /**
   * Setup native Android CallBridge listeners & app resume anti-freeze recovery
   */
  initNativeAndLifecycleHooks() {
    if (!this.lifecycleReady) {
      this.lifecycleReady = true;

      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible" && this.currentCall?.status === "connected") {
            this.recoverMediaAfterResume();
          }
        });
      }

      if (Capacitor.isNativePlatform()) {
        try {
          CapApp.addListener("appStateChange", ({ isActive }) => {
            if (isActive && this.currentCall?.status === "connected") {
              this.recoverMediaAfterResume();
            }
          });
        } catch (e) {
          console.warn("[CallService] CapApp appStateChange notice:", e);
        }
      }
    }

    const bridge = getCallBridge();
    if (bridge && !this.nativeBridgeReady) {
      this.nativeBridgeReady = true;
      bridge
        .addListener("nativeCallAction", async (event) => {
          if (!event || !event.action) return;
          console.log("[CallService] Native CallBridge action:", event);

          if (event.action === "accept") {
            await this.handleNativeAcceptAction(event);
          } else if (event.action === "decline") {
            if (this.currentCall && this.currentCall.callId === event.callId) {
              this.rejectCall("receiver_declined");
            } else {
              this.cleanup();
            }
          } else if (event.action === "hangup") {
            this.endCall("notification_hangup");
          } else if (event.action === "cancel") {
            if (
              this.currentCall &&
              event.reason !== "answered" &&
              this.currentCall.status !== "connected" &&
              (!event.callId || this.currentCall.callId === event.callId)
            ) {
              this.stopRingtone();
              this.cleanup();
            }
          } else if (event.action === "incoming_push") {
            if (!this.currentCall) {
              this.currentCall = {
                callId: event.callId,
                role: "receiver",
                partnerId: event.callerId,
                partnerName: event.callerName,
                partnerRole: event.callerRole,
                callType: event.callType || "voice",
                ticketId: event.ticketId,
                roomInfo: event.roomInfo,
                status: "incoming_ringing",
              };
              this.startRingtone();
              this.notify();
            }
          } else if (event.action === "pipChanged") {
            this.isInPiP = Boolean(event.active);
            if (!this.isInPiP && this.currentCall?.status === "connected") {
              this.recoverMediaAfterResume();
            }
            this.notify();
          }
        })
        .catch(() => {});
    }
  }

  /**
   * Handle pending Answer / Incoming call from lockscreen launch or active ring
   */
  async syncPendingNativeOrServerCall(token) {
    const bridge = getCallBridge();
    if (bridge) {
      try {
        await bridge.setAuthToken({ token: token || "" });
        const pending = await bridge.consumePendingCallAction();
        if (pending && pending.callId) {
          if (pending.action === "accept") {
            await this.handleNativeAcceptAction(pending);
            return;
          }
        }
      } catch (e) {
        console.warn("[CallService] consumePendingCallAction notice:", e);
      }
    }

    // Fallback check against server in case notification body opened the app cleanly
    if (!this.currentCall && token) {
      try {
        const res = await fetch(`${getApiBase()}/calling/pending`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.success && data.pendingCall && !this.currentCall) {
            const p = data.pendingCall;
            this.currentCall = {
              callId: p.callId,
              role: "receiver",
              partnerId: p.callerId,
              partnerName: p.callerName,
              partnerRole: p.callerRole,
              callType: p.callType || "voice",
              ticketId: p.ticketId,
              roomInfo: p.roomInfo,
              status: "incoming_ringing",
            };
            this.startRingtone();
            this.notify();
          }
        }
      } catch (_) {}
    }
  }

  async handleNativeAcceptAction(payload) {
    if (!payload || !payload.callId) return;
    this.stopRingtone();
    this.currentCall = {
      callId: payload.callId,
      role: "receiver",
      partnerId: payload.callerId,
      partnerName: payload.callerName || "HostelCare User",
      partnerRole: payload.callerRole || "member",
      callType: payload.callType || "voice",
      ticketId: payload.ticketId || "",
      roomInfo: payload.roomInfo || "",
      status: "incoming_ringing",
    };
    this.notify();
    try {
      await this.acceptCall();
    } catch (err) {
      console.warn("[CallService] Auto-accept from lockscreen notice:", err);
    }
  }

  async waitForSocketReady(timeoutMs = 5000) {
    if (this.socket && this.socket.connected) return true;
    const token = this.lastToken || localStorage.getItem("token");
    if (!this.socket && token) {
      this.connect(token);
    }
    return new Promise((resolve) => {
      if (!this.socket) return resolve(false);
      if (this.socket.connected) return resolve(true);
      const timer = setTimeout(() => resolve(Boolean(this.socket?.connected)), timeoutMs);
      this.socket.once("connect", () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  activateNativeOngoingService() {
    const bridge = getCallBridge();
    if (!bridge || !this.currentCall) return;
    const isVideo = this.currentCall.callType === "video";
    bridge
      .startOngoingCall({
        callId: this.currentCall.callId,
        partnerName: this.currentCall.partnerName || "HostelCare User",
        callType: this.currentCall.callType || "voice",
      })
      .catch(() => {});
    bridge
      .setCallVideoState({
        inCall: true,
        isVideoCall: isVideo,
      })
      .catch(() => {});
  }

  async enterPipMode() {
    const bridge = getCallBridge();
    if (bridge) {
      try {
        const res = await bridge.enterPipMode();
        if (res && res.entered) {
          return true;
        }
      } catch (e) {
        console.warn("[CallService] Native enterPipMode notice:", e);
      }
    }
    // Fallback (web browser or older APK before native PiP): toggle in-app floating mini-PiP view
    this.isMiniPip = !this.isMiniPip;
    this.notify();
    return false;
  }

  exitMiniPip() {
    if (this.isMiniPip) {
      this.isMiniPip = false;
      this.notify();
    }
  }

  recoverMediaAfterResume() {
    this.resumeNonce += 1;
    this.applyLowLatencySenderParams();

    if (this.localStream) {
      const videoTrack = this.localStream.getVideoTracks()[0];
      if (videoTrack && !this.isVideoOff) {
        videoTrack.enabled = true;
        videoTrack.applyConstraints({}).catch(() => {});
      }
    }

    if (this.peerConnection) {
      const state = this.peerConnection.iceConnectionState;
      if (state === "disconnected" || state === "failed") {
        this.peerConnection.restartIce();
      }
    }

    this.notify();
  }

  /**
   * Connect to /calling namespace
   */
  connect(token) {
    this.lastToken = token;
    this.initNativeAndLifecycleHooks();

    if (this.socket && this.socket.connected) {
      this.syncPendingNativeOrServerCall(token);
      return this.socket;
    }

    const socketBase = getSocketUrl();
    console.log(`[CallService] Connecting to ${socketBase}/calling...`);

    this.socket = io(`${socketBase}/calling`, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on("connect", () => {
      console.log("[CallService] Connected to calling signaling server successfully");
      this.syncPendingNativeOrServerCall(token);
    });

    this.socket.on("connect_error", (err) => {
      console.warn("[CallService] Connection error:", err.message);
    });

    // 1. Incoming Call Alert
    this.socket.on("call:incoming", (data) => {
      console.log("[CallService] Incoming call received:", data);
      if (this.currentCall && this.currentCall.callId === data.callId) {
        if (data.iceServers) this.iceServers = data.iceServers;
        return;
      }
      this.currentCall = {
        callId: data.callId,
        role: "receiver",
        partnerId: data.callerId,
        partnerName: data.callerName,
        partnerRole: data.callerRole,
        callType: data.callType,
        ticketId: data.ticketId,
        roomInfo: data.roomInfo,
        status: "incoming_ringing",
      };
      if (data.iceServers) this.iceServers = data.iceServers;
      this.startRingtone();
      this.notify();
    });

    // 2. Caller: Receiver Accepted
    this.socket.on("call:accepted", async (data) => {
      console.log("[CallService] Call accepted by peer:", data);
      if (this.currentCall && (this.currentCall.callId === data.callId || this.currentCall.callId.startsWith("temp_"))) {
        this.stopRingtone();
        this.currentCall.callId = data.callId;
        this.currentCall.status = "connected";
        this.currentCall.connectedAt = new Date();
        this.activateNativeOngoingService();
        this.notify();

        // Create WebRTC Offer
        await this.createOffer();
      }
    });

    // 3. Caller: Receiver Rejected
    this.socket.on("call:rejected", (data) => {
      console.log("[CallService] Call rejected by peer:", data);
      if (this.currentCall && (this.currentCall.callId === data.callId || this.currentCall.callId.startsWith("temp_"))) {
        this.stopRingtone();
        this.currentCall.status = "rejected";
        this.currentCall.endReason = data.reason || "Declined";
        this.notify();
        setTimeout(() => this.cleanup(), 2500);
      }
    });

    // 4. Missed Call
    this.socket.on("call:missed", (data) => {
      console.log("[CallService] Call missed/timed out:", data);
      if (this.currentCall && (this.currentCall.callId === data.callId || this.currentCall.callId.startsWith("temp_"))) {
        this.stopRingtone();
        this.currentCall.status = "missed";
        this.currentCall.endReason = "No answer from recipient.";
        this.notify();
        setTimeout(() => this.cleanup(), 2500);
      }
    });

    // 5. WebRTC Signal Relay (Offer / Answer)
    this.socket.on("call:signal", async (data) => {
      if (!this.peerConnection || !this.currentCall) return;
      try {
        const { signal } = data;
        if (signal.type === "offer") {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal));
          // Drain queued ICE candidates
          while (this.iceCandidatesQueue.length > 0) {
            const queuedCandidate = this.iceCandidatesQueue.shift();
            try {
              await this.peerConnection.addIceCandidate(queuedCandidate);
            } catch (candErr) {
              console.warn("[CallService] Error adding queued ICE candidate:", candErr);
            }
          }

          const answer = await this.peerConnection.createAnswer();
          answer.sdp = this.tuneSdpForLowLatency(answer.sdp);
          await this.peerConnection.setLocalDescription(answer);
          this.applyLowLatencySenderParams();

          this.socket.emit("call:signal", {
            callId: this.currentCall.callId,
            signal: answer,
          });
        } else if (signal.type === "answer") {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal));
          // Drain queued ICE candidates
          while (this.iceCandidatesQueue.length > 0) {
            const queuedCandidate = this.iceCandidatesQueue.shift();
            try {
              await this.peerConnection.addIceCandidate(queuedCandidate);
            } catch (candErr) {
              console.warn("[CallService] Error adding queued ICE candidate:", candErr);
            }
          }
          this.applyLowLatencySenderParams();
        }
      } catch (err) {
        console.error("[CallService] Error handling WebRTC signal:", err);
      }
    });

    // 6. ICE Candidate Relay
    this.socket.on("call:ice-candidate", async (data) => {
      if (!this.peerConnection || !data.candidate) return;
      try {
        const candidate = new RTCIceCandidate(data.candidate);
        if (this.peerConnection.remoteDescription && this.peerConnection.remoteDescription.type) {
          await this.peerConnection.addIceCandidate(candidate);
        } else {
          this.iceCandidatesQueue.push(candidate);
        }
      } catch (err) {
        console.warn("[CallService] addIceCandidate error:", err);
      }
    });

    // 7. Call Ended
    this.socket.on("call:ended", (data) => {
      console.log("[CallService] Call ended by peer:", data);
      if (this.currentCall && (this.currentCall.callId === data.callId || this.currentCall.callId.startsWith("temp_"))) {
        this.stopRingtone();
        this.currentCall.status = "ended";
        this.currentCall.durationSeconds = data.durationSeconds;
        this.currentCall.endReason = data.endReason || "Call ended";
        this.notify();
        setTimeout(() => this.cleanup(), 1500);
      }
    });

    // 8. Peer Track Toggle (e.g. Remote camera on/off)
    this.socket.on("call:track-toggle", (data) => {
      console.log("[CallService] Peer track toggle:", data);
      if (data.trackType === "video") {
        this.remoteVideoOff = !data.enabled;
        this.notify();
      }
    });

    return this.socket;
  }

  /**
   * Optimize WebRTC SDP to eliminate playout lag, boost initial HD clarity, and prevent bufferbloat
   */
  tuneSdpForLowLatency(sdp) {
    if (!sdp) return sdp;
    let tuned = sdp;
    // 1. Configure Opus Audio for instantaneous 10ms packetization & constant bitrate
    if (tuned.includes("opus/48000")) {
      tuned = tuned.replace(/a=rtpmap:(\d+) opus\/48000\/2/i, (match, pt) => {
        return `${match}\r\na=fmtp:${pt} minptime=10;useinbandfec=1;cbr=1;maxaveragebitrate=32000`;
      });
    }
    // 2. Cap Video AS bandwidth to 1600 kbps and enforce instant HD start bitrate (1000 kbps)
    if (tuned.includes("m=video")) {
      if (!tuned.includes("b=AS:")) {
        tuned = tuned.replace(/m=video ([^\r\n]+)/, "m=video $1\r\nb=AS:1600");
      }
      tuned = tuned.replace(
        /a=rtpmap:(\d+) (VP8|VP9|H264)\/90000/gi,
        (match, pt) =>
          `${match}\r\na=fmtp:${pt} x-google-min-bitrate=500;x-google-start-bitrate=1000;x-google-max-bitrate=1600`
      );
    }
    return tuned;
  }

  /**
   * Apply hardware encoder constraints: 30fps, 1.4 Mbps sharp HD, maintain-framerate, high priority
   */
  applyLowLatencySenderParams() {
    if (!this.peerConnection) return;
    try {
      this.peerConnection.getSenders().forEach((sender) => {
        if (!sender.track) return;
        if (sender.track.kind === "video") {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.degradationPreference = "maintain-framerate";
          params.encodings[0].maxBitrate = 850000; // 850 kbps: crisp 540p without 4G/Wi-Fi bufferbloat
          params.encodings[0].maxFramerate = 24;
          params.encodings[0].scaleResolutionDownBy = 1;
          params.encodings[0].networkPriority = "high";
          params.encodings[0].priority = "high";
          sender.setParameters(params).catch(() => {});
        } else if (sender.track.kind === "audio") {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = 32000; // 32 kbps HD Opus
          params.encodings[0].networkPriority = "high";
          params.encodings[0].priority = "high";
          sender.setParameters(params).catch(() => {});
        }
      });
    } catch (e) {
      console.warn("[CallService] applyLowLatencySenderParams notice:", e);
    }
  }

  /**
   * Acquire local crisp HD real-time stream (720p @ 30fps aligned across front & rear lenses)
   */
  async acquireLocalStream(callType = "voice", facingMode = "user") {
    const isVideo = callType === "video";
    const constraints = {
      audio: {
        channelCount: 1,
        sampleRate: 48000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: isVideo
        ? {
            width: { ideal: 960, max: 1280 },
            height: { ideal: 540, max: 720 },
            frameRate: { ideal: 24, max: 30 },
            facingMode,
          }
        : false,
    };

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
      this.isMuted = false;
      this.isVideoOff = !isVideo;
      this.facingMode = facingMode;
      return this.localStream;
    } catch (err) {
      console.warn("[CallService] HD getUserMedia failed, attempting fallback:", err);
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: isVideo
            ? {
                width: { ideal: 640 },
                height: { ideal: 360 },
                frameRate: { ideal: 30 },
              }
            : false,
        });
        this.isMuted = false;
        this.isVideoOff = !isVideo;
        this.facingMode = facingMode;
        return this.localStream;
      } catch (fallbackErr) {
        console.error("[CallService] getUserMedia fallback error:", fallbackErr);
        throw new Error("Unable to access camera or microphone. Please check permissions.");
      }
    }
  }

  /**
   * Initialize RTCPeerConnection with STUN configuration & Zero Latency Playout Hints
   */
  setupPeerConnection() {
    this.peerConnection = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 4,
    });

    // Send local tracks to peer
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        this.peerConnection.addTrack(track, this.localStream);
      });
    }

    // Prefer hardware-accelerated H264 / VP8 codecs to prevent software VP9/AV1 CPU lag on mobile
    try {
      if (typeof RTCRtpReceiver !== "undefined" && typeof RTCRtpReceiver.getCapabilities === "function") {
        const videoCaps = RTCRtpReceiver.getCapabilities("video");
        if (videoCaps && Array.isArray(videoCaps.codecs)) {
          const preferred = [];
          const fallback = [];
          for (const codec of videoCaps.codecs) {
            const mime = (codec.mimeType || "").toLowerCase();
            if (mime === "video/h264" || mime === "video/vp8") {
              preferred.push(codec);
            } else {
              fallback.push(codec);
            }
          }
          if (preferred.length > 0) {
            this.peerConnection.getTransceivers().forEach((t) => {
              if (t.sender?.track?.kind === "video" && typeof t.setCodecPreferences === "function") {
                t.setCodecPreferences([...preferred, ...fallback]);
              }
            });
          }
        }
      }
    } catch (_) {}

    // Apply low latency sender constraints
    this.applyLowLatencySenderParams();

    // Handle incoming remote media with zero-delay playout hints
    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
      } else {
        if (!this.remoteStream) {
          this.remoteStream = new MediaStream();
        }
        this.remoteStream.addTrack(event.track);
      }

      // Bypass jitter buffer delay in Chromium / Android WebView for instant real-time sync
      if (event.receiver) {
        if ("playoutDelayHint" in event.receiver) {
          event.receiver.playoutDelayHint = 0;
        }
        if ("jitterBufferTarget" in event.receiver) {
          event.receiver.jitterBufferTarget = 0;
        }
      }

      this.notify();
    };

    // Forward ICE candidates to signaling server
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.currentCall && this.socket) {
        this.socket.emit("call:ice-candidate", {
          callId: this.currentCall.callId,
          candidate: event.candidate,
        });
      }
    };

    // Auto-reconnect (ICE Restart) if network momentarily drops
    this.peerConnection.oniceconnectionstatechange = () => {
      const state = this.peerConnection.iceConnectionState;
      console.log(`[CallService] ICE Connection State: ${state}`);
      if (state === "connected" || state === "completed") {
        this.applyLowLatencySenderParams();
      } else if (state === "disconnected" || state === "failed") {
        console.warn("[CallService] Connection interrupted, initiating automatic ICE restart...");
        this.peerConnection.restartIce();
      }
    };
  }

  /**
   * INITIATE AN OUTGOING CALL
   */
  async startCall({ receiverId, receiverName, receiverRole, callType = "voice", ticketId, roomInfo }) {
    const token = localStorage.getItem("token");
    if (!this.socket || !this.socket.connected) {
      if (token) {
        this.connect(token);
      }
    }

    // 1. Immediately display the Outgoing Calling screen & play ringback
    this.currentCall = {
      callId: `temp_${Date.now()}`,
      role: "caller",
      partnerId: receiverId,
      partnerName: receiverName || "HostelCare User",
      partnerRole: receiverRole || "staff",
      callType,
      ticketId,
      roomInfo,
      status: "outgoing_ringing",
    };
    this.startOutgoingRingTone();
    this.notify();

    // 2. Acquire camera/mic and setup peer connection
    try {
      await this.acquireLocalStream(callType);
      this.setupPeerConnection();
      const bridge = getCallBridge();
      if (bridge) {
        bridge.setCallVideoState({ inCall: true, isVideoCall: callType === "video" }).catch(() => {});
      }
      this.notify();
    } catch (err) {
      this.stopRingtone();
      if (this.currentCall) {
        this.currentCall.status = "ended";
        this.currentCall.endReason = err.message || "Failed to access camera/mic";
        this.notify();
        setTimeout(() => this.cleanup(), 2500);
      }
      throw err;
    }

    // 3. Emit signaling to backend
    return new Promise((resolve, reject) => {
      const emitInitiate = () => {
        if (!this.socket || !this.socket.connected) {
          this.stopRingtone();
          if (this.currentCall) {
            this.currentCall.status = "rejected";
            this.currentCall.endReason = "Signaling server disconnected. Please try again.";
            this.notify();
            setTimeout(() => this.cleanup(), 2500);
          }
          reject(new Error("Signaling server disconnected"));
          return;
        }

        this.socket.emit(
          "call:initiate",
          {
            receiverId: String(receiverId?._id || receiverId).trim(),
            receiverName,
            receiverRole,
            callType,
            ticketId,
            roomInfo,
          },
          (response) => {
            if (!response || !response.success) {
              this.stopRingtone();
              if (this.currentCall) {
                this.currentCall.status = "rejected";
                this.currentCall.endReason = response?.message || "User is unavailable";
                this.notify();
                setTimeout(() => this.cleanup(), 2500);
              }
              reject(new Error(response?.message || "Failed to initiate call"));
              return;
            }

            if (this.currentCall) {
              this.currentCall.callId = response.callId;
              if (response.iceServers) this.iceServers = response.iceServers;
              this.notify();
            }
            resolve(this.currentCall);
          }
        );
      };

      if (this.socket && this.socket.connected) {
        emitInitiate();
      } else {
        const timeout = setTimeout(() => {
          emitInitiate();
        }, 1200);

        if (this.socket) {
          this.socket.once("connect", () => {
            clearTimeout(timeout);
            emitInitiate();
          });
        }
      }
    });
  }

  /**
   * ACCEPT AN INCOMING CALL
   */
  async acceptCall() {
    if (!this.currentCall || this.isAcceptingCall) return;
    this.isAcceptingCall = true;
    this.stopRingtone();

    const bridge = getCallBridge();
    if (bridge) {
      bridge.cancelIncomingNotification({ callId: this.currentCall.callId }).catch(() => {});
    }

    try {
      await this.waitForSocketReady(5000);
      if (!this.socket || !this.socket.connected) {
        throw new Error("Could not establish connection with calling server");
      }

      try {
        await this.acquireLocalStream(this.currentCall.callType);
      } catch (mediaErr) {
        // Fallback to voice-only stream if camera access fails/busy on receiver
        if (this.currentCall.callType === "video") {
          console.warn("[CallService] Receiver video acquire failed, falling back to audio:", mediaErr);
          await this.acquireLocalStream("voice");
        } else {
          throw mediaErr;
        }
      }
      this.setupPeerConnection();

      return await new Promise((resolve, reject) => {
        this.socket.emit("call:accept", { callId: this.currentCall.callId }, (response) => {
          if (!response || !response.success) {
            this.cleanup();
            reject(new Error(response?.message || "Failed to accept call"));
            return;
          }

          this.currentCall.status = "connected";
          this.currentCall.connectedAt = new Date();
          this.activateNativeOngoingService();
          this.notify();
          resolve(this.currentCall);
        });
      });
    } catch (err) {
      console.error("[CallService] Error accepting call:", err);
      this.rejectCall("camera_mic_error");
      throw err;
    } finally {
      this.isAcceptingCall = false;
    }
  }

  /**
   * REJECT AN INCOMING CALL
   */
  rejectCall(reason = "receiver_declined") {
    this.stopRingtone();
    if (this.currentCall && this.socket) {
      this.socket.emit("call:reject", {
        callId: this.currentCall.callId,
        reason,
      });
    }
    this.cleanup();
  }

  /**
   * END ACTIVE CALL
   */
  endCall(endReason = "user_hung_up") {
    this.stopRingtone();
    if (this.currentCall && this.socket) {
      this.socket.emit("call:end", {
        callId: this.currentCall.callId,
        endReason,
      });
    }
    this.cleanup();
  }

  /**
   * WebRTC Create Offer with low-latency SDP and bitrate caps
   */
  async createOffer() {
    if (!this.peerConnection || !this.currentCall) return;
    try {
      const offer = await this.peerConnection.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: this.currentCall.callType === "video",
      });
      offer.sdp = this.tuneSdpForLowLatency(offer.sdp);
      await this.peerConnection.setLocalDescription(offer);
      this.applyLowLatencySenderParams();

      this.socket.emit("call:signal", {
        callId: this.currentCall.callId,
        signal: offer,
      });
    } catch (err) {
      console.error("[CallService] createOffer error:", err);
    }
  }

  /**
   * CONTROLS: Toggle Microphone Mute
   */
  toggleMute() {
    if (!this.localStream) return;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      this.isMuted = !audioTrack.enabled;
      this.notify();
    }
  }

  /**
   * CONTROLS: Toggle Camera Video On/Off (Keyframe re-trigger)
   */
  toggleVideo() {
    if (!this.localStream) return;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack) {
      const nextState = !videoTrack.enabled;
      videoTrack.enabled = nextState;
      this.isVideoOff = !nextState;

      if (nextState) {
        // Re-apply constraints to force Android hardware camera to generate immediate I-frame
        videoTrack.applyConstraints({}).catch(() => {});
        this.applyLowLatencySenderParams();
      }

      if (this.socket && this.currentCall) {
        this.socket.emit("call:track-toggle", {
          callId: this.currentCall.callId,
          trackType: "video",
          enabled: nextState,
        });
      }
      this.notify();
    }
  }

  /**
   * CONTROLS: Switch Front / Back Camera (Safe Android Camera2 HAL release-first flow)
   */
  async switchCamera() {
    if (!this.localStream || this.currentCall?.callType !== "video" || this.isSwitchingCamera) return;
    this.isSwitchingCamera = true;
    const prevMode = this.facingMode || "user";
    const nextMode = prevMode === "user" ? "environment" : "user";

    try {
      // Step 1: Stop & release old camera track BEFORE opening the opposite lens.
      // Android Camera2 HAL cannot open front camera while back camera hardware session is still locked.
      const preservedAudioTracks = this.localStream.getAudioTracks();
      const oldVideoTrack = this.localStream.getVideoTracks()[0];
      if (oldVideoTrack) {
        try {
          oldVideoTrack.stop();
        } catch (_) {}
      }

      // Ultra-brief 35ms delay so Android Camera2 driver frees lens handle cleanly with near-zero switch lag
      await new Promise((resolve) => setTimeout(resolve, 35));

      // Step 2: Acquire new lens stream matching initial 720p@30fps profile (avoids encoder re-init delay!)
      let newStream = null;
      try {
        newStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: nextMode },
            width: { ideal: 1280, max: 1280 },
            height: { ideal: 720, max: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });
      } catch (exactErr) {
        console.warn("[CallService] Exact facingMode fallback notice:", exactErr.name);
        await new Promise((resolve) => setTimeout(resolve, 65));
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: nextMode,
              width: { ideal: 854, max: 1280 },
              height: { ideal: 480, max: 720 },
              frameRate: { ideal: 30 },
            },
            audio: false,
          });
        } catch (looseErr) {
          // If target lens failed, re-open previous lens so screen NEVER stays black
          console.error("[CallService] Target camera failed, restoring previous camera:", looseErr);
          newStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: prevMode },
            audio: false,
          });
          const restoredTrack = newStream.getVideoTracks()[0];
          this.localStream = new MediaStream([...preservedAudioTracks, restoredTrack]);
          if (this.peerConnection) {
            const sender = this.peerConnection.getSenders().find((s) => s.track?.kind === "video" || s.track === null);
            if (sender) await sender.replaceTrack(restoredTrack).catch(() => {});
          }
          this.resumeNonce += 1;
          this.notify();
          return;
        }
      }

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      newVideoTrack.enabled = true;
      this.isVideoOff = false;

      // Step 3: Replace WebRTC sender track cleanly and enforce bitrate caps
      if (this.peerConnection) {
        const sender = this.peerConnection.getSenders().find(
          (s) => (s.track && s.track.kind === "video") || s.track === null
        );
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
          this.applyLowLatencySenderParams();
        }
      }

      // Step 4: Construct a FRESH MediaStream object reference so React <video>.srcObject rebinds reliably
      this.localStream = new MediaStream([...preservedAudioTracks, newVideoTrack]);
      this.facingMode = nextMode;
      this.resumeNonce += 1;

      if (this.socket && this.currentCall) {
        this.socket.emit("call:track-toggle", {
          callId: this.currentCall.callId,
          trackType: "video",
          enabled: true,
        });
      }

      this.notify();
    } catch (err) {
      console.warn("[CallService] switchCamera error:", err);
    } finally {
      this.isSwitchingCamera = false;
    }
  }

  /**
   * EVIDENCE SNAPSHOT: Capture HD snapshot of remote video stream
   */
  captureSnapshot(videoElement) {
    if (!videoElement) return null;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = videoElement.videoWidth || 1280;
      canvas.height = videoElement.videoHeight || 720;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.92);
    } catch (e) {
      console.error("[CallService] snapshot capture error:", e);
      return null;
    }
  }

  async ensureAudioContext() {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        await this.audioCtx.resume();
      }
    } catch (e) {
      console.warn("[CallService] AudioContext resume notice:", e);
    }
  }

  /**
   * PROCEDURAL AUDIO: Outgoing Telephone Ringback Tone (Dual Tone 440Hz + 480Hz)
   */
  async startOutgoingRingTone() {
    await this.ensureAudioContext();
    this.stopRingtone();

    const playDualRing = () => {
      if (!this.audioCtx || this.audioCtx.state === "closed") return;
      try {
        const now = this.audioCtx.currentTime;
        const osc1 = this.audioCtx.createOscillator();
        const osc2 = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(480, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
        gain.gain.setValueAtTime(0.12, now + 1.2);
        gain.gain.linearRampToValueAtTime(0.001, now + 1.4);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.4);
        osc2.stop(now + 1.4);
      } catch (_) {}
    };

    playDualRing();
    this.ringInterval = setInterval(playDualRing, 3000);
  }

  /**
   * PROCEDURAL AUDIO: Incoming Smartphone Ring Chime (Arpeggiated Modern Chime)
   */
  async startRingtone() {
    await this.ensureAudioContext();
    this.stopRingtone();

    const playChime = () => {
      if (!this.audioCtx || this.audioCtx.state === "closed") return;
      try {
        const notes = [659.25, 830.61, 987.77, 1318.51]; // E5, G#5, B5, E6
        notes.forEach((freq, idx) => {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          const t = this.audioCtx.currentTime + idx * 0.14;

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.16, t + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

          osc.connect(gain);
          gain.connect(this.audioCtx.destination);

          osc.start(t);
          osc.stop(t + 0.45);
        });
      } catch (_) {}
    };

    playChime();
    this.ringInterval = setInterval(playChime, 2200);
  }

  stopRingtone() {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
  }

  /**
   * CLEANUP
   */
  cleanup() {
    this.stopRingtone();
    this.iceCandidatesQueue = [];

    const oldCallId = this.currentCall?.callId || "";
    const bridge = getCallBridge();
    if (bridge) {
      bridge.stopOngoingCall().catch(() => {});
      bridge.setCallVideoState({ inCall: false, isVideoCall: false }).catch(() => {});
      if (oldCallId) {
        bridge.cancelIncomingNotification({ callId: oldCallId }).catch(() => {});
      }
    }

    if (this.localStream) {
      try {
        this.localStream.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      this.localStream = null;
    }

    if (this.peerConnection) {
      try {
        this.peerConnection.close();
      } catch (_) {}
      this.peerConnection = null;
    }

    this.remoteStream = null;
    this.currentCall = null;
    this.isMuted = false;
    this.isVideoOff = false;
    this.remoteVideoOff = false;
    this.isInPiP = false;
    this.isMiniPip = false;
    this.isSwitchingCamera = false;
    this.isAcceptingCall = false;
    this.notify();
  }
}

export const callService = new CallService();
