/**
 * callingConfig.js — STUN / TURN & WebRTC Audio/Video Quality Profiles
 * Provides Google public STUN servers and low-latency audio/video parameters.
 */

const callingConfig = {
  // Google Global Public STUN Servers (100% Free & Fast NAT resolution)
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun4.l.google.com:19302" },
  ],

  // HD Audio Constraints (Opus Fullband 48kHz with built-in noise suppression)
  audioConstraints: {
    channelCount: 1,
    sampleRate: 48000,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },

  // HD Video Constraints (Adaptive 720p @ 30fps)
  videoConstraints: {
    width: { min: 640, ideal: 1280, max: 1920 },
    height: { min: 480, ideal: 720, max: 1080 },
    frameRate: { min: 15, ideal: 30, max: 30 },
    facingMode: "user",
  },

  // 1-Bar Low-Bandwidth Fallback Constraints
  lowBandwidthVideoConstraints: {
    width: { ideal: 480 },
    height: { ideal: 360 },
    frameRate: { ideal: 15 },
  },

  // Ring timeout in seconds before auto-marking as 'missed'
  ringTimeoutSeconds: 35,
};

module.exports = callingConfig;
