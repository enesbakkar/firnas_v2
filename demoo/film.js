/* The opening of the home page: while one scrolls, each full-screen scene comes in over the last one along the logo's line. */
const TAN = 0.41421, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ramp = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export default function film(root) {
    const stage = root.querySelector(".perde"), scenes = [...stage.querySelectorAll(".kare")], links = [...stage.querySelectorAll(".sira a")], last = scenes.length - 1;
    const edge = stage.appendChild(Object.assign(document.createElement("i"), { className: "kenar" }));
    const bars = links.map(a => a.appendChild(document.createElement("i")));
    const step = () => (root.offsetHeight - stage.clientHeight) / last;
    let queued = false, seen = -1;

    function place() {
        queued = false;
        if (getComputedStyle(stage).position !== "sticky") { // low windows and reduced motion: scenes stand below each other
            for (const s of scenes) { s.removeAttribute("style"); s.inert = false; delete s.progress; delete s.enter; }
            edge.removeAttribute("style"); return;
        }
        const w = stage.clientWidth, h = stage.clientHeight, over = h * TAN, rtl = document.documentElement.dir === "rtl";
        const p = clamp((scrollY - root.offsetTop) / step(), 0, last), i = Math.min(last - 1, Math.floor(p)), k = ramp(p - i, 0.3, 0.92);
        const x = rtl ? -over + (w + over) * k : w - (w + over) * k; // where the line meets the lower edge
        scenes.forEach((s, n) => {
            const shown = (n === i && k < 1) || (n === i + 1 && k > 0), old = n === i;
            s.style.display = shown ? "" : "none"; s.style.visibility = "visible";
            if (!shown) return;
            s.progress = old ? k : 0; s.enter = old ? 1 : k;
            s.style.zIndex = old ? 0 : 1;
            s.style.clipPath = old || k >= 1 ? "" : rtl ? `polygon(0 0, ${x + over}px 0, ${x}px ${h}px, 0 ${h}px)` : `polygon(${x + over}px 0, ${w + over}px 0, ${w + over}px ${h}px, ${x}px ${h}px)`;
            s.querySelector(".ic").style.transform = k > 0 && k < 1 ? `translateX(${(rtl ? -1 : 1) * w * (old ? -0.06 * k : 0.12 * (1 - k))}px)` : ""; // the texts travel, the pictures stay
        });
        edge.style.visibility = k > 0 && k < 1 ? "visible" : "hidden";
        edge.style.transform = `translateX(${x - 1.5}px) skewX(-22.5deg)`;
        const now = k > 0.5 ? i + 1 : i;
        bars.forEach((b, n) => b.style.transform = `scaleX(${clamp(p + 0.12 - n + (n ? 0.4 : 0), 0, 1)})`);
        if (now !== seen) {
            seen = now;
            scenes.forEach((s, n) => s.inert = n !== now);
            links.forEach((a, n) => n === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
        }
    }
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
    addEventListener("scroll", queue, { passive: true }); addEventListener("resize", queue); addEventListener("dil", queue);

    const go = (n, smooth) => scrollTo({ top: root.offsetTop + n * step(), behavior: smooth ? "smooth" : "instant" });
    const jump = e => { const a = e.target.closest("a[href^='#']"), n = a ? scenes.findIndex(s => "#" + s.id === a.hash) : -1; if (n >= 0 && getComputedStyle(stage).position === "sticky") { e.preventDefault(); go(n, true); } };
    stage.addEventListener("click", jump);
    const wanted = scenes.findIndex(s => "#" + s.id === location.hash);
    if (wanted > 0 && getComputedStyle(stage).position === "sticky") go(wanted);
    place();
}
