package com.horizon.rutin;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Dhikr reminders that pop up over whatever app is open.
 * The page hands over the week's dhikr moments; Android alarms fire them even when the app is closed.
 */
@CapacitorPlugin(name = "DhikrOverlay")
public class DhikrOverlayPlugin extends Plugin {

    static final String EXTRA_OPENED = "istikamet_dhikr_opened";
    private static DhikrOverlayPlugin instance;

    @Override
    public void load() {
        instance = this;
        remember(getActivity().getIntent());
    }

    /** "Prayed at the mosque" from the pop-up or the notification: kept until the page takes it */
    static synchronized void addMark(Context ctx, String date, JSONArray keys) {
        if (date == null || date.isEmpty() || keys == null || keys.length() == 0) return;
        SharedPreferences p = prefs(ctx);
        try {
            JSONArray marks = new JSONArray(p.getString("marks", "[]"));
            marks.put(new JSONObject().put("date", date).put("keys", keys));
            p.edit().putString("marks", marks.toString()).apply();
        } catch (Exception ignored) { /* bad data: dropped */ }
        DhikrOverlayPlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("marked", new JSObject());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        remember(intent);
    }

    // A tap on a dhikr notification opens the app; the page then shows that dhikr big
    private void remember(Intent intent) {
        if (intent == null || !intent.hasExtra(EXTRA_OPENED)) return;
        prefs(getContext()).edit().putString("opened", intent.getStringExtra(EXTRA_OPENED)).apply();
        intent.removeExtra(EXTRA_OPENED);
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences("istikamet_dhikr", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("overlay", Settings.canDrawOverlays(getContext()));
        r.put("exact", DhikrScheduler.canExact(getContext()));
        r.put("scheduled", DhikrScheduler.count(getContext()));
        r.put("prayer", true); // this APK pops up prayers and can mark them
        call.resolve(r);
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** items: [{id, at, ar, tl, mean, cat, n, idx, title, body}], labels: {tap, done, later, of, channel} */
    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        JSObject labels = call.getObject("labels", new JSObject());
        int n = DhikrScheduler.replaceAll(getContext(), items.toString(), labels.toString());
        JSObject r = new JSObject();
        r.put("scheduled", n);
        call.resolve(r);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        DhikrScheduler.replaceAll(getContext(), "[]", "{}");
        call.resolve();
    }

    /** One dhikr a few seconds from now, to try it out */
    @PluginMethod
    public void test(PluginCall call) {
        JSObject item = call.getObject("item", new JSObject());
        JSObject labels = call.getObject("labels", new JSObject());
        long delay = call.getLong("delayMs", 5000L);
        try {
            item.put("id", item.optInt("id", 700998));
            item.put("at", System.currentTimeMillis() + delay);
            DhikrScheduler.set(getContext(), new JSONObject(item.toString()), labels.toString());
        } catch (Exception e) {
            call.reject(e.getMessage());
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void takeMarks(PluginCall call) {
        JSObject r = new JSObject();
        synchronized (DhikrOverlayPlugin.class) {
            SharedPreferences p = prefs(getContext());
            try {
                r.put("marks", new JSArray(p.getString("marks", "[]")));
            } catch (Exception e) {
                r.put("marks", new JSArray());
            }
            p.edit().remove("marks").apply();
        }
        call.resolve(r);
    }

    @PluginMethod
    public void takeOpened(PluginCall call) {
        SharedPreferences p = prefs(getContext());
        String opened = p.getString("opened", null);
        p.edit().remove("opened").apply();
        JSObject r = new JSObject();
        try {
            if (opened != null) r.put("item", new JSObject(opened));
        } catch (Exception ignored) { /* bad data: nothing to show */ }
        call.resolve(r);
    }
}
