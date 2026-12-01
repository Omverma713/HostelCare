package com.hostelcare.app;

import android.app.ActivityManager;
import android.app.KeyguardManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.JSObject;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONArray;

import java.util.List;
import java.util.Map;

/**
 * HostelCare Native MessagingService
 * Provides authentic WhatsApp-fidelity chat notifications using Android's native NotificationCompat.MessagingStyle:
 * - Collapsed State: Shows ONLY the latest incoming message with smooth transition (zero horizontal clutter)
 * - Number Badge Pill: Displays [ N ∨ ] pill adjacent to expand chevron
 * - Expanded State: Vertically stacks all unread messages chronologically downwards
 * - In-Place Updates: Updates the same card using stable tag "chat_{ticketId}"
 */
public class HostelCareMessagingService extends FirebaseMessagingService {

    private static final String TAG = "HostelCareMsgService";
    public static final String CHAT_CHANNEL_ID = "chat_messages";

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        try {
            PushNotificationsPlugin.onNewToken(token);
        } catch (Exception e) {
            Log.w(TAG, "Error forwarding new FCM token to Capacitor: " + e.getMessage());
        }
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        try {
            Map<String, String> data = remoteMessage.getData();
            String type = data.get("type");
            String ticketId = data.get("ticketId");

            // 1. Handle WhatsApp-Style Incoming Voice & Video Call Push
            if ("incoming_call".equals(type)) {
                handleIncomingCallPush(data);
                return;
            }

            // 2. Handle Caller Cancel / Timeout / Answered Elsewhere
            if ("call_cancel".equals(type)) {
                handleCallCancelPush(data);
                return;
            }

            // 3. Handle Chat Messages using native WhatsApp MessagingStyle
            if ("chat_message".equals(type) || (ticketId != null && !ticketId.trim().isEmpty())) {
                boolean handled = showWhatsAppStyleChatNotification(data, remoteMessage);
                if (handled) {
                    // Message handled with MessagingStyle fidelity
                    return;
                }
            }

            // Fallback for general notifications, alerts and mess reminders
            super.onMessageReceived(remoteMessage);
            PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
        } catch (Exception err) {
            Log.e(TAG, "Exception in onMessageReceived: " + err.getMessage(), err);
            try {
                super.onMessageReceived(remoteMessage);
                PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
            } catch (Exception ignored) {}
        }
    }

    private boolean isAppVisibleAndUnlocked() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                return false;
            }
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                return false;
            }
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return false;
            List<ActivityManager.RunningAppProcessInfo> procs = am.getRunningAppProcesses();
            if (procs == null) return false;
            String pkg = getPackageName();
            for (ActivityManager.RunningAppProcessInfo proc : procs) {
                if (pkg.equals(proc.processName)
                        && proc.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) {
                    return true;
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    @SuppressWarnings("deprecation")
    private void handleIncomingCallPush(Map<String, String> data) {
        String callId = data.get("callId") != null ? data.get("callId") : "";
        String callerId = data.get("callerId") != null ? data.get("callerId") : "";
        String callerName = data.get("callerName") != null && !data.get("callerName").trim().isEmpty()
                ? data.get("callerName").trim() : "HostelCare User";
        String callerRole = data.get("callerRole") != null ? data.get("callerRole") : "member";
        String callType = data.get("callType") != null ? data.get("callType") : "voice";
        String ticketId = data.get("ticketId") != null ? data.get("ticketId") : "";
        String roomInfo = data.get("roomInfo") != null ? data.get("roomInfo") : "";
        boolean isVideo = "video".equalsIgnoreCase(callType);

        // If user already has app open and unlocked on screen, let Socket.IO / CallService handle in-app overlay
        if (isAppVisibleAndUnlocked() && CallBridgePlugin.isPluginActive()) {
            JSObject payload = new JSObject();
            payload.put("action", "incoming_push");
            payload.put("callId", callId);
            payload.put("callerId", callerId);
            payload.put("callerName", callerName);
            payload.put("callerRole", callerRole);
            payload.put("callType", callType);
            payload.put("ticketId", ticketId);
            payload.put("roomInfo", roomInfo);
            CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);
            Log.i(TAG, "Forwarded incoming_call push to active foreground WebView for " + callerName);
            return;
        }

        // App is in background, killed, or phone screen is locked -> Launch WhatsApp Lockscreen Ring & Heads-Up Notification
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock wakeLock = pm.newWakeLock(
                        PowerManager.FULL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                        "HostelCare::IncomingCallWake"
                );
                wakeLock.acquire(12000L);
            }
        } catch (Exception ignored) {}

        CallRingtoneController.startRinging(this, callId);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel callChannel = nm.getNotificationChannel(CallRingtoneController.INCOMING_CHANNEL_ID);
            if (callChannel == null) {
                callChannel = new NotificationChannel(
                        CallRingtoneController.INCOMING_CHANNEL_ID,
                        "Incoming Voice & Video Calls",
                        NotificationManager.IMPORTANCE_HIGH
                );
                callChannel.setDescription("WhatsApp-style fullscreen lockscreen alerts for incoming HostelCare calls");
                callChannel.setSound(null, null); // Handled cleanly by CallRingtoneController for instant stop on Answer/Decline
                callChannel.enableVibration(false);
                callChannel.enableLights(true);
                callChannel.setLightColor(0xFF22C55E);
                callChannel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(callChannel);
            }
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        int baseReq = CallRingtoneController.getIncomingNotifId(callId);

        // Fullscreen Lockscreen Activity Intent
        Intent fullScreenIntent = new Intent(this, IncomingCallActivity.class);
        fullScreenIntent.putExtra("callId", callId);
        fullScreenIntent.putExtra("callerId", callerId);
        fullScreenIntent.putExtra("callerName", callerName);
        fullScreenIntent.putExtra("callerRole", callerRole);
        fullScreenIntent.putExtra("callType", callType);
        fullScreenIntent.putExtra("ticketId", ticketId);
        fullScreenIntent.putExtra("roomInfo", roomInfo);
        fullScreenIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent fullScreenPI = PendingIntent.getActivity(this, baseReq, fullScreenIntent, piFlags);

        // Direct MainActivity Answer Intent (No BroadcastReceiver trampoline!)
        Intent answerIntent = new Intent(this, MainActivity.class);
        answerIntent.setAction("com.hostelcare.app.ACTION_ANSWER_CALL");
        answerIntent.putExtra("callAction", "accept");
        answerIntent.putExtra("callId", callId);
        answerIntent.putExtra("callerId", callerId);
        answerIntent.putExtra("callerName", callerName);
        answerIntent.putExtra("callerRole", callerRole);
        answerIntent.putExtra("callType", callType);
        answerIntent.putExtra("ticketId", ticketId);
        answerIntent.putExtra("roomInfo", roomInfo);
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent answerPI = PendingIntent.getActivity(this, baseReq + 1, answerIntent, piFlags);

        // Direct BroadcastReceiver Decline Intent
        Intent declineIntent = new Intent(this, CallActionReceiver.class);
        declineIntent.setAction(CallActionReceiver.ACTION_DECLINE_CALL);
        declineIntent.putExtra("callId", callId);
        PendingIntent declinePI = PendingIntent.getBroadcast(this, baseReq + 2, declineIntent, piFlags);

        Person callerPerson = new Person.Builder()
                .setName(callerName)
                .setKey("caller_" + callerId)
                .setImportant(true)
                .build();

        NotificationCompat.CallStyle callStyle = NotificationCompat.CallStyle
                .forIncomingCall(callerPerson, declinePI, answerPI)
                .setIsVideo(isVideo);

        String subLabel = isVideo ? "Incoming HD Video Call" : "Incoming Voice Call";
        if (!roomInfo.isEmpty()) {
            subLabel += " • " + roomInfo;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CallRingtoneController.INCOMING_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_hostelcare)
                .setColor(0xFF22C55E)
                .setContentTitle(callerName)
                .setContentText(subLabel)
                .setOngoing(true)
                .setAutoCancel(false)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setStyle(callStyle)
                .setContentIntent(fullScreenPI)
                .setFullScreenIntent(fullScreenPI, true);

        nm.notify("call_" + callId, baseReq, builder.build());
        Log.i(TAG, "Posted WhatsApp CallStyle incoming notification for " + callerName + " (callId=" + callId + ")");
    }

    private void handleCallCancelPush(Map<String, String> data) {
        String callId = data.get("callId") != null ? data.get("callId") : "";
        String callerName = data.get("callerName") != null ? data.get("callerName") : "HostelCare User";
        String callType = data.get("callType") != null ? data.get("callType") : "voice";
        String ticketId = data.get("ticketId") != null ? data.get("ticketId") : "";
        String reason = data.get("reason") != null ? data.get("reason") : "caller_cancelled";

        CallRingtoneController.stopRinging();
        CallRingtoneController.cancelIncomingNotification(this, callId);
        IncomingCallActivity.finishIfMatching(callId);

        // CRITICAL: Never dispatch cancel into the active WebView when reason == "answered",
        // otherwise the device that just picked up the call would cancel its own live session!
        if (!"answered".equals(reason)) {
            JSObject payload = new JSObject();
            payload.put("action", "cancel");
            payload.put("callId", callId);
            payload.put("reason", reason);
            CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);
        }

        // Post Missed Call summary if caller disconnected or timed out without answering
        if ("timeout".equals(reason) || "caller_cancelled".equals(reason)) {
            postMissedCallNotification(callId, callerName, callType, ticketId);
        }
    }

    private void postMissedCallNotification(String callId, String callerName, String callType, String ticketId) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHAT_CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHAT_CHANNEL_ID, "HostelCare Chat Messages", NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(ch);
            }

            boolean isVideo = "video".equalsIgnoreCase(callType);
            String route = (ticketId != null && !ticketId.isEmpty()) ? ("/chat?ticketId=" + ticketId) : "/chat";
            Intent intent = new Intent(this, MainActivity.class);
            intent.setAction(Intent.ACTION_VIEW);
            intent.putExtra("route", route);
            intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(this, 88100 + Math.abs(callId.hashCode() % 10000), intent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHAT_CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_hostelcare)
                    .setColor(0xFFEF4444)
                    .setContentTitle(isVideo ? "Missed Video Call" : "Missed Voice Call")
                    .setContentText("Missed call from " + callerName + " • Tap to view ticket")
                    .setAutoCancel(true)
                    .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(pi);

            nm.notify("missed_" + callId, 88100 + Math.abs(callId.hashCode() % 10000), builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Error posting missed call alert: " + e.getMessage());
        }
    }

    private boolean showWhatsAppStyleChatNotification(Map<String, String> data, RemoteMessage remoteMessage) {
        try {
            String ticketId = data.get("ticketId");
            if (ticketId == null || ticketId.trim().isEmpty()) {
                ticketId = "general";
            }

            String senderName = data.get("senderName");
            if (senderName == null || senderName.trim().isEmpty()) {
                senderName = remoteMessage.getNotification() != null && remoteMessage.getNotification().getTitle() != null
                        ? remoteMessage.getNotification().getTitle()
                        : "HostelCare Support";
            }

            // Remove any trailing count in title if previously appended
            senderName = senderName.replaceAll("\\s*\\(\\d+\\)$", "").trim();

            String latestMessage = data.get("latestMessage");
            if (latestMessage == null || latestMessage.trim().isEmpty()) {
                latestMessage = data.get("previewText");
            }
            if (latestMessage == null || latestMessage.trim().isEmpty()) {
                latestMessage = remoteMessage.getNotification() != null ? remoteMessage.getNotification().getBody() : "New message";
            }

            int unreadCount = 1;
            String countStr = data.get("unreadCount");
            if (countStr == null || countStr.isEmpty()) {
                countStr = data.get("messageCount");
            }
            if (countStr != null && !countStr.trim().isEmpty()) {
                try {
                    unreadCount = Integer.parseInt(countStr.trim());
                } catch (NumberFormatException ignored) {}
            }

            String route = data.get("route");
            if (route == null || route.isEmpty()) {
                route = "/chat?ticketId=" + ticketId;
            }

            NotificationManager notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (notificationManager == null) return false;

            // Ensure High-Importance Conversation Notification Channel exists
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = notificationManager.getNotificationChannel(CHAT_CHANNEL_ID);
                if (channel == null) {
                    channel = new NotificationChannel(
                            CHAT_CHANNEL_ID,
                            "HostelCare Chat Messages",
                            NotificationManager.IMPORTANCE_HIGH
                    );
                    channel.setDescription("Real-time direct chat messages between Students and Support with heads-up alerts");
                    channel.enableVibration(true);
                    channel.enableLights(true);
                    channel.setLightColor(0xFFC07660);
                    channel.setShowBadge(true);
                    channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                    notificationManager.createNotificationChannel(channel);
                }
            }

            // Construct Native MessagingStyle Person objects
            Person me = new Person.Builder()
                    .setName("You")
                    .setKey("current_user")
                    .build();

            Person sender = new Person.Builder()
                    .setName(senderName)
                    .setKey("sender_" + senderName)
                    .build();

            NotificationCompat.MessagingStyle messagingStyle = new NotificationCompat.MessagingStyle(me);
            messagingStyle.setConversationTitle(senderName);
            messagingStyle.setGroupConversation(false);

            // Populate all stacked unread lines chronologically
            String linesJson = data.get("lines");
            long now = System.currentTimeMillis();

            if (linesJson != null && !linesJson.trim().isEmpty()) {
                try {
                    JSONArray arr = new JSONArray(linesJson);
                    int total = arr.length();
                    for (int i = 0; i < total; i++) {
                        String line = arr.getString(i);
                        long msgTime = now - (long) (total - 1 - i) * 1200L;
                        messagingStyle.addMessage(line, msgTime, sender);
                    }
                } catch (Exception parseErr) {
                    messagingStyle.addMessage(latestMessage, now, sender);
                }
            } else {
                messagingStyle.addMessage(latestMessage, now, sender);
            }

            // Intent to launch MainActivity with chat route
            Intent intent = new Intent(this, MainActivity.class);
            intent.setAction(Intent.ACTION_VIEW);
            intent.putExtra("route", route);
            intent.putExtra("ticketId", ticketId);
            intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(
                    this,
                    ticketId.hashCode(),
                    intent,
                    pendingFlags
            );

            // Large Icon / Brand Emblem
            Bitmap largeIcon = null;
            try {
                largeIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
            } catch (Exception ignored) {}

            // Build Notification with WhatsApp MessagingStyle Fidelity
            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHAT_CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_hostelcare)
                    .setColor(0xFFC07660)
                    .setStyle(messagingStyle)
                    .setContentTitle(senderName)
                    .setContentText(latestMessage)
                    .setNumber(unreadCount > 1 ? unreadCount : 1)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setDefaults(NotificationCompat.DEFAULT_ALL)
                    .setContentIntent(pendingIntent);

            if (largeIcon != null) {
                builder.setLargeIcon(largeIcon);
            }

            // Action: Open Chat
            NotificationCompat.Action openAction = new NotificationCompat.Action.Builder(
                    R.drawable.ic_stat_hostelcare,
                    "Open Chat",
                    pendingIntent
            ).build();
            builder.addAction(openAction);

            String tag = "chat_" + ticketId;
            int notifId = Math.abs(ticketId.hashCode()) % 1000000;
            notificationManager.notify(tag, notifId, builder.build());

            Log.i(TAG, "WhatsApp MessagingStyle notification posted for ticket " + ticketId + " (unread: " + unreadCount + ")");
            return true;
        } catch (Exception e) {
            Log.e(TAG, "Error building MessagingStyle notification: " + e.getMessage(), e);
            return false;
        }
    }
}
