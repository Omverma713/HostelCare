/**
 * callingConfig.js — STUN / TURN & WebRTC Audio/Video Quality Profiles
 * Provides Google public STUN servers and low-latency audio/video parameters.
 */

const callingConfig = {
  // Trimmed fast STUN servers + optional TURN relay via env (TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL)
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    ...(process.env.TURN_URLS
      ? [
          {
            urls: process.env.TURN_URLS.split(",").map((u) => u.trim()).filter(Boolean),
            ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME } : {}),
            ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL } : {}),
          },
        ]
      : []),
  ],

  // HD Audio Constraints (Opus Fullband 48kHz with built-in noise suppression)
  audioConstraints: {
    channelCount: 1,
    sampleRate: 48000,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },

  // Low-Latency qHD Video Constraints (Adaptive 540p @ 24fps for smooth mobile/Wi-Fi streaming)
  videoConstraints: {
    width: { min: 480, ideal: 960, max: 1280 },
    height: { min: 360, ideal: 540, max: 720 },
    frameRate: { min: 15, ideal: 24, max: 30 },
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
