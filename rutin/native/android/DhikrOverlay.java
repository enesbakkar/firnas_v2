package com.horizon.rutin;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.net.Uri;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * The pop-up window drawn over other apps. It shows dhikr-popup.html from the site (so its design
 * can change without a new APK), the copy bundled in the APK when offline, and plain native
 * views if the web view can't be used at all.
 */
final class DhikrOverlay {
    private static View current;
    private static WebView currentWeb;
    private static final String BUNDLED = "file:///android_asset/public/dhikr-popup.html";
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final Runnable autoClose = DhikrOverlay::dismiss;
    private static final long AUTO_CLOSE_MS = 3 * 60 * 1000;

    private DhikrOverlay() {}

    static void dismiss() {
        main.removeCallbacks(autoClose);
        if (current == null) return;
        View v = current;
        current = null;
        WebView web = currentWeb;
        currentWeb = null;
        try {
            WindowManager wm = (WindowManager) v.getContext().getSystemService(Context.WINDOW_SERVICE);
            wm.removeView(v);
        } catch (Exception ignored) { /* already gone */ }
        if (web != null) {
            try { web.destroy(); } catch (Exception ignored) { /* already destroyed */ }
        }
    }

    static void show(Context ctx, JSONObject item, JSONObject labels) {
        String page = labels.optString("page", "");
        if (page.startsWith("https://") || page.startsWith("http://")) {
            try {
                showWeb(ctx, item, labels, page);
                return;
            } catch (Throwable t) {
                dismiss(); // no usable web view: draw it natively
            }
        }
        fallback(ctx, item, labels);
    }

    /** No page on screen: a dhikr gets the native card, a prayer its notification with the mosque button */
    private static void fallback(Context ctx, JSONObject item, JSONObject labels) {
        if ("prayer".equals(item.optString("kind"))) DhikrReceiver.notify(ctx, item, labels);
        else showNative(ctx, item, labels);
    }

    private static FrameLayout backClosingRoot(Context ctx) {
        return new FrameLayout(ctx) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent e) {
                if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && e.getAction() == KeyEvent.ACTION_UP) {
                    dismiss();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
    }

