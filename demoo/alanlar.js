/* The three areas of work, each as a small thing that really does it. */
import { whileVisible, still, t } from "./ortak.js";
import { TAN, RENK, surface, bar, drone, frame, mission, ramp, mix } from "./cizim.js";

const rtl = () => document.documentElement.dir === "rtl";
const pick = (el, e) => { const b = el.getBoundingClientRect(); return e.detail ? [e.clientX - b.left, e.clientY - b.top] : null; }; // null: pressed with the keyboard

/* Route planning: A* on a grid, then the corners that are not needed are taken out. */
export function route(el) {
    const s = surface(el.firstElementChild), { ctx } = s;
    const LAYOUT = [[0.17, 0.4, 0.2, 0.13, "kursun"], [0.3, 0.92, 0.07, 0.36, "koyu"], [0.47, 0.6, 0.24, 0.13, "acik"], [0.52, 0.27, 0.12, 0.13, "koyu"], [0.58, 0.93, 0.15, 0.13, "kursun"], [0.07, 0.72, 0.1, 0.13, "acik"]];
    let walls = [], cell = 14, cols = 0, rows = 0, at = null, goal = null, path = [], searched = [], age = 0, gone = 0, turn = Math.PI / 2, rest = 0, spin = 0;
    const inside = (x, y, m) => x > m && y > m && y < s.h - m && x < s.w - m && (!el.matches(".slant") || (rtl() ? x > (s.h - y) * TAN + m * 1.1 : x < s.w - y * TAN - m * 1.1));
    const hit = (x, y, m) => walls.some(([a, b, w, h]) => { const u = x - (b - y) * TAN; return u > a - m && u < a + w + m && y > b - h - m && y < b + m; });
    const free = (x, y) => inside(x, y, 20) && !hit(x, y, 19);
    const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let i = 0; i <= n; i++) if (hit(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), 16)) return false; return true; };
    const spot = c => [(c % cols + 0.5) * cell, (Math.floor(c / cols) + 0.5) * cell];
    const nearest = p => { let best = 0, d = Infinity; for (let c = 0; c < cols * rows; c++) { const q = spot(c), e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < d && free(...q)) { d = e; best = c; } } return best; };

    function plan(to) {
        const from = nearest(at), end = nearest(to), [gx, gy] = spot(end);
        const cost = new Map([[from, 0]]), prev = new Map(), open = new Set([from]), done = new Set();
        const guess = c => { const [x, y] = spot(c); return Math.hypot(x - gx, y - gy); };
        searched = [];
        while (open.size) {
            let c, low = Infinity;
            for (const o of open) { const f = cost.get(o) + guess(o); if (f < low) { low = f; c = o; } }
            open.delete(c); done.add(c); searched.push(spot(c));
            if (c === end) break;
            for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
                const x = c % cols + dx, y = Math.floor(c / cols) + dy, n = y * cols + x;
                if ((!dx && !dy) || x < 0 || y < 0 || x >= cols || y >= rows || done.has(n) || !free(...spot(n))) continue;
                const g = cost.get(c) + Math.hypot(dx, dy) * cell;
                if (g < (cost.get(n) ?? Infinity)) { cost.set(n, g); prev.set(n, c); open.add(n); }
            }
        }
        const line = []; for (let c = end; c !== undefined; c = prev.get(c)) line.unshift(spot(c));
        line[0] = at;
        const short = [line[0]];
        for (let i = 0; i < line.length - 1;) { let j = line.length - 1; while (j > i + 1 && !clear(line[i], line[j])) j--; short.push(line[j]); i = j; }
        // round the corners
        path = [short[0]];
        for (let i = 1; i < short.length - 1; i++) {
            const [a, b, c] = [short[i - 1], short[i], short[i + 1]], cut = o => { const d = Math.hypot(o[0] - b[0], o[1] - b[1]), k = Math.min(18, d / 2) / d; return [mix(b[0], o[0], k), mix(b[1], o[1], k)]; };
            const p = cut(a), q = cut(c);
            for (let n = 0; n <= 6; n++) { const k = n / 6; path.push([mix(mix(p[0], b[0], k), mix(b[0], q[0], k), k), mix(mix(p[1], b[1], k), mix(b[1], q[1], k), k)]); }
        }
        path.push(short.at(-1));
        goal = short.at(-1); age = still ? 9 : 0; gone = 0; rest = 0;
    }
    const wander = () => { for (let i = 0; i < 60; i++) { const p = [Math.random() * s.w, Math.random() * s.h]; if (free(...p) && Math.hypot(p[0] - at[0], p[1] - at[1]) > s.w * 0.4) return plan(p); } };

    el.addEventListener("click", e => { const p = pick(el, e); if (!at) return; p ? plan(p) : wander(); if (still) draw(0); });
    const total = () => path.reduce((n, p, i) => i ? n + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0, 0);
    function along(d) { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l && l) return [mix(a[0], b[0], d / l), mix(a[1], b[1], d / l), i]; d -= l; } return [...path.at(-1), path.length]; }

    function draw(dt) {
        if (s.begin() || !at) {
            const half = rtl(); // right to left the slant is on the other side: the plan is turned by 180°
            walls = LAYOUT.map(([x, y, w, h, c]) => half ? [s.w * (1 - x - w) - h * s.h * TAN, s.h * (1 - y + h), w * s.w, h * s.h, c] : [x * s.w, y * s.h, w * s.w, h * s.h, c]);
            cell = Math.max(12, s.w / 44); cols = Math.floor(s.w / cell); rows = Math.floor(s.h / cell);
            at = half ? [s.w * 0.91, s.h * 0.14] : [s.w * 0.09, s.h * 0.86]; plan(half ? [s.w * 0.16, s.h * 0.8] : [s.w * 0.84, s.h * 0.2]);
        }
        age += dt; spin += dt * 40;
        ctx.fillStyle = "rgb(16 38 45 / .13)";
        for (let c = 0; c < cols * rows; c += 2) { const [x, y] = spot(c); ctx.fillRect(x - 1, y - 1, 2, 2); }
        const shown = Math.min(1, age / 0.8), fade = 1 - ramp(age, 0.9, 1.6);
        if (fade > 0 && !still) { ctx.fillStyle = `rgb(66 189 185 / ${0.42 * fade})`; for (const [x, y] of searched.slice(0, searched.length * shown)) ctx.fillRect(x - cell * 0.36, y - cell * 0.36, cell * 0.72, cell * 0.72); }
        for (const [x, y, w, h] of walls) { ctx.globalAlpha = 0.14; bar(ctx, x + 7, y + 9, w, h, "#0b2a33"); ctx.globalAlpha = 1; }
        for (const [x, y, w, h, c] of walls) bar(ctx, x, y, w, h, RENK[c]);

        const len = total();
        if (!still && age > 0.8) gone = Math.min(len, gone + dt * Math.max(70, s.w * 0.16));
        const [x, y, i] = along(still ? 0 : gone), ahead = along(Math.min(len, gone + 14));
        const drawn = still ? 1 : ramp(age, 0.7, 1.15);
        ctx.beginPath(); ctx.moveTo(x, y); for (const p of path.slice(i)) ctx.lineTo(...p);
        ctx.setLineDash([len * drawn, len * 2]); ctx.lineWidth = 5; ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = RENK.sari; ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(...goal, 9, 0, 7); ctx.fillStyle = RENK.kar; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = RENK.sari; ctx.stroke();
        if (gone < len - 2 || still) { const want = Math.atan2(ahead[0] - x, y - ahead[1]); turn += Math.atan2(Math.sin(want - turn), Math.cos(want - turn)) * (still ? 1 : 1 - Math.exp(-dt * 9)); }
        drone(ctx, x, y, Math.max(26, s.w * 0.052), turn, spin);
        if (!still) at = [x, y];
        if (!still && gone >= len && (rest += dt) > 1.4) wander();
    }
    whileVisible(el, dt => { if (!still || s.w !== el.clientWidth) draw(dt); });
    addEventListener("dil", () => { at = null; if (still && s.w) draw(0); });
}

