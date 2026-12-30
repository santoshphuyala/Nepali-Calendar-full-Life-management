package com.santoshphuyala.nepalicalendar;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Calendar;

/**
 * Schedules the daily AlarmManager job that refreshes the lock-screen
 * "Today's date" card. Uses setExactAndAllowWhileIdle when the exact-alarm
 * permission is available, otherwise falls back to the inexact
 * setAndAllowWhileIdle — the card then simply appears around the target time.
 */
public final class DailyDateScheduler {

    private static final int REQUEST_CODE = 1001;

    private DailyDateScheduler() {}

    static SharedPreferences prefs(Context ctx) {
        return LockScreenNotificationPlugin.sharedPrefs(ctx);
    }

    static boolean canScheduleExact(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        return Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    }

    static PendingIntent pendingIntent(Context ctx) {
        Intent intent = new Intent(ctx, AlarmReceiver.class);
        return PendingIntent.getBroadcast(ctx, REQUEST_CODE, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** (Re)schedule the next alarm from the stored hour/minute. Returns true when set. */
    static boolean scheduleNext(Context ctx) {
        SharedPreferences p = prefs(ctx);
        if (!p.getBoolean("daily_enabled", false)) return false;

        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, p.getInt("daily_hour", 8));
        next.set(Calendar.MINUTE, p.getInt("daily_minute", 0));
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) {
            next.add(Calendar.DAY_OF_YEAR, 1);
        }

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;

        PendingIntent pi = pendingIntent(ctx);
        if (canScheduleExact(ctx)) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pi);
        }
        return true;
    }

    static void cancel(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pendingIntent(ctx));
    }
}