    private static WindowManager.LayoutParams windowParams() {
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.CENTER;
        return lp;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private static void showWeb(Context ctx, JSONObject item, JSONObject labels, String page) throws Exception {
        dismiss();
        JSONObject payload = new JSONObject();
        payload.put("item", item);
        payload.put("labels", labels);
        final String hash = "#" + Uri.encode(payload.toString());
        final boolean[] ready = {false};
        final boolean[] bundled = {false};

        FrameLayout root = backClosingRoot(ctx);
        final WebView web = new WebView(ctx);
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(ctx, web, ready), "IstikametPopup");
        final Runnable useBundled = () -> {
            if (bundled[0] || currentWeb != web) return;
            bundled[0] = true;
            web.loadUrl(BUNDLED + hash);
        };
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // the pop-up never navigates away
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) main.post(useBundled);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) main.post(useBundled);
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        wm.addView(root, windowParams());
        current = root;
        currentWeb = web;
        web.loadUrl(page + hash);
        root.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        // Slow network: the bundled copy. Still nothing on screen: the native card.
        main.postDelayed(() -> { if (!ready[0]) useBundled.run(); }, 3500);
        main.postDelayed(() -> {
            if (!ready[0] && currentWeb == web) {
                dismiss();
                fallback(ctx, item, labels);
            }
        }, 8000);
        main.postDelayed(autoClose, AUTO_CLOSE_MS);
    }

    /** What the page may ask of the app: close the window, a haptic tick, "I'm on screen", "still in use". */
    private static final class Bridge {
        private final Context ctx;
        private final WebView web;
        private final boolean[] ready;

        Bridge(Context ctx, WebView web, boolean[] ready) {
            this.ctx = ctx;
            this.web = web;
            this.ready = ready;
        }

        @JavascriptInterface
        public void mark(String date, String keysJson) {
            try {
                DhikrOverlayPlugin.addMark(ctx, date, new org.json.JSONArray(keysJson));
            } catch (Exception ignored) { /* bad data: nothing marked */ }
        }

        @JavascriptInterface
        public void close() {
            main.post(() -> { if (currentWeb == web) dismiss(); });
        }

        @JavascriptInterface
        public void haptic(String kind) {
            main.post(() -> web.performHapticFeedback("done".equals(kind) ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.KEYBOARD_TAP));
        }

        @JavascriptInterface
        public void ready() {
            main.post(() -> ready[0] = true);
        }

        @JavascriptInterface
        public void touch() {
            main.post(() -> {
                main.removeCallbacks(autoClose);
                main.postDelayed(autoClose, AUTO_CLOSE_MS);
            });
        }
    }

    @SuppressLint("SetTextI18n")
    static void showNative(Context ctx, JSONObject item, JSONObject labels) {
        dismiss();
        boolean dark = (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int surface = dark ? 0xFF10232F : 0xFFFFFFFF;
        int text = dark ? 0xFFE8F1F5 : 0xFF0B2230;
        int muted = dark ? 0xFF9DB3BF : 0xFF5B6F7C;
        int accent = 0xFF0891A8;
        int track = dark ? 0xFF24404F : 0xFFDCE6EB;

        final int target = Math.max(1, item.optInt("n", 1));
        final int[] count = {0};

        FrameLayout root = new FrameLayout(ctx) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent e) {
                if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && e.getAction() == KeyEvent.ACTION_UP) {
                    dismiss();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
        root.setBackgroundColor(0x99000000);
        root.setOnClickListener(v -> dismiss());

        LinearLayout card = new LinearLayout(ctx);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setClickable(true); // taps on the card don't close it
        int pad = dp(ctx, 20);
        card.setPadding(pad, pad, pad, pad);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(surface);
        bg.setCornerRadius(dp(ctx, 24));
        card.setBackground(bg);
        card.setElevation(dp(ctx, 12));

        String cat = item.optString("cat");
        if (!cat.isEmpty()) {
            TextView chip = new TextView(ctx);
            chip.setText(cat.toUpperCase());
            chip.setTextColor(accent);
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            chip.setTypeface(Typeface.DEFAULT_BOLD);
            chip.setLetterSpacing(0.05f);
            chip.setPadding(dp(ctx, 12), dp(ctx, 4), dp(ctx, 12), dp(ctx, 4));
            GradientDrawable chipBg = new GradientDrawable();
            chipBg.setColor((accent & 0x00FFFFFF) | 0x22000000);
            chipBg.setCornerRadius(dp(ctx, 99));
            chip.setBackground(chipBg);
            card.addView(chip, wrap());
        }

        TextView ar = new TextView(ctx);
        ar.setText(item.optString("ar"));
        ar.setTextColor(text);
        ar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        ar.setTypeface(Typeface.SERIF);
        ar.setGravity(Gravity.CENTER);
        ar.setLineSpacing(0, 1.35f);
        ar.setTextDirection(View.TEXT_DIRECTION_RTL);
        LinearLayout.LayoutParams arLp = fill();
        arLp.topMargin = dp(ctx, 10);
        card.addView(ar, arLp);

        String tl = item.optString("tl");
        if (!tl.isEmpty()) {
            TextView t = new TextView(ctx);
            t.setText(tl);
            t.setTextColor(text);
            t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams lp = fill();
            lp.topMargin = dp(ctx, 8);
            card.addView(t, lp);
        }
        String mean = item.optString("mean");
        if (!mean.isEmpty()) {
            TextView m = new TextView(ctx);
            m.setText(mean);
            m.setTextColor(muted);
            m.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            m.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams lp = fill();
            lp.topMargin = dp(ctx, 4);
            card.addView(m, lp);
        }

        // Tap counter: a ring that fills up
        final String ofText = labels.optString("of", "/ {n}").replace("{n}", String.valueOf(target));
        final Ring ring = new Ring(ctx, accent, track, text, muted, ofText);
        int size = dp(ctx, 150);
        LinearLayout.LayoutParams ringLp = new LinearLayout.LayoutParams(size, size);
        ringLp.topMargin = dp(ctx, 16);
        card.addView(ring, ringLp);

        TextView hint = new TextView(ctx);
        hint.setText(labels.optString("tap", ""));
        hint.setTextColor(muted);
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hint.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hintLp = fill();
        hintLp.topMargin = dp(ctx, 6);
        card.addView(hint, hintLp);

        final Button close = new Button(ctx);
        close.setAllCaps(false);
        close.setText(labels.optString("later", "Later"));
        close.setTextColor(Color.WHITE);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        close.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(accent);
        btnBg.setCornerRadius(dp(ctx, 14));
        close.setBackground(btnBg);
        close.setOnClickListener(v -> dismiss());
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(ctx, 50));
        closeLp.topMargin = dp(ctx, 14);
        card.addView(close, closeLp);

        final String doneText = labels.optString("done", "Done");
        ring.setOnClickListener(v -> {
            count[0]++;
            ring.set(count[0], target);
            v.performHapticFeedback(count[0] == target ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.KEYBOARD_TAP);
            if (count[0] >= target) close.setText(doneText);
            main.removeCallbacks(autoClose);
            main.postDelayed(autoClose, AUTO_CLOSE_MS);
        });
        ring.set(0, target);

        ScrollView scroll = new ScrollView(ctx);
        scroll.setFillViewport(false);
        scroll.addView(card, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));
        int width = Math.min(ctx.getResources().getDisplayMetrics().widthPixels - dp(ctx, 32), dp(ctx, 400));
        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(width, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        root.addView(scroll, cardLp);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_DIM_BEHIND,
            PixelFormat.TRANSLUCENT);
        lp.dimAmount = 0.2f;
        lp.gravity = Gravity.CENTER;
        WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        wm.addView(root, lp);
        current = root;

        scroll.setAlpha(0f);
        scroll.setScaleX(0.92f);
        scroll.setScaleY(0.92f);
        scroll.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(260).start();
        root.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        main.postDelayed(autoClose, AUTO_CLOSE_MS);
    }

    private static LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private static LinearLayout.LayoutParams fill() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    static int dp(Context ctx, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.getResources().getDisplayMetrics()));
    }

    /** The counter: track ring, progress arc, the count and "/ n" under it. */
    private static final class Ring extends View {
        private final Paint trackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arcPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint numPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint subPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF box = new RectF();
        private final String of;
        private int count;
        private int target = 1;

        Ring(Context ctx, int accent, int track, int text, int muted, String of) {
            super(ctx);
            this.of = of;
            float stroke = dp(ctx, 9);
            trackPaint.setStyle(Paint.Style.STROKE);
            trackPaint.setStrokeWidth(stroke);
            trackPaint.setColor(track);
            arcPaint.setStyle(Paint.Style.STROKE);
            arcPaint.setStrokeWidth(stroke);
            arcPaint.setStrokeCap(Paint.Cap.ROUND);
            arcPaint.setColor(accent);
            numPaint.setColor(text);
            numPaint.setTextAlign(Paint.Align.CENTER);
            numPaint.setTypeface(Typeface.DEFAULT_BOLD);
            numPaint.setTextSize(dp(ctx, 42));
            subPaint.setColor(muted);
            subPaint.setTextAlign(Paint.Align.CENTER);
            subPaint.setTextSize(dp(ctx, 13));
            setClickable(true);
            setContentDescription(of);
        }

        void set(int count, int target) {
            this.count = count;
            this.target = target;
            setContentDescription(count + " " + of);
            invalidate();
        }

        @Override
        protected void onDraw(Canvas c) {
            float inset = trackPaint.getStrokeWidth() / 2f + 2;
            box.set(inset, inset, getWidth() - inset, getHeight() - inset);
            c.drawOval(box, trackPaint);
            float p = Math.min(1f, count / (float) target);
            if (p > 0) c.drawArc(box, -90, 360 * p, false, arcPaint);
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            c.drawText(String.valueOf(count), cx, cy + numPaint.getTextSize() * 0.3f, numPaint);
            c.drawText(of, cx, cy + numPaint.getTextSize() * 0.3f + subPaint.getTextSize() * 1.6f, subPaint);
        }
    }
}
