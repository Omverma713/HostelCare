package com.hostelcare.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONArray;
import org.json.JSONObject;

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

            // Handle Chat Messages using native WhatsApp MessagingStyle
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
