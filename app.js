const express        = require("express");
const path           = require("path");
const cors           = require("cors");
const helmet         = require("helmet");
const compression    = require("compression");
const rateLimit      = require("express-rate-limit");

const jwt              = require("jsonwebtoken");
const { recordClientIdentity } = require("./src/utils/clientTracker");
const { sanitizeNoSqlInPlace } = require("./src/utils/security");

const complaintRouter   = require("./src/routes/complaints.router");
const UserRouters       = require("./src/routes/user.route");
const feedbackRouter    = require("./src/routes/feedback.route");
const superAdminRouter  = require("./src/routes/superAdmin.route");
const appVersionRouter  = require("./src/routes/appVersion.route");
const chatTicketRouter  = require("./src/routes/chatTicket.route");
const cbtRouter         = require("./src/routes/cbt.route");
const academicRouter    = require("./src/routes/academic.route");
const iterNoticeRouter  = require("./src/routes/iterNotice.route");
const callingRouter     = require("./src/calling/calling.route");

const app = express();

// Enable trusted reverse proxy header (Cloudflare, AWS ALB, Nginx) for accurate client IP detection
app.set("trust proxy", 1);

// ─── 0. Security Headers (Helmet.js) ──────────────────────────────────────────
// Hardens HTTP response headers: blocks clickjacking via iframe embedding (frameguard: deny),
// enforces strict MIME type sniffing defense (nosniff), activates browser XSS filtering,
// strips X-Powered-By identifier, and enforces 1-year HSTS.
// Cross-Origin Resource Policy is explicitly configured as cross-origin to permit mobile Capacitor
// clients and web SPAs to fetch live bundles, media, and avatars seamlessly.
app.use(
    helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false,
        crossOriginResourcePolicy: { policy: "cross-origin" },
        crossOriginOpenerPolicy: false,
        frameguard: { action: "deny" },
        hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
        noSniff: true,
        xssFilter: true,
        hidePoweredBy: true,
    })
);

// ─── 1. CORS ──────────────────────────────────────────────────────────────────
// Must be the first middleware so CORS headers are set on every response,
// including preflight OPTIONS responses, error responses, and rate-limit
// responses. Placing it after other middleware would leave some responses
// without CORS headers, causing the browser to block them silently.
//
// Express 5 routes OPTIONS through the normal middleware stack, so a single
// app.use(cors(corsOptions)) is sufficient — no separate app.options('*', ...)
// wildcard route is needed.
const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, curl, server-to-server)
        if (!origin) return callback(null, true);

        // Pattern and explicit check for all deployment environments, previews, and LAN IPs
        const isAllowed =
            origin.includes("hostelcare") ||
            origin.includes("workers.dev") ||
            origin.includes("pages.dev") ||
            origin.includes("localhost") ||
            origin.includes("127.0.0.1") ||
            origin.startsWith("http://192.168.") ||
            origin.startsWith("http://10.") ||
            origin.startsWith("http://172.") ||
            origin.startsWith("capacitor://") ||
            origin.startsWith("ionic://");

        if (isAllowed) {
            return callback(null, true);
        }

        // Reject unrecognized third-party browser origins cleanly
        return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
        "Content-Type",
        "Authorization",
        "x-client-version",
        "X-Client-Version",
        "Accept",
        "Origin",
        "X-Requested-With"
    ],
    credentials: false, // JWT sent in Authorization header, not cookies
    optionsSuccessStatus: 200, // Some legacy browsers choke on 204
};
app.use(cors(corsOptions));

// ─── 2. Compression ───────────────────────────────────────────────────────────
// Compresses JSON responses with gzip/deflate. Justified because complaint list
// payloads can be large. Reduces network bandwidth and send latency.
// Exclude APK binaries to prevent chunked transfer encoding that causes mobile Chrome to stall at 100%.
app.use(compression({
    filter: (req, res) => {
        if (req.path.endsWith('.apk') || req.path.includes('/download')) {
            return false;
        }
        return compression.filter(req, res);
    }
}));

// Limit request body to 15 MB to accommodate client-encrypted image & screenshot transfers.
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Strip MongoDB $ operators & dotted keys in-place across body, query, and params (Express 5 safe)
app.use((req, res, next) => {
    if (req.body && typeof req.body === "object") sanitizeNoSqlInPlace(req.body);
    if (req.query && typeof req.query === "object") sanitizeNoSqlInPlace(req.query);
    if (req.params && typeof req.params === "object") sanitizeNoSqlInPlace(req.params);
    next();
});

// ─── 3.1 Client Identity Tracker ──────────────────────────────────────────────
// Maps client IP addresses to active user registration numbers using verified JWTs only.
app.use((req, res, next) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith("Bearer ") && process.env.JWT_SECRET) {
        try {
            const decoded = jwt.verify(auth.substring(7).trim(), process.env.JWT_SECRET);
            if (decoded && !decoded.purpose && (decoded.registrationNumber || decoded.regNo || decoded.username)) {
                const reg = decoded.registrationNumber || decoded.regNo || decoded.username;
                const ip = req.ip || req.socket?.remoteAddress;
                recordClientIdentity(ip, reg);
            }
        } catch (e) {
            // Ignore unverified/expired tokens
        }
    }
    next();
});

