package com.hostelcare.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.ref.WeakReference;

/**
 * CallBridgePlugin — Native Capacitor Bridge for WhatsApp-Grade Calling & Anti-Freeze PiP
 * Syncs JWT tokens for lockscreen decline actions, starts/stops Ongoing Call Foreground Service,
 * delivers pending cold-start Answer actions, and forwards real-time Notification/PiP events to JS.
 */
@CapacitorPlugin(name = "CallBridgePlugin")
public class CallBridgePlugin extends Plugin {

    private static final String TAG = "CallBridgePlugin";
    private static WeakReference<CallBridgePlugin> activeInstance = null;
    private static JSObject pendingCallAction = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void setPendingCallAction(JSObject payload) {
        pendingCallAction = payload;
    }

    public static boolean isPluginActive() {
        return activeInstance != null && activeInstance.get() != null;
    }

    public static void dispatchNativeEvent(String eventName, JSObject payload) {
        CallBridgePlugin instance = activeInstance != null ? activeInstance.get() : null;
        if (instance != null) {
            try {
                instance.notifyListeners(eventName, payload);
            } catch (Exception e) {
                Log.w(TAG, "Error dispatching native event " + eventName + ": " + e.getMessage());
            }
        }
    }

    @PluginMethod
    public void setAuthToken(PluginCall call) {
        String token = call.getString("token");
        CallRingtoneController.saveAuthToken(getContext(), token);
        JSObject ret = new JSObject();
        ret.put("saved", token != null && !token.isEmpty());
        call.resolve(ret);
    }

    @PluginMethod
    public void setCallVideoState(PluginCall call) {
        boolean inCall = Boolean.TRUE.equals(call.getBoolean("inCall", false));
        boolean isVideoCall = Boolean.TRUE.equals(call.getBoolean("isVideoCall", false));
        MainActivity.setCallFlags(inCall, isVideoCall);
        JSObject ret = new JSObject();
        ret.put("inCall", inCall);
        ret.put("isVideoCall", isVideoCall);
        call.resolve(ret);
    }

    @PluginMethod
    public void startOngoingCall(PluginCall call) {
        try {
            String callId = call.getString("callId", "");
            String partnerName = call.getString("partnerName", "HostelCare User");
            String callType = call.getString("callType", "voice");

            CallRingtoneController.stopRinging();
            CallRingtoneController.cancelIncomingNotification(getContext(), callId);
            IncomingCallActivity.finishIfMatching(callId);

            MainActivity.setCallFlags(true, "video".equalsIgnoreCase(callType));

            Intent svcIntent = new Intent(getContext(), CallForegroundService.class);
            svcIntent.setAction(CallForegroundService.ACTION_START_ONGOING);
            svcIntent.putExtra("callId", callId);
            svcIntent.putExtra("partnerName", partnerName);
            svcIntent.putExtra("callType", callType);

            ContextCompat.startForegroundService(getContext(), svcIntent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to start ongoing call service: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stopOngoingCall(PluginCall call) {
        try {
            MainActivity.setCallFlags(false, false);
            Intent stopIntent = new Intent(getContext(), CallForegroundService.class);
            stopIntent.setAction(CallForegroundService.ACTION_STOP_ONGOING);
            getContext().stopService(stopIntent);
            CallRingtoneController.stopRinging();

            JSObject ret = new JSObject();
            ret.put("stopped", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.resolve(new JSObject().put("stopped", false));
        }
    }

    @PluginMethod
    public void cancelIncomingNotification(PluginCall call) {
        String callId = call.getString("callId", "");
        CallRingtoneController.stopRinging();
        CallRingtoneController.cancelIncomingNotification(getContext(), callId);
        IncomingCallActivity.finishIfMatching(callId);
        call.resolve(new JSObject().put("cancelled", true));
    }

    @PluginMethod
    public void consumePendingCallAction(PluginCall call) {
        JSObject result = pendingCallAction;
        pendingCallAction = null;
        if (result != null) {
            call.resolve(result);
        } else {
            call.resolve(new JSObject());
        }
    }

    @PluginMethod
    public void enterPipMode(PluginCall call) {
        MainActivity activity = getActivity() instanceof MainActivity ? (MainActivity) getActivity() : null;
        if (activity != null) {
            activity.runOnUiThread(() -> {
                boolean entered = activity.tryEnterVideoPip();
                call.resolve(new JSObject().put("entered", entered));
            });
        } else {
            call.resolve(new JSObject().put("entered", false));
        }
    }

    @PluginMethod
    public void checkFullScreenPermission(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                granted = nm.canUseFullScreenIntent();
            }
        }
        call.resolve(new JSObject().put("granted", granted));
    }
}
