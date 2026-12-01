package com.hostelcare.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

/**
 * CallRingtoneController — Native Android Phone Ringtone, Vibration & Shared Call State
 * Plays authentic looping phone ringtone + rhythmic vibration on incoming call and cleans up
 * notification IDs consistently across messaging service, lockscreen activity, and receivers.
 */
public class CallRingtoneController {

    private static final String TAG = "CallRingtoneCtrl";
    private static final String PREFS_NAME = "HostelCareCallPrefs";
    private static final String KEY_AUTH_TOKEN = "jwt_token";
    public static final String INCOMING_CHANNEL_ID = "hostelcare_incoming_calls";
    public static final String ONGOING_CHANNEL_ID = "hostelcare_ongoing_calls";
    public static final int ONGOING_NOTIF_ID = 980100;

    private static MediaPlayer mediaPlayer = null;
    private static Ringtone fallbackRingtone = null;
    private static Vibrator vibrator = null;
    private static String activeRingingCallId = null;
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static Runnable safetyTimeoutRunnable = null;

    public static int getIncomingNotifId(String callId) {
        if (callId == null || callId.trim().isEmpty()) {
            return 980200;
        }
        return 980200 + (Math.abs(callId.hashCode()) % 50000);
    }

    public static void saveAuthToken(Context context, String token) {
        if (context == null) return;
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (token == null || token.trim().isEmpty()) {
            prefs.edit().remove(KEY_AUTH_TOKEN).apply();
        } else {
            prefs.edit().putString(KEY_AUTH_TOKEN, token.trim()).apply();
        }
    }

    public static String getAuthToken(Context context) {
        if (context == null) return null;
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getString(KEY_AUTH_TOKEN, null);
    }

    public static synchronized void startRinging(Context context, String callId) {
        if (context == null) return;
        Context appCtx = context.getApplicationContext();

        if (callId != null && callId.equals(activeRingingCallId)) {
            return; // Already ringing for this call
        }

        stopRinging();
        activeRingingCallId = callId;

        try {
            AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
            int ringerMode = am != null ? am.getRingerMode() : AudioManager.RINGER_MODE_NORMAL;

            if (ringerMode == AudioManager.RINGER_MODE_NORMAL) {
                Uri ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (ringUri == null) {
                    ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }

                if (ringUri != null) {
                    try {
                        mediaPlayer = new MediaPlayer();
                        mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build());
                        mediaPlayer.setDataSource(appCtx, ringUri);
                        mediaPlayer.setLooping(true);
                        mediaPlayer.setOnPreparedListener(mp -> {
                            try {
                                mp.start();
                            } catch (Exception ignored) {}
                        });
                        mediaPlayer.prepareAsync();
                    } catch (Exception mpErr) {
                        Log.w(TAG, "MediaPlayer ring fallback:", mpErr);
                        try {
                            if (mediaPlayer != null) {
                                mediaPlayer.release();
                                mediaPlayer = null;
                            }
                            fallbackRingtone = RingtoneManager.getRingtone(appCtx, ringUri);
                            if (fallbackRingtone != null) {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                                    fallbackRingtone.setLooping(true);
                                }
                                fallbackRingtone.play();
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }

            if (ringerMode != AudioManager.RINGER_MODE_SILENT) {
                startVibration(appCtx);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error starting ringtone: " + e.getMessage());
        }

        // Auto-stop ring after 42 seconds if network cancel was lost
        safetyTimeoutRunnable = () -> {
            Log.i(TAG, "Ringtone safety timeout reached, silencing call: " + activeRingingCallId);
            String expiredId = activeRingingCallId;
            stopRinging();
            cancelIncomingNotification(appCtx, expiredId);
            IncomingCallActivity.finishIfMatching(expiredId);
        };
        mainHandler.postDelayed(safetyTimeoutRunnable, 42000L);
    }

    @SuppressWarnings("deprecation")
    private static void startVibration(Context appCtx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vibrator = vm.getDefaultVibrator();
                }
            } else {
                vibrator = (Vibrator) appCtx.getSystemService(Context.VIBRATOR_SERVICE);
            }

            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 650, 500, 650, 1100};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .build();
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs);
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Vibration notice: " + e.getMessage());
        }
    }

    public static synchronized void stopRinging() {
        activeRingingCallId = null;

        if (safetyTimeoutRunnable != null) {
            mainHandler.removeCallbacks(safetyTimeoutRunnable);
            safetyTimeoutRunnable = null;
        }

        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }

        if (fallbackRingtone != null) {
            try {
                if (fallbackRingtone.isPlaying()) {
                    fallbackRingtone.stop();
                }
            } catch (Exception ignored) {}
            fallbackRingtone = null;
        }

        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }

    public static void cancelIncomingNotification(Context context, String callId) {
        if (context == null) return;
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                if (callId != null && !callId.trim().isEmpty()) {
                    nm.cancel("call_" + callId, getIncomingNotifId(callId));
                    nm.cancel(getIncomingNotifId(callId));
                }
                nm.cancel(getIncomingNotifId(null));
            }
        } catch (Exception ignored) {}
    }
}
