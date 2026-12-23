/* FiCo page. Loads after script.js and uses its translations and terminal lines. */
document.addEventListener("DOMContentLoaded", async () => {
    const lang = document.documentElement.lang, t = translations[lang] || translations.tr;
    // script.js names every page under /products/ "Ürünlerimiz"
    document.title = `${t.focus_title} | Firnas Technologies`;
    document.querySelector('meta[name="description"]').content = t.focus_desc;

    const code = document.getElementById("fp-code");
    const rows = (terminalLinesByLang[lang] || terminalLinesByLang.en).map(line => {
        const row = document.createElement("li");
        row.textContent = line;
        if (line.startsWith("#")) row.className = "fp-note";
        code.append(row);
        return row;
    });

    document.querySelector("#fp-hint span").textContent = { tr: "Aşağı kaydırın", en: "Scroll down", ar: "مرّر للأسفل" }[lang] || "Scroll down";

    const page = document.getElementById("fico");
    if (!document.createElement("canvas").getContext("webgl2")) return;
    page.classList.add("fp-on");
    dispatchEvent(new Event("scroll")); // a page reloaded half-way down needs the darker menu at once
    try {
        const { play } = await import("./sahne.js");
        play({
            page, rows,
            host: document.getElementById("fp-scene"),
            line: document.getElementById("fp-line"),
            still: matchMedia("(prefers-reduced-motion: reduce)").matches
        });
    } catch (error) {
        page.classList.remove("fp-on"); // the photo and the cards stay as a normal page
        console.warn("FiCo 3D sahnesi açılamadı:", error);
    }
});
