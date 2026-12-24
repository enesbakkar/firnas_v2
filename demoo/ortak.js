/* Every page: language, menu, forms. */
import metin from "./dil.js";

export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const html = document.documentElement, ORDER = ["tr", "en", "ar"];
const memory = { get: () => { try { return localStorage.getItem("site_lang"); } catch { return null; } }, set: v => { try { localStorage.setItem("site_lang", v); } catch { /* private window */ } } };

export const t = key => (metin[key] || [])[ORDER.indexOf(html.lang)] ?? key;

export function setLang(lang) {
    html.lang = lang; html.dir = lang === "ar" ? "rtl" : "ltr";
    for (const el of document.querySelectorAll("[data-t]")) el.innerHTML = t(el.dataset.t);
    for (const el of document.querySelectorAll("[data-t-attr]")) for (const pair of el.dataset.tAttr.split(";")) {
        const [name, key] = pair.split(":");
        el.setAttribute(name, t(key));
    }
    document.title = t(document.querySelector("title").dataset.key);
    for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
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

for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => { memory.set(b.dataset.lang); setLang(b.dataset.lang); });
const asked = new URLSearchParams(location.search).get("lang"), known = l => ORDER.includes(l);
if (known(asked)) memory.set(asked);
const own = (navigator.language || "tr").slice(0, 2);
const lang = known(asked) ? asked : known(memory.get()) ? memory.get() : known(own) ? own : "tr";
if (lang !== "tr") setLang(lang); else html.lang = "tr";
html.classList.remove("bekle");

// Menu on small screens
const menu = document.getElementById("menu"), opener = document.querySelector(".menu-ac");
const toggle = open => { opener.setAttribute("aria-expanded", open); html.classList.toggle("menu-acik", open); const word = opener.firstElementChild; word.dataset.t = open ? "kapat" : "menu"; word.textContent = t(word.dataset.t); };
opener.addEventListener("click", () => toggle(opener.getAttribute("aria-expanded") !== "true"));
menu.addEventListener("click", e => { if (e.target.closest("a")) toggle(false); });
addEventListener("keydown", e => { if (e.key === "Escape" && html.classList.contains("menu-acik")) { toggle(false); opener.focus(); } });
matchMedia("(min-width: 861px)").addEventListener("change", () => toggle(false));

// Forms are complete except for the sending: this is a design sample, and it says so
for (const form of document.querySelectorAll("form")) {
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

// The header gets a ground once something passes under it
const under = () => html.classList.toggle("kaydi", scrollY > 24);
addEventListener("scroll", under, { passive: true }); under();
