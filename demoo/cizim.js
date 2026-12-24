/* Small top-view drawings: the logo's bar, FiCo from above, and the practice mission. */
export const TAN = Math.tan(Math.PI / 8); // the logo's angle
const clamp01 = t => Math.min(1, Math.max(0, t)), smooth = t => t * t * (3 - 2 * t);
export const ramp = (t, a, b) => smooth(clamp01((t - a) / (b - a)));
export const mix = (a, b, k) => a + (b - a) * k;
export const RENK = { murekkep: "#10262d", kursun: "#38414a", koyu: "#25968f", acik: "#42bdb9", sari: "#f5b335", mavi: "#1f5ba8", kirmizi: "#d6392f", kar: "#f7fafb" };

export function surface(canvas) {
    const ctx = canvas.getContext("2d"), s = {
        ctx, w: 0, h: 0,
        begin() { // clears; true when the size changed
            const r = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight, changed = w !== s.w || h !== s.h;
            if (changed) { s.w = w; s.h = h; canvas.width = w * r; canvas.height = h * r; }
            ctx.setTransform(r, 0, 0, r, 0, 0);
            ctx.clearRect(0, 0, w, h);
            return changed;
        }
    };
    return s;
}

/* The ground of every map-like drawing */
export function dots({ ctx, w, h }, step = w < 700 ? 16 : 26) {
    ctx.fillStyle = "rgb(16 38 45 / .16)";
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) ctx.fillRect(x - 1, y - 1, 2, 2);
}

/* The logo's bar, x and y at its lower left corner. A tall one is the logo's stem. */
export function bar(ctx, x, y, w, h, color) {
    const o = h * TAN, r = Math.min(w, h) * 0.24, p = [[x + o, y - h], [x + w + o, y - h], [x + w, y], [x, y]];
    ctx.beginPath();
    ctx.moveTo((p[0][0] + p[1][0]) / 2, y - h);
    for (let i = 1; i < 5; i++) ctx.arcTo(...p[i % 4], ...p[(i + 1) % 4], i % 2 ? r * 0.3 : r);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
}

export function drone(ctx, x, y, size, turn, spin, up = 1) {
    const s = size * (0.86 + 0.14 * up), arms = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * s * 0.6, b * s * 0.5, a * b]);
    const outline = () => {
        ctx.beginPath(); for (const [a, b] of arms) { ctx.moveTo(a + s * 0.36, b); ctx.arc(a, b, s * 0.36, 0, 7); }
        ctx.lineWidth = s * 0.065; ctx.stroke();
        ctx.beginPath(); for (const [a, b] of arms) { ctx.moveTo(0, b * 0.35); ctx.lineTo(a, b); }
        ctx.lineWidth = s * 0.05; ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-s * 0.2, -s * 0.46, s * 0.4, s * 0.92, s * 0.09); ctx.fill();
    };
    ctx.save(); ctx.translate(x + s * 0.3 * up, y + s * 0.42 * up); ctx.rotate(turn);
    ctx.globalAlpha = 0.17; ctx.strokeStyle = ctx.fillStyle = "#0b2a33"; outline();
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    ctx.strokeStyle = ctx.fillStyle = RENK.mavi; outline();
    for (const [a, b, way] of arms) {
        ctx.save(); ctx.translate(a, b); ctx.rotate(way * (spin + 0.7));
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3, s * 0.045, 0, 0, 7); ctx.fillStyle = "#1b2228"; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, s * 0.05, 0, 7); ctx.fillStyle = "#d08a4e"; ctx.fill();
        ctx.restore();
    }
    ctx.beginPath(); ctx.roundRect(-s * 0.15, -s * 0.3, s * 0.3, s * 0.68, s * 0.06); ctx.fillStyle = "#2c6cbd"; ctx.fill(); // lid
    ctx.beginPath(); ctx.arc(0, -s * 0.45, s * 0.075, 0, 7); ctx.fillStyle = "#0a1722"; ctx.fill(); // camera at the nose
    ctx.restore();
}

/* Four corners around a thing that has been recognised */
export function frame(ctx, x, y, r, color, width) {
    const k = r * 0.45;
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + a * r, y + b * (r - k)); ctx.lineTo(x + a * r, y + b * r); ctx.lineTo(x + a * (r - k), y + b * r);
    }
    ctx.stroke();
}

/* The mission at s: 0-1 take off, 1-2 find the red ball, 2-3 follow it, 3-4 land. box: free area, unit: size of FiCo.
   box.cut: how far a slanted side reaches in, on the left at the top or, with box.rtl, on the right at the bottom */
export function mission(ctx, box, unit, s, spin) {
    const cut = box.cut || 0;
    const at = (u, v) => { // u and v from -1 to 1: always inside the free area
        const y = box.y + box.h / 2 + v * (box.h / 2 - unit * 1.2), t = (y - box.y) / box.h;
        const l = box.x + (box.rtl ? 0 : cut * (1 - t)), r = box.x + box.w - (box.rtl ? cut * t : 0);
        return [(l + r) / 2 + u * ((r - l) / 2 - unit * 1.2), y];
    };
    const path = k => { const a = -0.35 + k * 5.1; return at(Math.sin(a) * -0.92, Math.cos(a) * -0.92); };
    const k = ramp(s, 2, 3), ball = path(k), up = ramp(s, 0.05, 0.85) * (1 - ramp(s, 3.15, 3.9));
    // FiCo waits near the lower edge, then stays a little behind the ball
    const go = ramp(s, 2.05, 2.4), behind = path(Math.max(0, k - 0.16)), wait = at(0.35, 0.62), mid = at(0, 0);
    const [x, y] = [0, 1].map(i => mix(wait[i], mix(behind[i], mid[i], 0.12), go));
    const seen = ramp(s, 1.3, 1.6) * (1 - ramp(s, 3.05, 3.3));
    const look = Math.atan2(ball[0] - x, y - ball[1]), turn = look * ramp(s, 1, 1.5);
    if (seen > 0) { // what the camera sees
        ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
        const far = Math.hypot(ball[0] - x, ball[1] - y) + unit * 0.5, g = ctx.createLinearGradient(0, 0, 0, -far);
        g.addColorStop(0, "rgb(245 179 53 / .5)"); g.addColorStop(1, "rgb(245 179 53 / .12)");
        ctx.globalAlpha = seen; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-far * 0.3, -far); ctx.lineTo(far * 0.3, -far); ctx.closePath(); ctx.fill();
        ctx.restore();
    }
    const r = unit * 0.26;
    ctx.beginPath(); ctx.arc(ball[0] + r * 0.3, ball[1] + r * 0.4, r, 0, 7); ctx.fillStyle = "rgb(11 42 51 / .2)"; ctx.fill();
    ctx.beginPath(); ctx.arc(...ball, r, 0, 7); ctx.fillStyle = RENK.kirmizi; ctx.fill();
    if (seen > 0) { ctx.globalAlpha = seen; frame(ctx, ...ball, r * mix(2.6, 1.7, seen), RENK.murekkep, 2.5); ctx.globalAlpha = 1; }
    drone(ctx, x, y, unit, turn, spin, up);
    return { x, y, ball, seen, up };
}
