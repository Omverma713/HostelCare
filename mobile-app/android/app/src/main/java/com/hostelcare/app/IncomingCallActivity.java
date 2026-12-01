package com.hostelcare.app;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import java.lang.ref.WeakReference;

/**
 * IncomingCallActivity — WhatsApp-Style Lockscreen Fullscreen Incoming Call Screen
 * Wakes over keyguard when locked so the recipient immediately sees Caller Identity,
 * Call Type (HD Video / Voice), E2EE Shield, and circular Answer / Decline controls.
 */
public class IncomingCallActivity extends AppCompatActivity {

    private static WeakReference<IncomingCallActivity> activeInstance = null;
    private static String activeCallId = null;

    private String callId = "";
    private String callerId = "";
    private String callerName = "HostelCare User";
    private String callerRole = "member";
    private String callType = "voice";
    private String ticketId = "";
    private String roomInfo = "";

    public static void finishIfMatching(String targetCallId) {
        IncomingCallActivity activity = activeInstance != null ? activeInstance.get() : null;
        if (activity != null && !activity.isFinishing()) {
            if (targetCallId == null || targetCallId.isEmpty() || targetCallId.equals(activeCallId)) {
                activity.runOnUiThread(() -> {
                    if (!activity.isFinishing()) {
                        activity.finishAndRemoveTaskSafely();
                    }
                });
            }
        }
    }

