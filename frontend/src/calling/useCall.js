import { useState, useEffect, useCallback, useRef } from "react";
import { callService } from "./CallService";
import { useAuth } from "../hooks/useAuth";

export function useCall() {
  const { user } = useAuth();
  const [callState, setCallState] = useState(callService.getState());
  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef(null);

  // Sync state with CallService
  useEffect(() => {
    const unsubscribe = callService.subscribe((newState) => {
      setCallState(newState);
    });
    return () => unsubscribe();
  }, []);

  // Connect socket when user token is available
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token && user) {
      callService.connect(token);
    }
  }, [user]);

  // Duration timer during active connected call
  useEffect(() => {
    if (callState.currentCall?.status === "connected") {
      setCallDuration(0);
      timerRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setCallDuration(0);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [callState.currentCall?.status]);

  const startCall = useCallback(
    async ({ receiverId, receiverName, receiverRole, callType = "voice", ticketId, roomInfo }) => {
      return await callService.startCall({
        receiverId,
        receiverName,
        receiverRole,
        callType,
        ticketId,
        roomInfo,
      });
    },
    []
  );

  const acceptCall = useCallback(async () => {
    return await callService.acceptCall();
  }, []);

  const rejectCall = useCallback((reason) => {
    callService.rejectCall(reason);
  }, []);

  const endCall = useCallback((reason) => {
    callService.endCall(reason);
  }, []);

  const toggleMute = useCallback(() => {
    callService.toggleMute();
  }, []);

  const toggleVideo = useCallback(() => {
    callService.toggleVideo();
  }, []);

  const switchCamera = useCallback(async () => {
    await callService.switchCamera();
  }, []);

  const captureSnapshot = useCallback((videoEl) => {
    return callService.captureSnapshot(videoEl);
  }, []);

  const enterPipMode = useCallback(async () => {
    return await callService.enterPipMode();
  }, []);

  const exitMiniPip = useCallback(() => {
    callService.exitMiniPip();
  }, []);

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return {
    ...callState,
    callDuration,
    formattedDuration: formatDuration(callDuration),
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleVideo,
    switchCamera,
    captureSnapshot,
    enterPipMode,
    exitMiniPip,
  };
}
