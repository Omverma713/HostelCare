const express = require("express");
const router = express.Router();
const CallSession = require("./callSession.model");
const callingConfig = require("./callingConfig");
const authMiddleware = require("../middleware/auth.middleware");
const { rejectActiveCall, endActiveCall, getActiveIncomingCallForUser } = require("./callingSocket");

// GET /api/v1/calling/config - Returns STUN/TURN servers & constraints
router.get("/config", authMiddleware, (req, res) => {
  return res.status(200).json({
    success: true,
    iceServers: callingConfig.iceServers,
    audioConstraints: callingConfig.audioConstraints,
    videoConstraints: callingConfig.videoConstraints,
  });
});

// GET /api/v1/calling/pending - Check if user has a ringing incoming call (used after notification wake)
router.get("/pending", authMiddleware, (req, res) => {
  const userId = req.user._id || req.user.id;
  const pendingCall = getActiveIncomingCallForUser(userId);
  return res.status(200).json({
    success: true,
    pendingCall,
  });
});

// POST /api/v1/calling/reject - Allows native lockscreen Decline button to reject a call even if WebView is killed
router.post("/reject", authMiddleware, async (req, res) => {
  try {
    const { callId, reason = "receiver_declined" } = req.body || {};
    if (!callId) {
      return res.status(400).json({ success: false, message: "callId is required" });
    }
    const userId = req.user._id || req.user.id;
    const result = await rejectActiveCall(callId, reason, userId);
    return res.status(result.success ? 200 : 403).json(result);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/v1/calling/end - Allows ongoing notification Hang Up button to terminate a call reliably
router.post("/end", authMiddleware, async (req, res) => {
  try {
    const { callId, endReason = "notification_hangup" } = req.body || {};
    if (!callId) {
      return res.status(400).json({ success: false, message: "callId is required" });
    }
    const userId = req.user._id || req.user.id;
    const result = await endActiveCall(callId, endReason, userId);
    return res.status(result.success ? 200 : 403).json(result);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/v1/calling/history - Returns caller's recent call audit ledger
router.get("/history", authMiddleware, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const calls = await CallSession.find({
      $or: [{ callerId: userId }, { receiverId: userId }],
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    return res.status(200).json({
      success: true,
      calls,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
