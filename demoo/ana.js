import { still, whileVisible } from "./ortak.js";
import { route, track, blocks } from "./alanlar.js";

const $ = id => document.getElementById(id), host = $("sahne");
import("./kanat.js")
    .then(m => m.kanat({ host, steps: [...document.querySelectorAll(".adim")], still, whileVisible }))
    .catch(e => { console.warn("3D scene not available:", e.message); host.classList.add("duragan"); });

// The panels are slanted only where they stand side by side
const wide = matchMedia("(min-width: 1101px)"), panels = [$("rota"), $("takip"), $("blok")];
const slant = () => panels.forEach(p => p.classList.toggle("slant", wide.matches));
wide.addEventListener("change", slant); slant();
route(panels[0]); track(panels[1]); blocks(panels[2]);
