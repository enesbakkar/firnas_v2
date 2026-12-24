/* The two addresses at their true distance and direction. The Bosphorus is drawn as the logo's bar. */
const OFIS = [41.0343, 28.7909], ATOLYE = [41.0204, 29.02], BOGAZ = [41.027, 29.004], WEST = 28.742, EAST = 29.078, TAN = 0.41421; // latitude, longitude
const mix = (a, b, k) => a + (b - a) * k;

export default function map(host, { still, whileVisible, t }) {
    const canvas = host.querySelector("canvas"), c = canvas.getContext("2d"); let time = 0, w = 0, h = 0;
    function drone(x, y, s, turn) { // FiCo from above
        c.save(); c.translate(x, y); c.rotate(turn); c.scale(s / 100, s / 100); c.lineWidth = 7; c.strokeStyle = "#2f7fe0";
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            c.beginPath(); c.moveTo(a * 14, b * 18); c.lineTo(a * 40, b * 34); c.stroke();
            c.beginPath(); c.arc(a * 40, b * 34, 25, 0, 7); c.stroke();
            c.save(); c.translate(a * 40, b * 34); c.rotate(still ? 0.6 : time * 34 * a * b); c.fillStyle = "rgb(222 240 243 / .8)"; c.beginPath(); c.ellipse(0, 0, 21, 3.4, 0, 0, 7); c.fill(); c.restore();
        }
        c.fillStyle = "#1c5fb4"; c.beginPath(); c.roundRect(-17, -36, 34, 72, 9); c.fill(); c.fillStyle = "#0a1a22"; c.beginPath(); c.arc(0, -36, 7, 0, 7); c.fill(); c.restore();
    }
    function draw(dt) {
        const r = Math.min(devicePixelRatio, 2); time += dt;
        if (w !== host.clientWidth || h !== host.clientHeight || canvas.width !== Math.round(w * r)) { w = host.clientWidth; h = host.clientHeight; canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
        c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
        const deg = w / (EAST - WEST), north = deg * 111.2 / 83.98, small = w < 700, mid = (OFIS[0] + ATOLYE[0]) / 2, at = ([lat, lon]) => [(lon - WEST) * deg, h * 0.55 - (lat - mid) * north], a = at(OFIS), b = at(ATOLYE), sea = at(BOGAZ);
        c.fillStyle = "rgb(160 205 215 / .2)"; for (let y = 14; y < h; y += 26) for (let x = 14; x < w; x += 26) c.fillRect(x, y, 2, 2);
        const wide = 1.35 * deg / 83.98, x0 = sea[0] - (h - sea[1]) * TAN - wide / 2; // the strait is about 1.3 km wide here
        c.fillStyle = "#1b6f70"; c.beginPath(); c.moveTo(x0, h); c.lineTo(x0 + h * TAN, 0); c.lineTo(x0 + h * TAN + wide, 0); c.lineTo(x0 + wide, h); c.fill();

        const top = [mix(a[0], b[0], 0.5), Math.min(a[1], b[1]) - h * 0.44], on = k => [mix(mix(a[0], top[0], k), mix(top[0], b[0], k), k), mix(mix(a[1], top[1], k), mix(top[1], b[1], k), k)];
        c.lineCap = "round"; for (const [width, color] of [[small ? 12 : 18, "rgb(66 189 185 / .2)"], [small ? 3 : 4, "#7fe9e4"]]) { c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...top, ...b); c.lineWidth = width; c.strokeStyle = color; c.stroke(); }
        for (const p of [a, b]) { c.beginPath(); c.arc(...p, small ? 8 : 11, 0, 7); c.fillStyle = "#07151c"; c.fill(); c.lineWidth = small ? 4 : 5; c.strokeStyle = "#f3f8f9"; c.stroke(); }
        const loop = still ? 0.42 : (time / 9) % 2, back = loop > 1, k = back ? 2 - loop : loop, far = (small ? 58 : 112) / (b[0] - a[0]), e = far + (1 - 2 * far) * k * k * (3 - 2 * k), p = on(e), q = on(Math.min(1, e + 0.01)), o = on(Math.max(0, e - 0.01)), dir = back ? -1 : 1; // it turns before it covers the names
        drone(...p, small ? 46 : 84, Math.atan2((q[0] - o[0]) * dir, (o[1] - q[1]) * dir));

        const say = (key, x, y, size, weight, align, color) => { c.font = `${weight} ${size}px Kufam, "Readex Pro", sans-serif`; c.textAlign = align; c.fillStyle = color; c.fillText(t(key), x, y); };
        c.direction = document.documentElement.dir || "ltr"; c.textBaseline = "top"; const s = small ? 15 : 22;
        say("y_ofis", small ? 12 : a[0], a[1] + s * 1.3, s, 700, small ? "left" : "center", "#f3f8f9"); say("y_atolye", w - (small ? 12 : 26), b[1] + s * 1.3, s, 700, "right", "#f3f8f9");
        c.textBaseline = "bottom"; say("y_avrupa", w * 0.3, h - s, s * 0.9, 500, "center", "#93aab2");
        if (small) return;
        c.textBaseline = "top"; say("y_asya", w - 26, 22, 20, 500, "right", "#93aab2"); if (w < 1000) return;
        c.save(); c.translate(x0 + wide / 2 + h * 0.26 * TAN, h * 0.74); c.rotate(-Math.PI * 3 / 8); c.textBaseline = "middle"; say("y_bogaz", 0, 1, 20, 600, "center", "#eaf7f7"); c.restore();
    }
    whileVisible(host, dt => { if (!still || w !== host.clientWidth) draw(dt); });
    addEventListener("dil", () => w && draw(0)); document.fonts?.ready.then(() => w && draw(0));
}
