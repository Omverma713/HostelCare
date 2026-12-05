const express = require("express");
const rateLimit = require("express-rate-limit");
const authMiddleware = require("../middleware/auth.middleware");
const router = express.Router();
const {
  getNotices,
  getNoticeById,
  proxyNoticeImage,
  downloadNoticePdf,
  renderMobileNoticeView,
  triggerSyncNotices,
} = require("../controllers/iterNotice.controller");

const noticeSyncLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Notice sync cooldown active. Please wait a few minutes." },
});

// Public endpoints (all authenticated or guest students can view official ITER notices)
router.get("/", getNotices);
router.get("/:id", getNoticeById);
router.get("/:id/preview", proxyNoticeImage);
router.get("/:id/download", downloadNoticePdf);
router.get("/:id/view", renderMobileNoticeView);
router.post("/sync", authMiddleware, noticeSyncLimiter, triggerSyncNotices);

module.exports = router;
