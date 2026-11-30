/**
 * CallService.js — Client-Side WebRTC HD Voice & Video Calling Engine
 * Manages RTCPeerConnection, HD camera/mic streams, track toggling, and procedural ringtones.
 */

import { io } from "socket.io-client";

// Default Google Public STUN Servers
const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
  { urls: "stun:stun4.l.google.com:19302" },
];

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
    this.isSpeakerOn = true;

    // Procedural Web Audio context for ringtones
    this.audioCtx = null;
    this.ringOscillator = null;
    this.ringInterval = null;

    // Callbacks
    this.listeners = new Set();
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify() {
    this.listeners.forEach((cb) => {
      try {
        cb(this.getState());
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
      isSpeakerOn: this.isSpeakerOn,
      facingMode: this.facingMode,
    };
  }

  /**
   * Connect to /calling namespace
   */
  connect(token) {
    if (this.socket && this.socket.connected) return;

    const socketUrl = window.location.origin;
    this.socket = io(`${socketUrl}/calling`, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on("connect", () => {
      console.log("[CallService] Connected to calling signaling server");
    });

    // 1. Incoming Call Alert
    this.socket.on("call:incoming", (data) => {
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
      if (this.currentCall && this.currentCall.callId === data.callId) {
        this.stopRingtone();
        this.currentCall.status = "connected";
        this.currentCall.connectedAt = new Date();
        this.notify();

        // Create WebRTC Offer
        await this.createOffer();
      }
    });

    // 3. Caller: Receiver Rejected
    this.socket.on("call:rejected", (data) => {
      if (this.currentCall && this.currentCall.callId === data.callId) {
        this.stopRingtone();
        this.currentCall.status = "rejected";
        this.currentCall.endReason = data.reason;
        this.notify();
        setTimeout(() => this.cleanup(), 2000);
      }
    });

    // 4. Missed Call
    this.socket.on("call:missed", (data) => {
      if (this.currentCall && this.currentCall.callId === data.callId) {
        this.stopRingtone();
        this.currentCall.status = "missed";
        this.notify();
        setTimeout(() => this.cleanup(), 2000);
      }
    });

    // 5. WebRTC Signal Relay (Offer / Answer)
    this.socket.on("call:signal", async (data) => {
      if (!this.peerConnection || !this.currentCall) return;
      try {
        const { signal } = data;
        if (signal.type === "offer") {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal));
          const answer = await this.peerConnection.createAnswer();
          await this.peerConnection.setLocalDescription(answer);

          this.socket.emit("call:signal", {
            callId: this.currentCall.callId,
            signal: answer,
          });
        } else if (signal.type === "answer") {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal));
        }
      } catch (err) {
        console.error("[CallService] Error handling WebRTC signal:", err);
      }
    });

    // 6. ICE Candidate Relay
    this.socket.on("call:ice-candidate", async (data) => {
      if (!this.peerConnection || !data.candidate) return;
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch (err) {
        console.warn("[CallService] addIceCandidate error:", err);
      }
    });

    // 7. Call Ended
    this.socket.on("call:ended", (data) => {
      if (this.currentCall && this.currentCall.callId === data.callId) {
        this.stopRingtone();
        this.currentCall.status = "ended";
        this.currentCall.durationSeconds = data.durationSeconds;
        this.currentCall.endReason = data.endReason;
        this.notify();
        setTimeout(() => this.cleanup(), 1500);
      }
    });
  }

  /**
   * Acquire local HD media stream (Opus 48kHz audio + 720p HD video)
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
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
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
      console.error("[CallService] getUserMedia error:", err);
      throw new Error("Unable to access camera or microphone. Please check permissions.");
    }
  }

  /**
   * Initialize RTCPeerConnection with STUN configuration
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

    // Handle incoming remote media
    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
        this.notify();
      }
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
      if (state === "disconnected" || state === "failed") {
        console.warn("[CallService] Connection interrupted, initiating automatic ICE restart...");
        this.peerConnection.restartIce();
      }
    };
  }

  /**
   * INITIATE AN OUTGOING CALL
   */
  async startCall({ receiverId, receiverName, receiverRole, callType = "voice", ticketId, roomInfo }) {
    if (!this.socket) throw new Error("Calling service not connected.");

    await this.acquireLocalStream(callType);
    this.setupPeerConnection();

    return new Promise((resolve, reject) => {
      this.socket.emit(
        "call:initiate",
        {
          receiverId,
          receiverName,
          receiverRole,
          callType,
          ticketId,
          roomInfo,
        },
        (response) => {
          if (!response || !response.success) {
            this.cleanup();
            reject(new Error(response?.message || "Failed to initiate call"));
            return;
          }

          this.currentCall = {
            callId: response.callId,
            role: "caller",
            partnerId: receiverId,
            partnerName: receiverName,
            partnerRole: receiverRole,
            callType,
            ticketId,
            roomInfo,
            status: "outgoing_ringing",
          };

          this.startOutgoingRingTone();
          this.notify();
          resolve(this.currentCall);
        }
      );
    });
  }

  /**
   * ACCEPT AN INCOMING CALL
   */
  async acceptCall() {
    if (!this.currentCall || !this.socket) return;
    this.stopRingtone();

    await this.acquireLocalStream(this.currentCall.callType);
    this.setupPeerConnection();

    return new Promise((resolve, reject) => {
      this.socket.emit("call:accept", { callId: this.currentCall.callId }, (response) => {
        if (!response || !response.success) {
          this.cleanup();
          reject(new Error(response?.message || "Failed to accept call"));
          return;
        }

        this.currentCall.status = "connected";
        this.currentCall.connectedAt = new Date();
        this.notify();
        resolve(this.currentCall);
      });
    });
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
  endCall(endReason = "normal") {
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
   * WebRTC Create Offer
   */
  async createOffer() {
    if (!this.peerConnection || !this.currentCall) return;
    try {
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);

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
   * CONTROLS: Toggle Camera Video On/Off
   */
  toggleVideo() {
    if (!this.localStream) return;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      this.isVideoOff = !videoTrack.enabled;
      this.notify();
    }
  }

  /**
   * CONTROLS: Switch Front / Back Camera
   */
  async switchCamera() {
    if (!this.localStream || this.currentCall?.callType !== "video") return;
    const nextMode = this.facingMode === "user" ? "environment" : "user";

    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextMode },
      });
      const newVideoTrack = newStream.getVideoTracks()[0];

      if (this.peerConnection) {
        const sender = this.peerConnection.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender) {
          sender.replaceTrack(newVideoTrack);
        }
      }

      const oldVideoTrack = this.localStream.getVideoTracks()[0];
      if (oldVideoTrack) oldVideoTrack.stop();

      this.localStream.removeTrack(oldVideoTrack);
      this.localStream.addTrack(newVideoTrack);
      this.facingMode = nextMode;
      this.notify();
    } catch (err) {
      console.warn("[CallService] switchCamera error:", err);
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

  /**
   * PROCEDURAL AUDIO: Incoming Ringtone (Synthesizes sound via Web Audio API)
   */
  startRingtone() {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      this.stopRingtone();

      const playChime = () => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, this.audioCtx.currentTime); // C5
        osc.frequency.setValueAtTime(659.25, this.audioCtx.currentTime + 0.15); // E5

        gain.gain.setValueAtTime(0.2, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.6);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.6);
      };

      playChime();
      this.ringInterval = setInterval(playChime, 2500);
    } catch (_) {}
  }

  /**
   * PROCEDURAL AUDIO: Outgoing Ringing Beep
   */
  startOutgoingRingTone() {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      this.stopRingtone();

      const playRingback = () => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(440, this.audioCtx.currentTime);

        gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 1.2);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start();
        osc.stop(this.audioCtx.currentTime + 1.2);
      };

      playRingback();
      this.ringInterval = setInterval(playRingback, 3000);
    } catch (_) {}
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

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.remoteStream = null;
    this.currentCall = null;
    this.isMuted = false;
    this.isVideoOff = false;
    this.notify();
  }
}

export const callService = new CallService();