/* Recognising and tracking: every shape is boxed and named, one of them is followed. */
export function track(el) {
    const s = surface(el.firstElementChild), { ctx } = s;
    const things = [["top", 0.74, 0.74, 0.9, 0.7, 0], ["dron", 0.72, 0.36, 0.7, 0.45, 4], ["kutu", 0.25, 0.75, 0.4, 0.6, 1], ["top", 0.25, 0.38, 0.5, 0.9, 3]].map(([kind, x, y, a, b, p]) => ({ kind, x, y, a, b, p }));
    let time = 2, on = 0, at = null, since = 0, trail = [];
    const size = k => s.h * (k === "dron" ? 0.1 : k === "top" ? 0.062 : 0.075);
    el.addEventListener("click", e => {
        const p = pick(el, e);
        on = p ? things.reduce((b, o, i) => Math.hypot(o.px - p[0], o.py - p[1]) < Math.hypot(things[b].px - p[0], things[b].py - p[1]) ? i : b, 0) : (on + 1) % things.length;
        since = 0; trail = []; if (still) { at = null; draw(0); }
    });
    function draw(dt) {
        if (s.begin()) at = null;
        time += dt; since += dt;
        for (const o of things) { // stays inside the slanted panel
            const y = o.y + Math.sin(time * o.b * 0.7 + o.p) * 0.1, x = o.x + Math.sin(time * o.a * 0.6 + o.p * 2) * 0.09, lean = el.matches(".slant") ? (0.5 - y) * s.h * TAN : 0, tight = el.matches(".slant") ? s.w - s.h * TAN : s.w;
            const nx = s.w / 2 + (x - 0.5) * tight * 0.98 + lean, ny = y * s.h;
            o.turn = Math.atan2(nx - (o.px ?? nx), (o.py ?? ny) - ny) || o.turn || 0; o.px = nx; o.py = ny;
        }
        const goal = things[on], ease = 1 - Math.exp(-dt * 7);
        at = at ? [mix(at[0], goal.px, ease), mix(at[1], goal.py, ease)] : [goal.px, goal.py];
        trail.push([goal.px, goal.py]); if (trail.length > 70) trail.shift();
        ctx.lineCap = ctx.lineJoin = "round";
        for (let i = 1; i < trail.length; i++) { ctx.beginPath(); ctx.moveTo(...trail[i - 1]); ctx.lineTo(...trail[i]); ctx.lineWidth = 4; ctx.strokeStyle = `rgb(245 179 53 / ${0.5 * i / trail.length})`; ctx.stroke(); }
        ctx.font = `600 ${Math.max(12, s.h * 0.04)}px Kufam, "Readex Pro", sans-serif`; ctx.textBaseline = "bottom"; ctx.textAlign = "start"; ctx.direction = rtl() ? "rtl" : "ltr";
        things.forEach((o, i) => {
            const r = size(o.kind), main = i === on;
            ctx.beginPath();
            if (o.kind === "top") { ctx.arc(o.px, o.py, r, 0, 7); ctx.fillStyle = RENK.acik; ctx.fill(); }
            else if (o.kind === "kutu") { ctx.save(); ctx.translate(o.px, o.py); ctx.rotate(Math.sin(time * 0.3 + o.p) * 0.5); ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.3); ctx.fillStyle = "#5d7480"; ctx.fill(); ctx.restore(); }
            else drone(ctx, o.px, o.py, r * 1.25, o.turn, time * 40);
            const x = main ? at[0] : o.px, y = main ? at[1] : o.py, f = r * (o.kind === "dron" ? 1.65 : 1.6) * (main ? mix(1.9, 1, still ? 1 : ramp(since, 0, 0.45)) : 1);
            frame(ctx, x, y, f, main ? RENK.sari : "rgb(223 233 236 / .55)", main ? 4 : 2);
            ctx.fillStyle = main ? RENK.sari : "rgb(223 233 236 / .85)";
            ctx.fillText(t("c_" + o.kind), x + (rtl() ? f : -f), y - f - 6);
        });
    }
    whileVisible(el, dt => { if (!still || s.w !== el.clientWidth) draw(dt); });
    addEventListener("dil", () => still && s.w && draw(0));
}

