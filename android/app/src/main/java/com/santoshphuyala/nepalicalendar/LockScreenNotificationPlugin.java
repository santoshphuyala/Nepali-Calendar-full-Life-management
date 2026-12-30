package com.santoshphuyala.nepalicalendar;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * LockScreenNotificationPlugin
 *
 * Posts app reminders as Android notifications whose FULL content is visible
 * on the lock screen (NotificationCompat.VISIBILITY_PUBLIC), and shows a
 * persistent "Today" card with the Nepali (BS) and Gregorian (AD) date.
 *
 * A daily AlarmManager job (see DailyDateScheduler / AlarmReceiver) refreshes
 * the date card every morning and re-schedules itself, so it also survives
 * reboots via BootReceiver.
 *
 * Called from notification.js through the standard Capacitor bridge:
 *   Capacitor.nativePromise('LockScreenNotification', 'showToday', {...})
 */
@CapacitorPlugin(name = "LockScreenNotification", permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class LockScreenNotificationPlugin extends Plugin {

    public static final String CHANNEL_REMINDERS = "reminders";
    public static final String CHANNEL_TODAY     = "lockscreen_date";
    public static final int    NOTIF_ID_TODAY    = 20000101;

    private static final String PREFS       = "lockscreen_notifications";
    private static final String KEY_ENABLED = "daily_enabled";
    private static final String KEY_HOUR    = "daily_hour";
    private static final String KEY_MINUTE  = "daily_minute";
    private static final String KEY_BSDATA  = "bs_calendar_data";

    private static final int APP_ACCENT = 0xFF173D4D; // matches index.html theme-color

    private SharedPreferences prefs() {
        return sharedPrefs(getContext());
    }

    /** SharedPreferences shared with DailyDateScheduler / AlarmReceiver. */
    static SharedPreferences sharedPrefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Create the two notification channels once. Safe to call repeatedly. */
    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel reminders = new NotificationChannel(
                CHANNEL_REMINDERS, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        reminders.setDescription("Due-date reminders for insurance, bills, subscriptions, notes, vehicles and medicines");
        reminders.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        NotificationChannel today = new NotificationChannel(
                CHANNEL_TODAY, "Today's date (lock screen)", NotificationManager.IMPORTANCE_LOW);
        today.setDescription("Shows today's Nepali (BS) and Gregorian (AD) date on the lock screen");
        today.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        nm.createNotificationChannel(reminders);
        nm.createNotificationChannel(today);
    }

    private boolean canPost() {
        if (Build.VERSION.SDK_INT >= 33) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    // ── Permission ───────────────────────────────────────────────────────────

    /** Runtime prompt for POST_NOTIFICATIONS (Android 13+). Resolves {granted}. */
    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33) {
            JSObject res = new JSObject(); res.put("granted", true); call.resolve(res); return;
        }
        PermissionState state = getPermissionStates().get("notifications");
        if (state == PermissionState.GRANTED) {
            JSObject res = new JSObject(); res.put("granted", true); call.resolve(res); return;
        }
        if (state == PermissionState.DENIED) {
            JSObject res = new JSObject();
            res.put("granted", false);
            res.put("permanentlyDenied", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "onPermissionResult");
    }

    @PermissionCallback
    private void onPermissionResult(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionStates().get("notifications") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject res = new JSObject();
        PermissionState state = getPermissionStates().get("notifications");
        if (Build.VERSION.SDK_INT < 33) {
            res.put("granted", true);
        } else {
            res.put("granted", state == PermissionState.GRANTED);
            res.put("state", state == null ? "unknown" : state.toString());
        }
        call.resolve(res);
    }

    // ── Notifications ────────────────────────────────────────────────────────

    /**
     * Today's date card: BS (Nepali) + AD (Gregorian) shown on the lock screen.
     * Ongoing, silent and public so the date is readable without unlocking.
     */
    @PluginMethod
    public void showToday(PluginCall call) {
        if (!canPost()) {
            JSObject res = new JSObject(); res.put("skipped", true); res.put("reason", "no_permission");
            call.resolve(res); return;
        }
        ensureChannels(getContext());

        String bs        = orEmpty(call.getString("bsDate"));
        String ad        = orEmpty(call.getString("adDate"));
        String monthName = orEmpty(call.getString("monthName"));

        StringBuilder text = new StringBuilder();
        if (!bs.isEmpty()) {
            text.append("BS ").append(bs);
            if (!monthName.isEmpty()) text.append(" (").append(monthName).append(")");
        }
        if (!bs.isEmpty() && !ad.isEmpty()) text.append("  •  ");
        if (!ad.isEmpty()) text.append("AD ").append(ad);
        if (text.length() == 0) text.append("Nepali Calendar");

        Notification notification = new NotificationCompat.Builder(getContext(), CHANNEL_TODAY)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setColor(APP_ACCENT)
                .setContentTitle("📅 Today")
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)   // full content on lock screen
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setShowWhen(true)
                .setContentIntent(openApp())
                .build();

        NotificationManagerCompat.from(getContext()).notify(NOTIF_ID_TODAY, notification);
        JSObject res = new JSObject(); res.put("shown", true); call.resolve(res);
    }

    /**
     * Reminder notification (insurance / bill / subscription / note / vehicle /
     * medicine). Full body is visible on the lock screen, taps open the app.
     */
    @PluginMethod
    public void showReminder(PluginCall call) {
        if (!canPost()) {
            JSObject res = new JSObject(); res.put("skipped", true); res.put("reason", "no_permission");
            call.resolve(res); return;
        }
        ensureChannels(getContext());

        String  title  = orEmpty(call.getString("title", "Reminder"));
        String  body   = orEmpty(call.getString("body"));
        String  id     = orEmpty(call.getString("id"));
        boolean urgent = Boolean.TRUE.equals(call.getBoolean("urgent", false));

        NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_REMINDERS)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setColor(APP_ACCENT)
                .setContentTitle(title)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentText(body)
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)   // full content on lock screen
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setPriority(urgent ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(openApp());

        NotificationManagerCompat.from(getContext()).notify(id.hashCode(), builder.build());
        JSObject res = new JSObject(); res.put("shown", true); call.resolve(res);
    }

    // ── Daily lock-screen date alarm ─────────────────────────────────────────

    /**
     * Schedule the daily alarm (default 08:00) that posts the BS + AD date.
     * `bsCalendarData` is JSON.stringify(BS_CALENDAR_DATA) from conversion.js,
     * stored on the native side so AlarmReceiver can compute the BS date even
     * when the app process is dead.
     */
    @PluginMethod
    public void scheduleDaily(PluginCall call) {
        Integer hourIn   = call.getInt("hour");
        Integer minuteIn = call.getInt("minute");
        int hour   = hourIn   == null ? 8 : Math.max(0, Math.min(23, hourIn));
        int minute = minuteIn == null ? 0 : Math.max(0, Math.min(59, minuteIn));

        SharedPreferences.Editor editor = prefs().edit();
        editor.putBoolean(KEY_ENABLED, true);
        editor.putInt(KEY_HOUR, hour);
        editor.putInt(KEY_MINUTE, minute);
        String data = call.getString("bsCalendarData");
        if (data != null && !data.isEmpty()) editor.putString(KEY_BSDATA, data);
        editor.apply();

        ensureChannels(getContext());
        boolean scheduled = DailyDateScheduler.scheduleNext(getContext());
        JSObject res = new JSObject();
        res.put("scheduled", scheduled);
        res.put("exact", DailyDateScheduler.canScheduleExact(getContext()));
        res.put("hour", hour);
        res.put("minute", minute);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelDaily(PluginCall call) {
        prefs().edit().putBoolean(KEY_ENABLED, false).apply();
        DailyDateScheduler.cancel(getContext());
        JSObject res = new JSObject(); res.put("cancelled", true); call.resolve(res);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private PendingIntent openApp() {
        Intent intent = new Intent(getContext(), MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(getContext(), 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String orEmpty(String value) {
        return value == null ? "" : value;
    }
}
