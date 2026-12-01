package com.hostelcare.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import com.getcapacitor.JSObject;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * CallActionReceiver — Background BroadcastReceiver for Notification Action Buttons
 * - ACTION_DECLINE_CALL: Silences ringtone, closes IncomingCallActivity, and calls POST /api/v1/calling/reject
 * - ACTION_HANGUP_CALL : Stops Ongoing Foreground Service, notifies WebView JS, and posts /api/v1/calling/end backup
 */
public class CallActionReceiver extends BroadcastReceiver {

    private static final String TAG = "CallActionReceiver";
    private static final String API_BASE = "https://api.hostelcare.live/api/v1/calling";

    public static final String ACTION_DECLINE_CALL = "com.hostelcare.app.ACTION_DECLINE_CALL";
    public static final String ACTION_HANGUP_CALL = "com.hostelcare.app.ACTION_HANGUP_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;

        String action = intent.getAction();
        String callId = intent.getStringExtra("callId");
        Log.i(TAG, "Received call notification action: " + action + " (callId=" + callId + ")");

        if (ACTION_DECLINE_CALL.equals(action)) {
            CallRingtoneController.stopRinging();
            CallRingtoneController.cancelIncomingNotification(context, callId);
            IncomingCallActivity.finishIfMatching(callId);

            JSObject payload = new JSObject();
            payload.put("action", "decline");
            payload.put("callId", callId != null ? callId : "");
            CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);

            if (callId != null && !callId.trim().isEmpty()) {
                fireAuthenticatedPost(context, "/reject", callId, "receiver_declined");
            }
        } else if (ACTION_HANGUP_CALL.equals(action)) {
            CallRingtoneController.stopRinging();
            CallRingtoneController.cancelIncomingNotification(context, callId);

            // Stop ongoing service cleanly without hitting Android O+ startService restrictions
            try {
                context.stopService(new Intent(context, CallForegroundService.class));
            } catch (Exception ignored) {}

            MainActivity.setCallFlags(false, false);

            JSObject payload = new JSObject();
            payload.put("action", "hangup");
            payload.put("callId", callId != null ? callId : "");
            CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);

            if (callId != null && !callId.trim().isEmpty()) {
                fireAuthenticatedPost(context, "/end", callId, "notification_hangup");
            }
        }
    }

    private void fireAuthenticatedPost(Context context, String endpointPath, String callId, String reason) {
        String token = CallRingtoneController.getAuthToken(context);
        if (token == null || token.isEmpty()) {
            Log.w(TAG, "No auth token synced for background call HTTP POST to " + endpointPath);
            return;
        }

        final PendingResult pendingResult = goAsync();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(API_BASE + endpointPath);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Authorization", "Bearer " + token);

                JSONObject body = new JSONObject();
                body.put("callId", callId);
                body.put("reason", reason);
                body.put("endReason", reason);

                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                    os.flush();
                }

                int code = conn.getResponseCode();
                Log.i(TAG, "Background POST " + endpointPath + " responded HTTP " + code);
            } catch (Exception e) {
                Log.w(TAG, "Background POST " + endpointPath + " error: " + e.getMessage());
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
                if (pendingResult != null) {
                    try { pendingResult.finish(); } catch (Exception ignored) {}
                }
            }
        }).start();
    }
}
