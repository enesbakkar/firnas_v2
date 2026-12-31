package com.horizon.rutin;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Exact alarms for the dhikr moments, kept in preferences so they survive a reboot. */
final class DhikrScheduler {
    static final String ACTION = "com.horizon.rutin.DHIKR";

    private static final long RETRY_EVERY_MS = 60 * 1000;
    private static final long RETRY_FOR_MS = 90 * 60 * 1000;

    private DhikrScheduler() {}

    static boolean canExact(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    static int count(Context ctx) {
        try {
            return new JSONArray(DhikrOverlayPlugin.prefs(ctx).getString("items", "[]")).length();
        } catch (Exception e) {
            return 0;
        }
    }

    private static PendingIntent intent(Context ctx, int id, String item, String labels) {
        Intent i = new Intent(ctx, DhikrReceiver.class).setAction(ACTION);
        if (item != null) i.putExtra("item", item);
        if (labels != null) i.putExtra("labels", labels);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, id, i, flags);
    }

    /** Replaces every stored moment with a new list; returns how many are set. */
    static int replaceAll(Context ctx, String itemsJson, String labelsJson) {
        SharedPreferences p = DhikrOverlayPlugin.prefs(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONArray old = new JSONArray(p.getString("items", "[]"));
            for (int k = 0; k < old.length(); k++) {
                int id = old.getJSONObject(k).optInt("id");
                am.cancel(intent(ctx, id, null, null));
            }
        } catch (Exception ignored) { /* nothing to cancel */ }
        p.edit().putString("items", itemsJson).putString("labels", labelsJson).apply();
        return setAll(ctx);
    }

    static int setAll(Context ctx) {
        SharedPreferences p = DhikrOverlayPlugin.prefs(ctx);
        String labels = p.getString("labels", "{}");
        int n = 0;
        try {
            JSONArray items = new JSONArray(p.getString("items", "[]"));
            long now = System.currentTimeMillis();
            for (int k = 0; k < items.length(); k++) {
                JSONObject item = items.getJSONObject(k);
                if (item.optLong("at") <= now) continue;
                set(ctx, item, labels);
                n++;
            }
        } catch (Exception ignored) { /* bad data: nothing set */ }
        return n;
    }

    static void cancel(Context ctx, int id) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        am.cancel(intent(ctx, id, null, null));
    }

    /** Asks again in a minute. RTC, not RTC_WAKEUP: a sleeping phone is left alone and it fires when the screen comes on. */
    static void retry(Context ctx, JSONObject item, String labels) {
        long now = System.currentTimeMillis();
        if (now - item.optLong("at") > RETRY_FOR_MS) return;
        try {
            item.put("retry", true);
        } catch (Exception e) {
            return;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = intent(ctx, item.optInt("id"), item.toString(), labels);
        if (canExact(ctx)) am.setExact(AlarmManager.RTC, now + RETRY_EVERY_MS, pi);
        else am.set(AlarmManager.RTC, now + RETRY_EVERY_MS, pi);
    }

    static void set(Context ctx, JSONObject item, String labels) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        long at = item.optLong("at");
        PendingIntent pi = intent(ctx, item.optInt("id"), item.toString(), labels);
        if (canExact(ctx)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }
}
