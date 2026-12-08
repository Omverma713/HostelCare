package com.hostelcare.app;

import android.app.KeyguardManager;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.util.Rational;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "HostelCareMain";
    private static WeakReference<MainActivity> activeInstance = null;

    public static volatile boolean isInActiveCall = false;
    public static volatile boolean isActiveVideoCall = false;

    public static void setCallFlags(boolean inCall, boolean videoCall) {
        isInActiveCall = inCall;
        isActiveVideoCall = inCall && videoCall;
        MainActivity inst = activeInstance != null ? activeInstance.get() : null;
        if (inst != null) {
            inst.runOnUiThread(() -> {
                try {
                    if (inCall) {
                        inst.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        inst.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                            && inst.getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
                        PictureInPictureParams params = new PictureInPictureParams.Builder()
                                .setAspectRatio(new Rational(9, 16))
                                .setAutoEnterEnabled(inCall && videoCall)
                                .build();
                        inst.setPictureInPictureParams(params);
                    }
                } catch (Exception ignored) {}
            });
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class);
        registerPlugin(CallBridgePlugin.class);
        registerPlugin(FileBridgePlugin.class);
        super.onCreate(savedInstanceState);

        activeInstance = new WeakReference<>(this);

        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                // Completely hide visual OS scrollbar bars while preserving 100% smooth touch scrolling
                webView.setVerticalScrollBarEnabled(false);
                webView.setHorizontalScrollBarEnabled(false);
                webView.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
            }
        } catch (Exception ignored) {}

        handleCallIntent(getIntent(), true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallIntent(intent, false);
    }

    @SuppressWarnings("deprecation")
    private void handleCallIntent(Intent intent, boolean isColdStart) {
        if (intent == null) return;
        String callAction = intent.getStringExtra("callAction");
        if (callAction == null || callAction.trim().isEmpty()) {
            return;
        }

        String callId = intent.getStringExtra("callId");
        CallRingtoneController.stopRinging();
        CallRingtoneController.cancelIncomingNotification(this, callId);
        IncomingCallActivity.finishIfMatching(callId);

        if ("accept".equals(callAction)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            } else {
                getWindow().addFlags(
                        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                );
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                if (km != null && km.isKeyguardLocked()) {
                    km.requestDismissKeyguard(this, null);
                }
            }
        }

        JSObject payload = new JSObject();
        payload.put("action", callAction);
        payload.put("callId", callId != null ? callId : "");
        payload.put("callerId", intent.getStringExtra("callerId") != null ? intent.getStringExtra("callerId") : "");
        payload.put("callerName", intent.getStringExtra("callerName") != null ? intent.getStringExtra("callerName") : "");
        payload.put("callerRole", intent.getStringExtra("callerRole") != null ? intent.getStringExtra("callerRole") : "");
        payload.put("callType", intent.getStringExtra("callType") != null ? intent.getStringExtra("callType") : "voice");
        payload.put("ticketId", intent.getStringExtra("ticketId") != null ? intent.getStringExtra("ticketId") : "");
        payload.put("roomInfo", intent.getStringExtra("roomInfo") != null ? intent.getStringExtra("roomInfo") : "");

        CallBridgePlugin.setPendingCallAction(payload);
        if (!isColdStart && CallBridgePlugin.isPluginActive()) {
            CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (isActiveVideoCall) {
            tryEnterVideoPip();
        }
    }

    public boolean tryEnterVideoPip() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
                    && !isInPictureInPictureMode()) {
                PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
                        .setAspectRatio(new Rational(9, 16));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    builder.setAutoEnterEnabled(true);
                }
                boolean entered = enterPictureInPictureMode(builder.build());
                Log.i(TAG, "Picture-in-Picture mode requested -> " + entered);
                return entered;
            }
        } catch (Exception e) {
            Log.w(TAG, "Unable to enter Picture-in-Picture: " + e.getMessage());
        }
        return false;
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        keepWebViewActiveForCall();
        JSObject payload = new JSObject();
        payload.put("action", "pipChanged");
        payload.put("active", isInPictureInPictureMode);
        CallBridgePlugin.dispatchNativeEvent("nativeCallAction", payload);
    }

    @Override
    public void onPause() {
        super.onPause();
        if (isInActiveCall || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInPictureInPictureMode())) {
            keepWebViewActiveForCall();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        keepWebViewActiveForCall();
    }

    private void keepWebViewActiveForCall() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                webView.onResume();
                webView.resumeTimers();
            }
        } catch (Exception ignored) {}
    }
}