    private void finishAndRemoveTaskSafely() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                finishAndRemoveTask();
            } else {
                finish();
            }
        } catch (Exception e) {
            finish();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        configureLockScreenFlags();
        extractExtras(getIntent());

        activeInstance = new WeakReference<>(this);
        activeCallId = callId;

        setContentView(buildWhatsAppCallView());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        extractExtras(intent);
        activeCallId = callId;
        setContentView(buildWhatsAppCallView());
    }

    @SuppressWarnings("deprecation")
    private void configureLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void extractExtras(Intent intent) {
        if (intent == null) return;
        callId = safeExtra(intent, "callId", "");
        callerId = safeExtra(intent, "callerId", "");
        callerName = safeExtra(intent, "callerName", "HostelCare User");
        callerRole = safeExtra(intent, "callerRole", "member");
        callType = safeExtra(intent, "callType", "voice");
        ticketId = safeExtra(intent, "ticketId", "");
        roomInfo = safeExtra(intent, "roomInfo", "");
    }

    private String safeExtra(Intent intent, String key, String fallback) {
        String val = intent.getStringExtra(key);
        return (val != null && !val.trim().isEmpty()) ? val.trim() : fallback;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()
        ));
    }

    private View buildWhatsAppCallView() {
        boolean isVideo = "video".equalsIgnoreCase(callType);

        // Root dark espresso / obsidian gradient background matching HostelCare theme
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(24), dp(54), dp(24), dp(52));
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#1B1412"), Color.parseColor("#110D0C"), Color.parseColor("#0A0807")}
        );
        root.setBackground(bg);

        // 1. E2EE Security Pill
        TextView secPill = new TextView(this);
        secPill.setText("🔒 END-TO-END ENCRYPTED • P2P");
        secPill.setTextColor(Color.parseColor("#D88B74"));
        secPill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        secPill.setTypeface(null, Typeface.BOLD);
        secPill.setLetterSpacing(0.08f);
        secPill.setPadding(dp(14), dp(6), dp(14), dp(6));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#2A1E19"));
        pillBg.setCornerRadius(dp(999));
        pillBg.setStroke(dp(1), Color.parseColor("#4D362B"));
        secPill.setBackground(pillBg);
        root.addView(secPill);

        // 2. Call Type Subtitle
        TextView typeLabel = new TextView(this);
        typeLabel.setText(isVideo ? "📹 Incoming HD Video Call" : "📞 Incoming Voice Call");
        typeLabel.setTextColor(isVideo ? Color.parseColor("#38BDF8") : Color.parseColor("#4ADE80"));
        typeLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        typeLabel.setTypeface(null, Typeface.BOLD);
        LinearLayout.LayoutParams typeLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        typeLp.topMargin = dp(20);
        root.addView(typeLabel, typeLp);

        // Spacer
        View topSpacer = new View(this);
        root.addView(topSpacer, new LinearLayout.LayoutParams(1, 0, 1f));

        // 3. Animated Pulsing Caller Avatar
        FrameLayout avatarWrap = new FrameLayout(this);
        LinearLayout.LayoutParams wrapLp = new LinearLayout.LayoutParams(dp(150), dp(150));
        avatarWrap.setLayoutParams(wrapLp);

        View pulseRing = new View(this);
        GradientDrawable pulseDrawable = new GradientDrawable();
        pulseDrawable.setShape(GradientDrawable.OVAL);
        pulseDrawable.setColor(Color.TRANSPARENT);
        pulseDrawable.setStroke(dp(2), Color.parseColor("#664ADE80"));
        pulseRing.setBackground(pulseDrawable);
        FrameLayout.LayoutParams pulseLp = new FrameLayout.LayoutParams(dp(144), dp(144), Gravity.CENTER);
        avatarWrap.addView(pulseRing, pulseLp);

        ObjectAnimator pulseAnim = ObjectAnimator.ofPropertyValuesHolder(
                pulseRing,
                PropertyValuesHolder.ofFloat(View.SCALE_X, 0.85f, 1.15f),
                PropertyValuesHolder.ofFloat(View.SCALE_Y, 0.85f, 1.15f),
                PropertyValuesHolder.ofFloat(View.ALPHA, 0.9f, 0.0f)
        );
        pulseAnim.setDuration(1500);
        pulseAnim.setRepeatCount(ValueAnimator.INFINITE);
        pulseAnim.setInterpolator(new AccelerateDecelerateInterpolator());
        pulseAnim.start();

        TextView avatarCircle = new TextView(this);
        String initial = callerName.isEmpty() ? "H" : callerName.substring(0, 1).toUpperCase();
        avatarCircle.setText(initial);
        avatarCircle.setTextColor(Color.parseColor("#FFF4EB"));
        avatarCircle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 44);
        avatarCircle.setTypeface(null, Typeface.BOLD);
        avatarCircle.setGravity(Gravity.CENTER);
        GradientDrawable avatarBg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[]{Color.parseColor("#9C5B49"), Color.parseColor("#54241B")}
        );
        avatarBg.setShape(GradientDrawable.OVAL);
        avatarBg.setStroke(dp(2), Color.parseColor("#88E6C8AF"));
        avatarCircle.setBackground(avatarBg);
        FrameLayout.LayoutParams circleLp = new FrameLayout.LayoutParams(dp(112), dp(112), Gravity.CENTER);
        avatarWrap.addView(avatarCircle, circleLp);
        root.addView(avatarWrap);

        // 4. Caller Name & Role Meta
        TextView nameView = new TextView(this);
        nameView.setText(callerName);
        nameView.setTextColor(Color.parseColor("#FAF7F2"));
        nameView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        nameView.setTypeface(null, Typeface.BOLD);
        nameView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        nameLp.topMargin = dp(20);
        root.addView(nameView, nameLp);

        StringBuilder meta = new StringBuilder(callerRole.toUpperCase());
        if (!roomInfo.isEmpty()) {
            meta.append(" • ").append(roomInfo);
        }
        if (!ticketId.isEmpty()) {
            String shortId = ticketId.length() > 6 ? ticketId.substring(ticketId.length() - 6) : ticketId;
            meta.append(" • #").append(shortId);
        }
        TextView metaView = new TextView(this);
        metaView.setText(meta.toString());
        metaView.setTextColor(Color.parseColor("#B8ADA2"));
        metaView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        metaView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams metaLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        metaLp.topMargin = dp(6);
        root.addView(metaView, metaLp);

        // Bottom Spacer
        View bottomSpacer = new View(this);
        root.addView(bottomSpacer, new LinearLayout.LayoutParams(1, 0, 1.3f));

        // 5. Bottom Circular Action Buttons (Decline & Answer)
        LinearLayout actionsRow = new LinearLayout(this);
        actionsRow.setOrientation(LinearLayout.HORIZONTAL);
        actionsRow.setGravity(Gravity.CENTER);

        LinearLayout declineCol = buildCircleAction(
                "✕",
                "Decline",
                Color.parseColor("#EF4444"),
                Color.parseColor("#B91C1C"),
                v -> onDeclineClicked()
        );

        View betweenSpacer = new View(this);
        betweenSpacer.setLayoutParams(new LinearLayout.LayoutParams(dp(72), 1));

        LinearLayout answerCol = buildCircleAction(
                isVideo ? "📹" : "📞",
                "Answer",
                Color.parseColor("#22C55E"),
                Color.parseColor("#15803D"),
                v -> onAnswerClicked()
        );

        actionsRow.addView(declineCol);
        actionsRow.addView(betweenSpacer);
        actionsRow.addView(answerCol);

        root.addView(actionsRow);
        return root;
    }

    private LinearLayout buildCircleAction(
            String iconText,
            String labelText,
            int startColor,
            int endColor,
            View.OnClickListener onClick
    ) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);

        TextView btn = new TextView(this);
        btn.setText(iconText);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        btn.setTypeface(null, Typeface.BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setElevation(dp(8));

        GradientDrawable btnBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{startColor, endColor}
        );
        btnBg.setShape(GradientDrawable.OVAL);
        btn.setBackground(btnBg);
        btn.setOnClickListener(onClick);

        TextView lbl = new TextView(this);
        lbl.setText(labelText);
        lbl.setTextColor(Color.parseColor("#E5DED5"));
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        lbl.setTypeface(null, Typeface.BOLD);
        lbl.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lblLp.topMargin = dp(10);

        col.addView(btn, new LinearLayout.LayoutParams(dp(72), dp(72)));
        col.addView(lbl, lblLp);
        return col;
    }

    private void onDeclineClicked() {
        Intent declineIntent = new Intent(this, CallActionReceiver.class);
        declineIntent.setAction(CallActionReceiver.ACTION_DECLINE_CALL);
        declineIntent.putExtra("callId", callId);
        sendBroadcast(declineIntent);
        finishAndRemoveTaskSafely();
    }

    private void onAnswerClicked() {
        CallRingtoneController.stopRinging();
        CallRingtoneController.cancelIncomingNotification(this, callId);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                km.requestDismissKeyguard(this, null);
            }
        }

        Intent launchMain = new Intent(this, MainActivity.class);
        launchMain.setAction("com.hostelcare.app.ACTION_ANSWER_CALL");
        launchMain.putExtra("callAction", "accept");
        launchMain.putExtra("callId", callId);
        launchMain.putExtra("callerId", callerId);
        launchMain.putExtra("callerName", callerName);
        launchMain.putExtra("callerRole", callerRole);
        launchMain.putExtra("callType", callType);
        launchMain.putExtra("ticketId", ticketId);
        launchMain.putExtra("roomInfo", roomInfo);
        launchMain.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        startActivity(launchMain);

        finishAndRemoveTaskSafely();
    }

    @Override
    protected void onDestroy() {
        if (activeInstance != null && activeInstance.get() == this) {
            activeInstance = null;
            activeCallId = null;
        }
        super.onDestroy();
    }
}
