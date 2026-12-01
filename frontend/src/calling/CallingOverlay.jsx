import React, { useEffect, useRef, useState } from "react";
import { useCall } from "./useCall";
import { useAuth } from "../hooks/useAuth";
import "./CallingOverlay.css";

export default function CallingOverlay() {
  const { user } = useAuth();
  const {
    currentCall,
    localStream,
    remoteStream,
    isMuted,
    isVideoOff,
    remoteVideoOff,
    facingMode,
    isInPiP,
    isMiniPip,
    resumeNonce,
    formattedDuration,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleVideo,
    switchCamera,
    captureSnapshot,
    enterPipMode,
    exitMiniPip,
  } = useCall();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [snapshotToast, setSnapshotToast] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  // Clock for anti-leak watermark
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Bind local stream to local video element (auto-resumes after camera switch / app switch / PiP)
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      if (localVideoRef.current.srcObject !== localStream) {
        localVideoRef.current.srcObject = localStream;
      }
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [localStream, isVideoOff, facingMode, currentCall?.status, resumeNonce, isInPiP, isMiniPip]);

  // Bind remote stream to remote video element (auto-resumes after app switch / PiP)
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      if (remoteVideoRef.current.srcObject !== remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      remoteVideoRef.current.play?.().catch(() => {});
    }
  }, [remoteStream, remoteVideoOff, currentCall?.status, resumeNonce, isInPiP, isMiniPip]);

  if (!currentCall) return null;

  const isIncoming = currentCall.status === "incoming_ringing";
  const isOutgoing = currentCall.status === "outgoing_ringing";
  const isConnected = currentCall.status === "connected";
  const isTerminated = ["rejected", "missed", "ended"].includes(currentCall.status);
  const isVideo = currentCall.callType === "video";

  // 1. INCOMING CALL PROMPT (WhatsApp-style Floating Card)
  if (isIncoming) {
    return (
      <div className="hc-call-overlay-root">
        <div className="hc-call-incoming-card">
          <div className="hc-call-incoming-header">
            <div className="hc-call-avatar-wrapper">
              <div className="hc-call-avatar">
                {currentCall.partnerName ? currentCall.partnerName.charAt(0).toUpperCase() : "U"}
              </div>
              <div className="hc-call-pulse-ring" />
            </div>

            <div className="hc-call-incoming-info">
              <div className={`hc-call-incoming-badge ${isVideo ? "video" : ""}`}>
                {isVideo ? "📹 Incoming HD Video Call" : "📞 Incoming Voice Call"}
              </div>
              <h4 className="hc-call-incoming-name">{currentCall.partnerName || "HostelCare User"}</h4>
              <div className="hc-call-incoming-role">
                {currentCall.partnerRole ? currentCall.partnerRole.toUpperCase() : "HOSTEL CARE USER"}
                {currentCall.roomInfo ? ` • ${currentCall.roomInfo}` : ""}
              </div>

              {currentCall.ticketId && (
                <div className="hc-call-incoming-ticket">
                  🎫 Ticket #{currentCall.ticketId.slice(-6)}
                </div>
              )}
            </div>
          </div>

          <div className="hc-call-incoming-actions">
            <button className="hc-call-btn-decline" onClick={() => rejectCall("receiver_declined")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
              Decline
            </button>

            <button className="hc-call-btn-accept" onClick={() => acceptCall()}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
              </svg>
              Accept
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. ACTIVE / OUTGOING FULLSCREEN INTERFACE
  const handleSnapshotClick = () => {
    if (remoteVideoRef.current) {
      const dataUrl = captureSnapshot(remoteVideoRef.current);
      if (dataUrl) {
        const link = document.createElement("a");
        link.download = `complaint_evidence_${Date.now()}.jpg`;
        link.href = dataUrl;
        link.click();

        setSnapshotToast(true);
        setTimeout(() => setSnapshotToast(false), 2500);
      }
    }
  };

  const watermarkText = `${user?.registrationNumber || user?.role || "HC"} • ${currentTime} • SECURE`;

  return (
    <div
      className={`hc-call-fullscreen ${isInPiP ? "is-pip" : ""} ${isMiniPip && !isInPiP ? "is-mini-pip" : ""}`}
      onClick={isMiniPip && !isInPiP ? exitMiniPip : undefined}
    >
      {isMiniPip && !isInPiP && (
        <div className="hc-call-minipip-bar">
          <span>{formattedDuration}</span>
          <button
            type="button"
            className="hc-call-minipip-expand"
            onClick={(e) => {
              e.stopPropagation();
              exitMiniPip();
            }}
            title="Expand Call"
          >
            ⤢
          </button>
          <button
            type="button"
            className="hc-call-minipip-hangup"
            onClick={(e) => {
              e.stopPropagation();
              endCall("user_hung_up");
            }}
            title="End Call"
          >
            ✕
          </button>
        </div>
      )}
      {/* Anti-Leak Live Security Watermark Overlay */}
      <div className="hc-call-watermark-overlay">
        {[...Array(9)].map((_, i) => (
          <div key={i} className="hc-call-watermark-tag">
            {watermarkText}
          </div>
        ))}
      </div>

      {/* Snapshot Toast Indicator */}
      {snapshotToast && (
        <div className="hc-call-status-toast">
          📸 Complaint Evidence Snapshot Captured (HD)
        </div>
      )}

      {/* Status banner for rejected/missed/ended */}
      {isTerminated && (
        <div className="hc-call-status-toast" style={{ background: "rgba(239, 68, 68, 0.92)" }}>
          {currentCall.status === "rejected"
            ? `❌ Call Declined: ${currentCall.endReason || "User unavailable"}`
            : currentCall.status === "missed"
            ? `⏳ No Answer: ${currentCall.endReason || "Call Missed"}`
            : `📞 Call Ended (${formattedDuration})`}
        </div>
      )}

      {/* Media Canvas Area */}
      {/* Remote Video Container - Keep mounted with opacity to preserve GPU hardware decoding textures */}
      <div
        className="hc-call-remote-video-wrap"
        style={{
          opacity: isVideo && isConnected && remoteStream && !remoteVideoOff ? 1 : 0,
          pointerEvents: isVideo && isConnected && remoteStream && !remoteVideoOff ? "auto" : "none",
          zIndex: 1,
        }}
      >
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="hc-call-remote-video"
        />
      </div>

      {/* Fallback Audio / Ringing / Remote-Camera-Off Stage */}
      {(!isVideo || !isConnected || !remoteStream || remoteVideoOff) && (
        <div className="hc-call-audio-stage" style={{ zIndex: 2 }}>
          <div className="hc-call-audio-avatar">
            {currentCall.partnerName ? currentCall.partnerName.charAt(0).toUpperCase() : "U"}
          </div>

          <div className="hc-call-sound-wave">
            <span className="hc-call-wave-bar" />
            <span className="hc-call-wave-bar" />
            <span className="hc-call-wave-bar" />
            <span className="hc-call-wave-bar" />
            <span className="hc-call-wave-bar" />
          </div>

          <div style={{ color: "rgba(255,255,255,0.75)", fontSize: "1rem", fontWeight: 600 }}>
            {isOutgoing
              ? `Calling ${currentCall.partnerName}... (Ringing)`
              : remoteVideoOff
              ? `${currentCall.partnerName} turned camera off`
              : isConnected
              ? "End-to-End Encrypted HD Audio"
              : currentCall.status}
          </div>
        </div>
      )}

      {/* Local Video Picture-in-Picture (PiP) */}
      {isVideo && localStream && (
        <div className="hc-call-local-pip" onClick={switchCamera} title="Click to Flip Camera">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="hc-call-local-video"
            style={{
              opacity: !isVideoOff ? 1 : 0,
              visibility: !isVideoOff ? "visible" : "hidden",
              transform: facingMode === "user" ? "scaleX(-1)" : "none",
            }}
          />
          {isVideoOff && (
            <div className="hc-call-pip-off">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"></line>
                <path d="M21 21l-5.6-3.72V17a2 2 0 0 0-2-2H9.4M16 8V6a2 2 0 0 0-2-2H7.4L3 1.6"></path>
                <rect x="2" y="6" width="14" height="12" rx="2"></rect>
              </svg>
              <span>Camera Off</span>
            </div>
          )}
        </div>
      )}

      {/* Top Header Bar */}
      <div className="hc-call-header">
        <div className="hc-call-header-meta">
          <h3 className="hc-call-header-name">{currentCall.partnerName || "HostelCare User"}</h3>
          <div className="hc-call-header-sub">
            <span>{isOutgoing ? "Ringing..." : isConnected ? formattedDuration : currentCall.status}</span>
            <span>•</span>
            <span style={{ textTransform: "capitalize" }}>{currentCall.partnerRole || "Member"}</span>
            {currentCall.roomInfo ? <span>• {currentCall.roomInfo}</span> : null}
          </div>
        </div>

        <div className="hc-call-security-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
          E2EE P2P
        </div>
      </div>

      {/* Bottom Luxury Control Dock */}
      <div className="hc-call-bottom-dock">
        {/* Toggle Microphone */}
        <button
          className={`hc-call-action-btn ${isMuted ? "active-off" : ""}`}
          onClick={toggleMute}
          title={isMuted ? "Unmute Mic" : "Mute Mic"}
        >
          {isMuted ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="1" y1="1" x2="23" y2="23"></line>
              <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
              <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
          )}
        </button>

        {/* Toggle Video (If video call) */}
        {isVideo && (
          <button
            className={`hc-call-action-btn ${isVideoOff ? "active-off" : ""}`}
            onClick={toggleVideo}
            title={isVideoOff ? "Turn On Camera" : "Turn Off Camera"}
          >
            {isVideoOff ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"></line>
                <path d="M21 21l-5.6-3.72V17a2 2 0 0 0-2-2H9.4M16 8V6a2 2 0 0 0-2-2H7.4L3 1.6"></path>
                <rect x="2" y="6" width="14" height="12" rx="2"></rect>
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="23 7 16 12 23 17 23 7"></polygon>
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
              </svg>
            )}
          </button>
        )}

        {/* Flip Camera (Video call on mobile/tablet) */}
        {isVideo && !isVideoOff && (
          <button
            className="hc-call-action-btn"
            onClick={switchCamera}
            title="Switch Camera (Front / Rear)"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 10c0-4.418-3.582-8-8-8s-8 3.582-8 8c0 1.5.41 2.9 1.12 4.1L3 16l4-1-1-4c-.64-.95-1-2.07-1-3.26 0-3.314 2.686-6 6-6s6 2.686 6 6c0 1.19-.36 2.31-1 3.26l-1 4 4 1-2.12-1.9c.71-1.2 1.12-2.6 1.12-4.1z"></path>
            </svg>
          </button>
        )}

        {/* Evidence Snapshot (Video call & connected) */}
        {isVideo && isConnected && (
          <button
            className="hc-call-action-btn"
            onClick={handleSnapshotClick}
            title="Take Complaint Evidence Snapshot"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
            </svg>
          </button>
        )}

        {/* Picture-in-Picture Minimize Window */}
        {isVideo && isConnected && (
          <button
            className="hc-call-action-btn"
            onClick={enterPipMode}
            title="Minimize to Floating PiP Window"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="2" ry="2"></rect>
              <rect x="11" y="11" width="9" height="7" rx="1" fill="currentColor"></rect>
            </svg>
          </button>
        )}

        {/* Red Hang Up Button */}
        <button
          className="hc-call-action-btn hangup"
          onClick={() => endCall(isOutgoing ? "user_cancelled" : "user_hung_up")}
          title="End Call"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path>
            <line x1="23" y1="1" x2="1" y2="23"></line>
          </svg>
        </button>
      </div>
    </div>
  );
}
