const express = require("express");
const router = express.Router();
const CallSession = require("./callSession.model");
const callingConfig = require("./callingConfig");
const { authenticateToken } = require("../middlewares/auth.middleware");

// GET /api/v1/calling/config - Returns STUN/TURN servers & constraints
router.get("/config", authenticateToken, (req, res) => {
  return res.status(200).json({
    success: true,
    iceServers: callingConfig.iceServers,
    audioConstraints: callingConfig.audioConstraints,
    videoConstraints: callingConfig.videoConstraints,
  });
});

// GET /api/v1/calling/history - Returns caller's recent call audit ledger
router.get("/history", authenticateToken, async (req, res) => {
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
