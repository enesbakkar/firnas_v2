/* The two addresses at their true distance and direction. The Bosphorus is drawn as the logo's bar. */
import { whileVisible, still, t } from "../ortak.js";
import { RENK, surface, dots, bar, drone, mix } from "../cizim.js";

const OFIS = [41.0343, 28.7909], ATOLYE = [41.0204, 29.02], BOGAZ = [41.027, 29.004], WEST = 28.742, EAST = 29.078; // latitude, longitude
const el = document.getElementById("harita"), s = surface(el.firstElementChild), { ctx } = s;
let time = 0, spin = 0;

function draw(dt) {
    s.begin(); time += dt; spin += dt * 40;
    const deg = s.w / (EAST - WEST), north = deg * 111.2 / 83.98, small = s.w < 700, mid = (OFIS[0] + ATOLYE[0]) / 2;
    const at = ([lat, lon]) => [(lon - WEST) * deg, s.h * 0.53 - (lat - mid) * north];
    const km = deg / 83.98, a = at(OFIS), b = at(ATOLYE), sea = at(BOGAZ);
    dots(s);
    const wide = 1.35 * km, tall = s.h * 1.3, foot = s.h * 1.15; // the strait is about 1.3 km wide here
    bar(ctx, sea[0] - (foot - sea[1]) * 0.41421 - wide / 2, foot, wide, tall, RENK.acik);

    // flight line and FiCo on it
    const top = [mix(a[0], b[0], 0.5), Math.min(a[1], b[1]) - s.h * 0.42], on = k => [mix(mix(a[0], top[0], k), mix(top[0], b[0], k), k), mix(mix(a[1], top[1], k), mix(top[1], b[1], k), k)];
    ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...top, ...b);
    ctx.lineWidth = small ? 4 : 6; ctx.lineCap = "round"; ctx.strokeStyle = RENK.sari; ctx.stroke();
    for (const p of [a, b]) { ctx.beginPath(); ctx.arc(...p, small ? 8 : 12, 0, 7); ctx.fillStyle = RENK.kar; ctx.fill(); ctx.lineWidth = small ? 5 : 7; ctx.strokeStyle = RENK.murekkep; ctx.stroke(); }
    const loop = still ? 0.42 : (time / 9) % 2, back = loop > 1, k = back ? 2 - loop : loop, far = (small ? 58 : 112) / (b[0] - a[0]), e = far + (1 - 2 * far) * k * k * (3 - 2 * k); // turns round before it covers the names
    const p = on(e), q = on(Math.min(1, e + 0.01)), r = on(Math.max(0, e - 0.01)), dir = back ? -1 : 1;
    drone(ctx, ...p, small ? 34 : 62, Math.atan2((q[0] - r[0]) * dir, (r[1] - q[1]) * dir), spin);

    const font = (n, w) => { ctx.font = `${w} ${n}px Kufam, "Readex Pro", sans-serif`; }, say = (key, x, y, align, color) => { ctx.textAlign = align; ctx.fillStyle = color; (s.w < 1000 && /ofis|atolye/.test(key) ? t(key).split(" ") : [t(key)]).forEach((w, i) => ctx.fillText(w, x, y + i * (small ? 18 : 25))); }; // two short lines where there is little room
    ctx.direction = document.documentElement.dir || "ltr"; ctx.textBaseline = "top";
    font(small ? 15 : 22, 700);
    say("y_ofis", small ? 14 : a[0], a[1] + (small ? 18 : 30), small ? "left" : "center", RENK.murekkep);
    say("y_atolye", small ? s.w - 12 : b[0] - 4, b[1] + (small ? 18 : 30), small ? "right" : "left", RENK.murekkep);
    font(small ? 15 : 20, 500); ctx.textBaseline = "bottom";
    say("y_avrupa", s.w * 0.36, s.h - (small ? 12 : 26), "center", "#3a4d55");
    if (small) return;
    ctx.textBaseline = "top"; say("y_asya", s.w - 30, 24, "right", "#3a4d55");
    ctx.save(); ctx.translate(sea[0] - (s.h * 0.72 - sea[1]) * 0.41421, s.h * 0.72); ctx.rotate(-Math.PI * 3 / 8); // written along the strait
    ctx.textBaseline = "middle"; say("y_bogaz", 0, 2, "center", RENK.murekkep); ctx.restore();
}
whileVisible(el, dt => { if (!still || s.w !== el.clientWidth) draw(dt); });
addEventListener("dil", () => s.w && draw(0));
document.fonts?.ready.then(() => s.w && draw(0));
