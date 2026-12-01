package com.hostelcare.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;

/**
 * CallForegroundService — Keeps WebRTC P2P Voice/Video Alive When User Switches Apps
 * - Displays persistent WhatsApp-style Ongoing Call bar with Live Chronometer Timer & Hang Up pill button
 * - Acquires CPU Partial WakeLock & Low-Latency Wi-Fi Lock so P2P audio never suspends in background
 * - Enforces Android 14 runtime permission guards for foregroundServiceType="microphone|camera"
 */
public class CallForegroundService extends Service {

    private static final String TAG = "CallForegroundSvc";
    public static final String ACTION_START_ONGOING = "com.hostelcare.app.ACTION_START_ONGOING";
    public static final String ACTION_STOP_ONGOING = "com.hostelcare.app.ACTION_STOP_ONGOING";

    private PowerManager.WakeLock wakeLock = null;
    private WifiManager.WifiLock wifiLock = null;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP_ONGOING.equals(action)) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        String callId = intent.getStringExtra("callId");
        String partnerName = intent.getStringExtra("partnerName");
        String callType = intent.getStringExtra("callType");
        if (partnerName == null || partnerName.trim().isEmpty()) {
            partnerName = "HostelCare Call";
        }
        boolean isVideo = "video".equalsIgnoreCase(callType);

        ensureOngoingChannel();
        acquireLocks();

        // Tap bar to return immediately to active call inside HostelCare
        Intent returnIntent = new Intent(this, MainActivity.class);
        returnIntent.setAction("com.hostelcare.app.ACTION_OPEN_CALL");
        returnIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentPI = PendingIntent.getActivity(this, 701, returnIntent, piFlags);

        // Notification Shade "Hang Up" action button
        Intent hangupIntent = new Intent(this, CallActionReceiver.class);
        hangupIntent.setAction(CallActionReceiver.ACTION_HANGUP_CALL);
        hangupIntent.putExtra("callId", callId != null ? callId : "");
        PendingIntent hangupPI = PendingIntent.getBroadcast(this, 702, hangupIntent, piFlags);

        Person partnerPerson = new Person.Builder()
                .setName(partnerName)
                .setKey("partner_" + partnerName)
                .setImportant(true)
                .build();

        NotificationCompat.CallStyle callStyle = NotificationCompat.CallStyle
                .forOngoingCall(partnerPerson, hangupPI)
                .setIsVideo(isVideo);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CallRingtoneController.ONGOING_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_hostelcare)
                .setColor(0xFF16A34A)
                .setContentTitle(partnerName)
                .setContentText(isVideo ? "HostelCare HD Video • P2P Active" : "HostelCare Voice • P2P Active")
                .setUsesChronometer(true)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setStyle(callStyle)
                .setContentIntent(contentPI);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                int fgsTypes = 0;
                boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                boolean hasCam = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;

                if (hasMic) {
                    fgsTypes |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                }
                if (isVideo && hasCam) {
                    fgsTypes |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
                }

                if (fgsTypes != 0) {
                    startForeground(CallRingtoneController.ONGOING_NOTIF_ID, builder.build(), fgsTypes);
                } else {
                    startForeground(CallRingtoneController.ONGOING_NOTIF_ID, builder.build());
                }
            } else {
                startForeground(CallRingtoneController.ONGOING_NOTIF_ID, builder.build());
            }
            Log.i(TAG, "Ongoing call foreground service active (video=" + isVideo + ")");
        } catch (Exception e) {
            Log.e(TAG, "Failed to startForeground safely, falling back to non-FGS notification: " + e.getMessage());
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(CallRingtoneController.ONGOING_NOTIF_ID, builder.build());
                }
            } catch (Exception ignored) {}
            stopSelf();
        }

        return START_STICKY;
    }

    private void ensureOngoingChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CallRingtoneController.ONGOING_CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                        CallRingtoneController.ONGOING_CHANNEL_ID,
                        "Active Voice & Video Calls",
                        NotificationManager.IMPORTANCE_DEFAULT
                );
                channel.setDescription("Persistent active call controls and P2P background audio keep-alive");
                channel.setSound(null, null);
                channel.enableVibration(false);
                channel.setShowBadge(false);
                channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(channel);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void acquireLocks() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HostelCare::OngoingCallWakeLock");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(2 * 60 * 60 * 1000L); // 2-hour max safety cap
            }

            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                            : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "HostelCare::OngoingCallWifiLock");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception e) {
            Log.w(TAG, "Lock acquisition notice: " + e.getMessage());
        }
    }

    private void releaseLocks() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (Exception ignored) {}
        }
        if (wifiLock != null && wifiLock.isHeld()) {
            try { wifiLock.release(); } catch (Exception ignored) {}
        }
    }

    private void stopSelfCleanly() {
        releaseLocks();
        try {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releaseLocks();
        super.onDestroy();
    }
}
