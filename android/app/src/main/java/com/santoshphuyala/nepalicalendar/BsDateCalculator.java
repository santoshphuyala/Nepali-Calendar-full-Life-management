package com.santoshphuyala.nepalicalendar;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * Minimal BS (Bikram Sambat) date calculator used by AlarmReceiver to stamp
 * the lock-screen card with today's Nepali date when the app is not running.
 *
 * Mirrors conversion.js exactly:
 *   - BS 2000/1/1 == AD 1943-04-14
 *   - month lengths from the 2000-2199 table (JSON handed over by the JS side
 *     and stored in SharedPreferences).
 */
public final class BsDateCalculator {

    private static final int BS_MIN_YEAR = 2000;
    private static final int BS_MAX_YEAR = 2199;
    private static final long EPOCH_UTC_MS;   // AD 1943-04-14 00:00 UTC

    public static final String[] BS_MONTH_NAMES = {
            "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
            "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"
    };

    static {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        c.clear();
        c.set(1943, Calendar.APRIL, 14, 0, 0, 0);
        EPOCH_UTC_MS = c.getTimeInMillis();
    }

    private BsDateCalculator() {}

    /** Extract one year's 12 month lengths from {"2000":[31,31,...], ...}. */
    static int[] monthLengths(String data, int bsYear) {
        if (data == null || data.isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(data);
            String key = String.valueOf(bsYear);
            if (!obj.has(key)) return null;
            JSONArray arr = obj.getJSONArray(key);
            if (arr.length() < 12) return null;
            int[] lengths = new int[12];
            for (int i = 0; i < 12; i++) lengths[i] = arr.getInt(i);
            return lengths;
        } catch (Exception e) {
            return null;
        }
    }

    private static int totalDays(int[] lengths) {
        int sum = 0;
        for (int n : lengths) sum += n;
        return sum;
    }

    private static long utcMidnightMillis(int year, int month, int day) {
        Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        c.clear();
        c.set(year, month - 1, day, 0, 0, 0);
        return c.getTimeInMillis();
    }

    /**
     * Today's BS date from the stored table.
     * @return int[]{year, month, day} or null when data is missing/invalid.
     */
    static int[] todayBs(String data) {
        if (data == null || data.isEmpty()) return null;

        Calendar nowUtc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        nowUtc.setTimeInMillis(System.currentTimeMillis());
        int adYear  = nowUtc.get(Calendar.YEAR);
        int adMonth = nowUtc.get(Calendar.MONTH) + 1;
        int adDay   = nowUtc.get(Calendar.DAY_OF_MONTH);

        long days = (utcMidnightMillis(adYear, adMonth, adDay) - EPOCH_UTC_MS) / 86400000L;
        if (days < 0) return null;

        int year = BS_MIN_YEAR;
        while (year <= BS_MAX_YEAR) {
            int[] lengths = monthLengths(data, year);
            if (lengths == null) return null;
            if (days < totalDays(lengths)) break;
            days -= totalDays(lengths);
            year++;
        }
        if (year > BS_MAX_YEAR) return null;

        int[] lengths = monthLengths(data, year);
        int month = 1;
        while (month <= 12 && days >= lengths[month - 1]) {
            days -= lengths[month - 1];
            month++;
        }
        if (month > 12) return null;
        return new int[]{ year, month, (int) days + 1 };
    }

    /** Format int[]{year, month, day} as yyyy/mm/dd, e.g. 2082/09/15. */
    static String format(int[] bs) {
        if (bs == null || bs.length < 3) return "";
        return String.format("%1$04d/%2$02d/%3$02d", bs[0], bs[1], bs[2]);
    }

    /** Nepali month name (English transliteration), e.g. "Magh". */
    static String monthName(int month) {
        if (month < 1 || month > 12) return "";
        return BS_MONTH_NAMES[month - 1];
    }
}
