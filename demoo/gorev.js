/* A mission for FiCo, written in blocks or in Python: connect, take off, find the red ball, follow it.
   The list, the tabs and the messages also work where there is no 3D. */

const $ = id => document.getElementById(id), LONG = [1.4, 2.1, 2.6, 9];

export default function lesson(host, tools) {
    const { still, whileVisible, say } = tools;
    const tabs = [$("s-blok"), $("s-python")], sheets = tabs.map(b => $(b.getAttribute("aria-controls"))), run = $("calistir"), note = $("durum");
    const open = i => tabs.forEach((b, n) => { b.setAttribute("aria-selected", n === i); b.tabIndex = n === i ? 0 : -1; sheets[n].hidden = n !== i; });
    tabs.forEach((b, i) => {
        b.addEventListener("click", () => open(i));
        b.addEventListener("keydown", e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { open(1 - i); tabs[1 - i].focus(); } });
    });
    const lines = i => sheets.map(x => (x.matches("ol") ? x.children : x.querySelectorAll("span"))[i]), at = { line: -1, time: 0 }; // line: the one that runs, 4: done
    function line(i) {
        at.line = i; at.time = 0;
        for (let n = 0; n < 4; n++) for (const x of lines(n)) { x.classList.toggle("simdi", n === i); x.classList.toggle("bitti", i > n); }
        say(note, i < 0 ? "k_d0" : "k_d" + (i + 1)); say(run, i >= 0 && i < 4 ? "k_durdur" : "k_calistir");
    }
    run.addEventListener("click", () => line(at.line >= 0 && at.line < 4 ? -1 : 0));
    whileVisible(host, dt => { if (at.line >= 0 && at.line < 4 && (at.time += dt) > (still ? 1.2 : LONG[at.line])) line(at.line + 1); });
    return import("./gorev-sahne.js").then(m => m.default(host, at, LONG, tools));
}