/* Block code: the stack runs from top to bottom, a press starts from that block. */
export function blocks(el) {
    const s = surface(el.querySelector("canvas")), list = [...el.querySelectorAll("button")];
    let time = still ? 2.6 : 0, spin = 0, now = -1;
    const mark = i => { if (i !== now) { now = i; list.forEach((b, n) => b.setAttribute("aria-pressed", n === i)); } };
    list.forEach((b, i) => b.addEventListener("click", () => { time = still ? i + 0.99 : i; if (still) draw(0); }));
    function draw(dt) {
        s.begin();
        time += dt / 2.6; if (time > 4.35) time = 0; // a short pause on the ground
        const k = Math.min(3.999, time), tall = !el.matches(".slant");
        mark(Math.floor(k));
        spin += dt * 40 * (k > 0 && k < 3.9 ? 1 : 0);
        const w = s.w * (tall ? 0.48 : 0.42), x = rtl() ? s.w * 0.02 : s.w - w - s.w * 0.02;
        mission(s.ctx, { x, y: s.h * 0.08, w, h: s.h * 0.84 }, Math.max(38, s.h * 0.15), k, spin);
    }
    mark(Math.floor(time));
    whileVisible(el, dt => { if (!still || s.w !== el.clientWidth) draw(dt); });
    addEventListener("dil", () => still && s.w && draw(0));
}