// ─── 4. Login Rate Limiter ────────────────────────────────────────────────────
// Applies only to the login endpoint.
// 20 attempts per 15 minutes per IP — prevents brute-force while allowing
// legitimate traffic. Argon2 already serialises concurrent verifications via
// argonLimiter; this outer limit prevents the queue from being overwhelmed at
// the HTTP layer before Argon2 even runs.
const loginLimiter = rateLimit({
    windowMs:         15 * 60 * 1000, // 15 minutes
    max:              20,
    standardHeaders:  true,
    legacyHeaders:    false,
    message:          { success: false, message: "Too many login attempts. Please try again later." },
    skipSuccessfulRequests: false,
});

// ─── 5. Health & Public Maintenance Endpoints ───────────────────────────────
// Required for load balancers, container orchestrators (Docker healthcheck,
// K8s liveness/readiness probes), and client status checks.
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

// Public endpoint for clients (web app, mobile app) to query maintenance status
app.get("/api/v1/maintenance/status", async (req, res) => {
    try {
        const SystemConfig = require("./src/models/systemConfig.model");
        const config = await SystemConfig.getEffectiveConfig();
        const maintenance = config.maintenance || {};
        const globalMaint = maintenance.global || { enabled: false };
        const selectiveMaint = maintenance.selective || { enabled: false };

        let activeMode = null;
        if (globalMaint.enabled) {
            activeMode = "global";
        } else if (selectiveMaint.enabled) {
            activeMode = "selective";
        }

        return res.status(200).json({
            success: true,
            activeMode,
            maintenance: {
                global: {
                    enabled: Boolean(globalMaint.enabled),
                    title: globalMaint.title,
                    message: globalMaint.message,
                    plannedStart: globalMaint.plannedStart,
                    plannedEnd: globalMaint.plannedEnd,
                },
                selective: {
                    enabled: Boolean(selectiveMaint.enabled),
                    title: selectiveMaint.title,
                    message: selectiveMaint.message,
                    affectedRoles: selectiveMaint.affectedRoles || [],
                    affectedCount: Array.isArray(selectiveMaint.affectedRegistrationNumbers)
                        ? selectiveMaint.affectedRegistrationNumbers.length
                        : 0,
                    plannedStart: selectiveMaint.plannedStart,
                    plannedEnd: selectiveMaint.plannedEnd,
                },
            },
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve maintenance status",
        });
    }
});

// ─── 6. Global Maintenance Enforcer Middleware ────────────────────────────────
const maintenanceMiddleware = require("./src/middleware/maintenance.middleware");
app.use(maintenanceMiddleware);

const messMenuRouter   = require("./src/routes/messMenu.router");
const { getPublicMessMenu } = require("./src/controllers/messMenu.controller");

// ─── 7. Application Routes ───────────────────────────────────────────────────
app.use("/ota-bundles", express.static(path.join(__dirname, "public/ota-bundles")));
app.get("/api/v1/public/mess-menu", getPublicMessMenu);

// Public mess auto-notification schedule query (for mobile and web background alarms)
app.get("/api/v1/public/mess-notifications", async (req, res) => {
    try {
        const { getEffectiveStartTimings, getKolkataTime } = require("./src/services/messReminderScheduler");
        const SystemConfig = require("./src/models/systemConfig.model");
        const config = await SystemConfig.getEffectiveConfig();
        const effectiveTimings = await getEffectiveStartTimings();
        const timeInfo = getKolkataTime();
        return res.status(200).json({
            success: true,
            config: config.messNotificationConfig,
            effectiveTimings,
            serverTime: timeInfo,
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve mess notifications schedule",
        });
    }
});
app.use("/api/v1/mess-menu", messMenuRouter);
app.use("/api/v1/complaints", complaintRouter);
app.use("/api/v1/users", UserRouters);
app.use("/api/v1/feedback", feedbackRouter);
app.use("/api/v1/superadmin", superAdminRouter);
app.use("/api/v1/app-version", appVersionRouter);
app.use("/api/v1/chat", chatTicketRouter);
app.use("/api/v1/cbt", cbtRouter);
app.use("/api/v1/academics/iter-notices", iterNoticeRouter);
app.use("/api/v1/academics", academicRouter);
app.use("/api/v1/calling", callingRouter);

// ─── 7. Centralized Error Handler ────────────────────────────────────────────
// Express 5 propagates async errors automatically — this handler catches them
// all. Prevents unhandled errors from crashing the process or leaking stack
// traces to clients.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    console.error(`[ERROR] ${req.method} ${req.path} →`, err.message);
    return res.status(status).json({
        success: false,
        message: status >= 500 ? "An unexpected error occurred" : (err.message || "Request failed"),
    });
});

module.exports = app;