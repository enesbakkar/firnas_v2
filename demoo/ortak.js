/* Every page: language, menu, scenes, forms. */
import metin from "./dil.js";

export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const html = document.documentElement, ORDER = ["tr", "en", "ar"], $$ = q => [...document.querySelectorAll(q)];
const memory = { get: () => { try { return localStorage.getItem("site_lang"); } catch { return null; } }, set: v => { try { localStorage.setItem("site_lang", v); } catch { /* private window */ } } };

export const t = key => (metin[key] || [])[ORDER.indexOf(html.lang)] ?? key;
export const say = (el, key) => { if (el.dataset.t !== key) { el.dataset.t = key; el.innerHTML = t(key); } };

export function setLang(lang) {
    html.lang = lang; html.dir = lang === "ar" ? "rtl" : "ltr";
    for (const el of $$("[data-t]")) el.innerHTML = t(el.dataset.t);
    for (const el of $$("[data-t-attr]")) for (const pair of el.dataset.tAttr.split(";")) {
        const [name, key] = pair.split(":");
        el.setAttribute(name, t(key));
    }
    document.title = t(document.querySelector("title").dataset.key);
    for (const b of $$("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
    dispatchEvent(new Event("dil"));
}

/* Runs tick(seconds) on every frame, only while el is on the screen. */
export function whileVisible(el, tick) {
    let id = 0, last = 0;
    const loop = now => { id = requestAnimationFrame(loop); tick(Math.min(0.1, Math.max(0, now - last) / 1000)); last = now; };
    new IntersectionObserver(([e]) => {
        cancelAnimationFrame(id);
        if (e.isIntersecting) { last = performance.now(); id = requestAnimationFrame(loop); }
    }).observe(el);
}

for (const b of $$("[data-lang]")) b.addEventListener("click", () => { memory.set(b.dataset.lang); setLang(b.dataset.lang); });
const asked = new URLSearchParams(location.search).get("lang"), known = l => ORDER.includes(l);
if (known(asked)) memory.set(asked);
const own = (navigator.language || "tr").slice(0, 2);
const lang = known(asked) ? asked : known(memory.get()) ? memory.get() : known(own) ? own : "tr";
if (lang !== "tr") setLang(lang); else html.lang = "tr";
html.classList.remove("bekle");

/* ---------- Scenes: <div data-sahne="name"> gets name.js shortly before it is seen; without WebGL its still picture stays ---------- */
const soon = new IntersectionObserver(list => {
    for (const { isIntersecting, target: host } of list) if (isIntersecting) {
        soon.unobserve(host);
        import(`./${host.dataset.sahne}.js`)
            .then(m => m.default(host, { still, whileVisible, t, say }))
            .catch(e => { console.warn(host.dataset.sahne, "not available:", e.message); host.classList.add("duragan"); });
    }
}, { rootMargin: "60% 0px" });
for (const host of $$("[data-sahne]")) soon.observe(host);
const film = document.querySelector(".film");
if (film) import("./film.js").then(m => m.default(film)).catch(() => html.classList.remove("js"));

/* ---------- Menu ---------- */
const menu = document.getElementById("menu"), opener = document.querySelector(".menu-ac"), groups = $$(".menu button[aria-controls]");
const phone = matchMedia("(max-width: 980px)"), mouse = matchMedia("(hover: hover) and (pointer: fine)");
const show = group => { for (const g of groups) g.setAttribute("aria-expanded", g === group); html.classList.toggle("panel-acik", !!group && !phone.matches); };
const toggle = open => { opener.setAttribute("aria-expanded", open); html.classList.toggle("menu-acik", open); say(opener.lastElementChild, open ? "kapat" : "menu"); if (!open) show(null); };
opener.addEventListener("click", () => toggle(opener.getAttribute("aria-expanded") !== "true"));
for (const g of groups) {
    const li = g.parentElement; let wait = 0, hovered = false;
    g.addEventListener("click", () => { if (hovered && g.getAttribute("aria-expanded") === "true") { hovered = false; return; } show(g.getAttribute("aria-expanded") === "true" ? null : g); });
    li.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse" || phone.matches || !mouse.matches) return; clearTimeout(wait); wait = setTimeout(() => { hovered = true; show(g); setTimeout(() => hovered = false, 400); }, 90); });
    li.addEventListener("pointerleave", e => { if (e.pointerType !== "mouse" || phone.matches) return; clearTimeout(wait); wait = setTimeout(() => { if (g.getAttribute("aria-expanded") === "true" && !li.matches(":hover")) show(null); }, 220); });
    li.addEventListener("focusout", e => { if (!phone.matches && !li.contains(e.relatedTarget)) show(null); });
}
menu.addEventListener("click", e => { if (e.target.closest("a")) toggle(false); });
addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = groups.find(g => g.getAttribute("aria-expanded") === "true");
    if (open && !phone.matches) { show(null); open.focus(); } else if (html.classList.contains("menu-acik")) { toggle(false); opener.focus(); }
});
addEventListener("pointerdown", e => { if (!phone.matches && !e.target.closest(".menu")) show(null); });
phone.addEventListener("change", () => toggle(false));
addEventListener("pageshow", e => { if (e.persisted) toggle(false); });

/* ---------- Large names with a picture beside them ---------- */
for (const box of $$(".secici")) {
    const rows = [...box.querySelectorAll("li")], shots = [...box.querySelectorAll(".vitrin img")];
    const choose = i => { rows.forEach((r, n) => r.classList.toggle("bu", n === i)); shots.forEach((s, n) => s.classList.toggle("bu", n === i)); };
    rows.forEach((r, i) => { r.addEventListener("pointerenter", () => choose(i)); r.addEventListener("focusin", () => choose(i)); });
}

/* ---------- Forms are complete except for the sending: this is a design sample, and it says so ---------- */
for (const form of $$("form")) {
    const mail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
    const wrong = f => f.type === "checkbox" ? f.required && !f.checked && "hata_onay"
        : f.required && !f.value.trim() ? "hata_bos"
        : f.type === "email" && !mail.test(f.value.trim()) ? "hata_posta"
        : f.type === "number" && !f.checkValidity() ? "hata_adet" : "";
    const check = f => {
        const key = wrong(f), note = document.getElementById(f.id + "-hata");
        f.setAttribute("aria-invalid", !!key);
        note.dataset.t = key || ""; note.textContent = key ? t(key) : "";
        note.hidden = !key;
        if (!key) delete note.dataset.t;
        return !key;
    };
    const fields = [...form.elements].filter(f => document.getElementById(f.id + "-hata"));
    for (const f of fields) f.addEventListener(f.type === "checkbox" ? "change" : "input", () => { if (f.getAttribute("aria-invalid") === "true") check(f); });
    form.addEventListener("submit", e => {
        e.preventDefault();
        const bad = fields.filter(f => !check(f));
        const done = form.querySelector(".sonuc");
        done.hidden = !!bad.length;
        (bad[0] || done).focus();
    });
}

/* The header gets a ground once something passes under it; the opening scenes of the home page stand still */
const stands = film?.firstElementChild;
const under = () => html.classList.toggle("kaydi", scrollY > 24 + (stands && getComputedStyle(stands).position === "sticky" ? film.offsetHeight - stands.offsetHeight : 0));
addEventListener("scroll", under, { passive: true }); under();
