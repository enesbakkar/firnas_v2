package com.horizon.rutin;

import android.app.KeyguardManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

/**
 * Fires at a dhikr moment. Phone in use: the dhikr pops up over the open app.
 * Screen off, locked or in a call: a heads-up notification instead; a prayer then also pops up
 * as soon as the phone is in use again.
 */
public class DhikrReceiver extends BroadcastReceiver {
    static final String CHANNEL = "istikamet-dhikr-pop";
    static final String PRAYER_CHANNEL = "istikamet-prayer-pop";
    static final String ACTION_MARK = "com.horizon.rutin.PRAYER_MARK";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            DhikrScheduler.setAll(ctx);
            return;
        }
        if (ACTION_MARK.equals(action)) {
            String key = intent.getStringExtra("key");
            if (key != null) DhikrOverlayPlugin.addMark(ctx.getApplicationContext(), intent.getStringExtra("date"), new org.json.JSONArray().put(key));
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(intent.getIntExtra("id", 0));
            DhikrScheduler.cancel(ctx, intent.getIntExtra("id", 0));
            return;
        }
        JSONObject item;
        JSONObject labels;
        try {
            item = new JSONObject(intent.getStringExtra("item"));
            String l = intent.getStringExtra("labels");
            labels = new JSONObject(l == null ? "{}" : l);
        } catch (Exception e) {
            return;
        }
        Context app = ctx.getApplicationContext();
        if (canPopUp(app)) {
            try {
                DhikrOverlay.show(app, item, labels);
                NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(item.optInt("id"));
                return;
            } catch (Exception e) { /* window refused: fall back to a notification */ }
        }
        if (!item.optBoolean("retry")) notify(app, item, labels);
        // A prayer still pops up once the phone is unlocked
        if ("prayer".equals(item.optString("kind")) && Settings.canDrawOverlays(app)) DhikrScheduler.retry(app, item, labels.toString());
    }

    private static boolean canPopUp(Context ctx) {
        if (!Settings.canDrawOverlays(ctx)) return false;
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        AudioManager audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        if (pm != null && !pm.isInteractive()) return false;
        if (km != null && km.isKeyguardLocked()) return false;
        if (audio != null) {
            int mode = audio.getMode();
            if (mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION) return false;
        }
        return true;
    }

    static void notify(Context ctx, JSONObject item, JSONObject labels) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        boolean prayer = "prayer".equals(item.optString("kind"));
        String channel = prayer ? PRAYER_CHANNEL : CHANNEL;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(channel) == null) {
            String name = prayer ? labels.optString("prayerChannel", "Prayers") : labels.optString("channel", "Dhikr");
            NotificationChannel ch = new NotificationChannel(channel, name, NotificationManager.IMPORTANCE_HIGH);
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) return;
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra(DhikrOverlayPlugin.EXTRA_OPENED, item.toString());
        int id = item.optInt("id");
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int icon = ctx.getResources().getIdentifier("ic_stat_istikamet", "drawable", ctx.getPackageName());
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
            .setColor(0xFF0891A8)
            .setContentTitle(item.optString("title", item.optString("ar")))
            .setContentText(item.optString("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(item.optString("body")))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(pi);
        if (prayer && !item.optString("key").isEmpty()) {
            Intent mark = new Intent(ctx, DhikrReceiver.class).setAction(ACTION_MARK)
                .putExtra("date", item.optString("date")).putExtra("key", item.optString("key")).putExtra("id", id);
            PendingIntent mpi = PendingIntent.getBroadcast(ctx, id, mark, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.addAction(0, labels.optString("yes", "Yes, at the mosque"), mpi);
        }
        try {
            nm.notify(id, b.build());
        } catch (SecurityException e) { /* notifications not allowed */ }
    }
}
