package com.santoshphuyala.nepalicalendar;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Fired daily by the AlarmManager job scheduled in DailyDateScheduler.
 * Posts the "Today" card (BS + AD date) with full content visible on the
 * lock screen, then schedules the next day's alarm.
 */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        LockScreenNotificationPlugin.ensureChannels(context);

        SharedPreferences prefs = DailyDateScheduler.prefs(context);
        String data = prefs.getString("bs_calendar_data", null);
        int[] bs = BsDateCalculator.todayBs(data);

        StringBuilder text = new StringBuilder();
        if (bs != null) {
            text.append("BS ").append(BsDateCalculator.format(bs));
            String month = BsDateCalculator.monthName(bs[1]);
            if (!month.isEmpty()) text.append(" (").append(month).append(")");
        }
        String ad = new SimpleDateFormat("EEEE, MMMM d, yyyy", Locale.getDefault()).format(new Date());
        if (text.length() > 0) text.append("  •  ");
        text.append("AD ").append(ad);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, LockScreenNotificationPlugin.CHANNEL_TODAY)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setColor(0xFF173D4D)
                .setContentTitle("📅 Today")
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)   // full content on lock screen
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setShowWhen(true)
                .setContentIntent(openApp(context));

        NotificationManagerCompat.from(context).notify(LockScreenNotificationPlugin.NOTIF_ID_TODAY, builder.build());

        // Keep the chain going for the following day.
        DailyDateScheduler.scheduleNext(context);
    }

    private android.app.PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return android.app.PendingIntent.getActivity(context, 0, intent,
                android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
    }
}
