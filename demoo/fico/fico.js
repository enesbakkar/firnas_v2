import { still, whileVisible, t } from "../ortak.js";
import { TAN, surface, dots, mission } from "../cizim.js";

const $ = id => document.getElementById(id), host = $("sahne"), html = document.documentElement;

/* ---------- Parts: one open at a time, the model shows the open one ---------- */
const buttons = [...document.querySelectorAll("[data-part]")];
let part = buttons[0].dataset.part;
const choose = name => {
    part = name;
    for (const b of buttons) b.setAttribute("aria-expanded", b.dataset.part === name);
};
for (const b of buttons) b.addEventListener("click", () => choose(b.dataset.part));

import("./model.js")
    .then(m => m.viewer({ host, steps: [...document.querySelectorAll(".adim")], still, whileVisible, choose, chosen: () => part }))
    .catch(e => { console.warn("3D scene not available:", e.message); host.classList.add("duragan"); });

/* ---------- Blocks or Python ---------- */
const tabs = [$("s-blok"), $("s-python")], sheets = tabs.map(b => $(b.getAttribute("aria-controls")));
const open = i => tabs.forEach((b, n) => { b.setAttribute("aria-selected", n === i); b.tabIndex = n === i ? 0 : -1; sheets[n].hidden = n !== i; });
tabs.forEach((b, i) => {
    b.addEventListener("click", () => open(i));
    b.addEventListener("keydown", e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { open(1 - i); tabs[1 - i].focus(); } });
});

/* ---------- The mission: connect, take off, find, follow ---------- */
const field = $("alan"), s = surface(field.firstElementChild), run = $("calistir"), say = $("durum");
const LONG = [1.3, 1.9, 2.2, 6], lines = i => sheets.map(x => (x.matches("ol") ? x.children : x.querySelectorAll("span"))[i]);
let now = -1, at = 0, spin = 0, speed = 0, cut = 0; // now: line that is running, 4: done
const tell = key => { say.dataset.t = key; say.textContent = t(key); };
function line(i) {
    now = i; at = 0;
    for (let n = 0; n < 4; n++) for (const x of lines(n)) { x.classList.toggle("simdi", n === i); x.classList.toggle("bitti", i > n); }
    tell(i < 0 ? "k_d0" : "k_d" + (i + 1));
    run.dataset.t = i >= 0 && i < 4 ? "k_durdur" : "k_calistir"; run.textContent = t(run.dataset.t);
}
run.addEventListener("click", () => line(now >= 0 && now < 4 ? -1 : 0));

whileVisible(field, dt => {
    const resized = s.begin();
    if (resized) cut = getComputedStyle(field).clipPath === "none" ? 0 : s.h * TAN; // the slanted side
    if (now >= 0 && now < 4) { at += dt; if (at > LONG[now]) line(now + 1); }
    const k = now < 0 ? 0 : now > 3 ? 3 : now === 0 ? 0 : now - 1 + (still ? 1 : Math.min(1, at / LONG[now]));
    speed += ((now >= 0 && !still ? 1 : 0) - speed) * (1 - Math.exp(-dt * 3)); spin += dt * 40 * speed;
    dots(s);
    mission(s.ctx, { x: 0, y: 0, w: s.w, h: s.h, cut, rtl: html.dir === "rtl" }, Math.min(140, s.w * 0.17), k, spin);
    return resized;
});
