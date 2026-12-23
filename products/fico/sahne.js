/* Every picture is a function of the scroll position, so scrolling back plays the scene backwards. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
import { RoomEnvironment } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js";
import { buildFico } from "./model.js";

const clamp01 = t => Math.min(1, Math.max(0, t));
const smooth = t => t * t * (3 - 2 * t);
const ramp = (t, from, to) => smooth(clamp01((t - from) / (to - from)));
const mix = THREE.MathUtils.lerp;

// Camera at each beat of the film. at: beat, turn/lift: angles, near: distance (1 = whole drone fits), y: height looked at, alone: outer parts faded out
const SHOTS = [
    { at: 0, apart: 0, turn: -0.67, lift: 0.4, near: 1.3, y: 0, open: 1 }, // beside the headline (phones: under it)
    { at: 1, apart: 0, turn: 0, lift: 1.5, near: 0.7, y: 0, open: 0.5 },    // straight from above
    { at: 2, apart: 0, turn: -0.67, lift: 0.42, near: 1, y: 0 },
    { at: 3, apart: 1, turn: -0.12, lift: -0.45, near: 1.08, y: 0.5 },      // sensors, from below
    { at: 4, apart: 1, turn: -0.2, lift: 0.8, near: 1.22, y: 0.4 },         // frame, from above
    { at: 5, apart: 1, turn: 0.75, lift: 0.5, near: 0.62, y: 1.35, alone: 1 }, // AI board
    { at: 6, apart: 1, turn: 1.15, lift: 0.5, near: 0.62, y: 1.1, alone: 1 },  // flight board
    { at: 7, apart: 0, turn: 0.5, lift: 0.24, near: 1.25, y: 0.15 },        // the code runs from here …
    { at: 10, apart: 0, turn: -0.67, lift: 0.3, near: 1.18, y: 0.1 },       // … to here
    { at: 11, apart: 0, turn: -0.67, lift: 0.34, near: 1.2, y: 0 }          // in the middle, above the pre-order button
];
const BEATS = [0, 2, 3, 4, 5, 6, 7]; // when each text is on screen
const LAST = 11.5, HOLD = 0.24;
const ORDER = { prop: 0, motor: 0.08, lid: 0.1, frame: 0.12, camera: 0.2, sensor: 0.2, ai: 0.22, fc: 0.28, battery: 0.34, body: 0 };
const LINES = [0, 1, 2.2, 4.2, 5.6, 7, 8.6, 17]; // second of the flight at which each line of the code runs

function shotAt(f, SHOTS) {
    let i = SHOTS.findIndex(s => s.at > f) - 1;
    if (i < 0) i = SHOTS.length - 2;
    const a = SHOTS[i], b = SHOTS[i + 1], long = b.at - a.at > 1;
    const k = long ? smooth((f - a.at) / (b.at - a.at)) : ramp(f, a.at + HOLD, b.at - HOLD);
    return Object.fromEntries(["apart", "turn", "lift", "near", "y", "alone", "open", "shiftX", "shiftY", "glowY"].map(n => [n, mix(a[n] || 0, b[n] || 0, k)]));
}

export function play({ page, host, line, rows, still }) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");

    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environmentIntensity = 0.85;
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(-3, 8, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 7;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x00b8d4, 2.6); // the site's cyan along the edges, so the blue stands out on navy
    rim.position.set(4, 3, -6);
    scene.add(rim);

    const { root, parts, spinners, m } = buildFico(), GROUND = -0.86;
    scene.add(root);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.38 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = GROUND; floor.receiveShadow = true;
    scene.add(floor);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xd8252b, roughness: 0.35, clearcoat: 0.5 }));
    ball.castShadow = true;
    scene.add(ball);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

    // The part a text is about glows, so every mesh gets its own copy of the material
    const meshes = [];
    for (const [name, list] of Object.entries(parts)) for (const g of list) g.traverse(o => {
        if (!o.isMesh || !o.material.emissive || o.material === m.led) return;
        o.material = o.material.clone();
        meshes.push({ o, outer: ["frame", "motor", "prop", "camera"].includes(name), clear: o.material.transparent, name: name === "body" || name === "lid" ? "frame" : name });
    });

    host.append(canvas);
    const pin = page.querySelector(".fp-pin"), beats = [...page.querySelectorAll(".fp-beat")];
    const alpha = beats.map(() => 0);
    const intro = beats[0], order = page.querySelector(".fico-preorder-container"), button = order.firstElementChild;
    const terminal = page.querySelector(".fico-terminal-simulator"), nav = document.querySelector(".navbar");
    const hint = document.getElementById("fp-hint");
    const upright = matchMedia("(max-width: 760px), (max-aspect-ratio: 19/20)"); // same as in fico.css
    let phone = null, buttonY = 0; // shots fitted to a phone screen, filled by fitPhone
    new ResizeObserver(() => { phone = null; }).observe(page);
    for (const el of beats) new ResizeObserver(() => { phone = null; }).observe(el);
    // A link reached with the Tab key brings its beat on screen
    page.addEventListener("focusin", e => {
        const i = beats.indexOf(e.target.closest(".fp-beat"));
        if (i >= 0 && alpha[i] < 0.5) requestAnimationFrame(() => scrollTo({ behavior: "instant", top: scrollY + page.getBoundingClientRect().top + (page.offsetHeight - innerHeight) * (BEATS[i] + (i ? 0.1 : 0)) / LAST }));
    });

    const tmp = new THREE.Vector3(), prev = new THREE.Vector3(), clock = new THREE.Clock();
    let first = true, w = 1, h = 1, p = 0, rpm = 0, time = 0;

    // Pixels FiCo covers in a shot, without any shift. rise: also as high as it flies, with the ball in front
    function measure(s, far, rise) {
        for (const [name, list] of Object.entries(parts)) {
            const k = ramp(s.apart, ORDER[name], ORDER[name] + 0.66);
            for (const g of list) g.position.copy(g.userData.home).addScaledVector(g.userData.away, k);
        }
        root.position.set(0, 0, 0); root.rotation.z = 0;
        root.updateMatrixWorld(true);
        const flat = Math.cos(s.lift) * far;
        camera.clearViewOffset();
        camera.position.set(Math.sin(s.turn) * flat, s.y + Math.sin(s.lift) * far, Math.cos(s.turn) * flat);
        camera.lookAt(0, s.y, 0);
        camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        const b = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
        const add = () => {
            tmp.project(camera);
            const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
            b.l = Math.min(b.l, x); b.r = Math.max(b.r, x); b.t = Math.min(b.t, y); b.b = Math.max(b.b, y);
        };
        for (const { o, outer } of meshes) {
            if (outer && s.alone) continue;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            const { min, max } = o.geometry.boundingBox;
            for (let i = 0; i < 8; i++) for (const up of rise ? [0, 0.95] : [0]) {
                o.localToWorld(tmp.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z));
                tmp.y += up;
                add();
            }
        }
        if (rise) { tmp.set(0, GROUND, 2.6); add(); }
        return b;
    }

    // Phones: in every shot text and FiCo form one group in the middle, and FiCo gets exactly the room the text leaves
    function fitPhone(fit) {
        const top = nav.offsetHeight;
        phone = SHOTS.map(shot => {
            const i = BEATS.indexOf(shot.at === 10 ? 7 : shot.at), end = shot.at === 11, rise = i === BEATS.length - 1;
            const text = end ? 65 : i < 0 ? 0 : beats[i].offsetHeight, gap = end ? 44 : i < 0 ? 0 : i === 1 ? 34 : i ? 16 : 20;
            const width = (w - 8) * (rise ? 0.85 : 1), free = h - top - (i ? 32 : 84); // the opening keeps room for the scroll hint
            const room = Math.max(90, free - text - gap);
            let near = shot.near, b;
            for (let n = 0; n < 6; n++) {
                b = measure(shot, fit * near, rise);
                if (n < 5) near *= Math.max((b.r - b.l) / width, (b.b - b.t) / room);
            }
            const tall = b.b - b.t, start = top + 16 + Math.max(0, (free - text - gap - tall) / 2);
            const middle = start + tall / 2 + (i ? 0 : text + gap);
            if (end) buttonY = start + tall + gap + text / 2;
            else if (i >= 0 && shot.at !== 10) beats[i].style.top = `${Math.round(i ? start + tall + gap : start)}px`;
            return { ...shot, near, shiftX: (b.l + b.r) / 2 / w - 0.5, shiftY: ((b.t + b.b) / 2 - middle) / h, glowY: 0.5 - middle / h };
        });
    }

    // Straight line from the text to the part it describes
    function drawLine(i, name) {
        const rtl = document.documentElement.dir === "rtl", box = pin.getBoundingClientRect(), text = beats[i].getBoundingClientRect();
        const target = parts[name][name === "frame" ? (rtl ? 0 : 1) : 0];
        target.getWorldPosition(tmp).project(camera);
        const x0 = (rtl ? text.left : text.right) - box.left, y0 = text.top - box.top + 60;
        const dx = (tmp.x + 1) / 2 * w - x0, dy = (1 - tmp.y) / 2 * h - y0;
        line.style.transform = `translate(${x0}px, ${y0}px) rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy)})`;
        line.style.opacity = alpha[i];
    }

    renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 0.1), ease = k => 1 - Math.exp(-dt * k);
        const box = page.getBoundingClientRect();
        if (box.bottom < 0) return;
        const goal = clamp01(-box.top / Math.max(1, box.height - host.clientHeight));
        if (first || w !== host.clientWidth || h !== host.clientHeight) {
            w = host.clientWidth; h = host.clientHeight;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            phone = null;
        }
        // The scene runs a little behind the wheel, which hides its steps
        p = first || still ? goal : p + (goal - p) * ease(7);
        time += still ? 0 : dt;

        const narrow = upright.matches, small = narrow || h < 480, side = document.documentElement.dir === "rtl" ? -1 : 1;
        const fit = 3.2 / (Math.tan(Math.PI / 12) * (narrow ? w / h : Math.min(1.25, w / h) * (small ? 0.54 : 0.7)));
        if (narrow && !phone) fitPhone(fit);
        if (!narrow && beats[0].style.top) for (const el of beats) el.style.top = "";
        const f = p * LAST, s = shotAt(f, narrow ? phone : SHOTS);
        // Beside the headline first, in the middle seen from above, then beside the texts
        const finale = ramp(f, 10.1, 10.8);
        const beside = ramp(f, 1.2, 1.75) * (1 - finale);
        const start = ramp(s.open, 0.5, 1), aside = Math.max(beside, start);
        const shiftX = narrow ? s.shiftX : -side * (w / h < 1.4 ? 0.21 : 0.17 + 0.04 * ramp(f, 6.4, 7)) * aside; // more room beside the terminal
        const startY = 0.055 - nav.offsetHeight / 2 / h;
        hint.style.opacity = 1 - ramp(f, 0.08, 0.35);
        const shiftY = narrow ? s.shiftY : finale * 0.09 + mix(startY * start, small ? -nav.offsetHeight / 2 / h : h < 700 ? -0.06 * s.alone : 0, f > 9 ? 1 - finale : beside);
        let part = null;
        prev.copy(root.position);
        pin.style.setProperty("--sky", (1 - ramp(f, 1.1, 1.8)).toFixed(3));
        pin.style.setProperty("--glow", `${narrow ? 0 : (-shiftX * 100).toFixed(1)}%, ${(-(narrow ? s.glowY : shiftY) * 100).toFixed(1)}%`);

        // The flight: take off, see the red ball, follow it, land
        const sec = (f - 7.05) / 2.75 * 21, step = LINES.filter(x => sec >= x).length - 1;
        const flying = f < 6.5 || (sec > 1.6 && sec < 19.4);
        const up = 0.95 * ramp(sec, 2.2, 4.6) * (1 - ramp(sec, 17.4, 20));
        const follow = ramp(sec, 8.6, 10.2) * (1 - ramp(sec, 15.4, 17)), arc = (sec - 8.6) * 0.95;
        const bx = Math.sin(arc) * 1.7 * follow, bz = 2.35 + Math.sin(arc * 2) * 0.35 * follow;
        const seen = ramp(sec, 5.6, 6.4) * (1 - ramp(sec, 18, 18.8));
        ball.visible = seen > 0.001;
        ball.position.set(bx, GROUND + 0.26, bz);
        ball.scale.setScalar(Math.max(0.001, seen));
        root.position.set(bx * (narrow ? 0.25 : 0.6), up + Math.sin(time * 1.5) * 0.05 * rpm, (bz - 2.8) * follow);
        rows.forEach((row, i) => {
            row.classList.toggle("fp-now", i === step && sec < 21);
            row.classList.toggle("fp-later", i > step);
        });

        beats.forEach((el, i) => {
            const at = BEATS[i], end = i === beats.length - 1;
            alpha[i] = (i ? ramp(f, at - 0.5, at - 0.26) : 1) * (end ? 1 : 1 - ramp(f, at + (i ? 0.26 : 0.12), at + 0.5));
            el.style.opacity = alpha[i].toFixed(3);
            if (!still) el.style.transform = `translateY(${((at - (end ? Math.min(f, at) : f)) * (i ? 40 : 160)).toFixed(1)}px)`;
            el.classList.toggle("fp-here", alpha[i] > 0.5);
            if (alpha[i] > 0.01 && el.dataset.part) part = i;
        });

        // The code is done: it makes room and the pre-order button grows into the middle
        terminal.style.opacity = 1 - ramp(f, 10.05, 10.4);
        if (finale > 0) {
            const from = order.getBoundingClientRect(), to = pin.getBoundingClientRect();
            const dx = to.left + w / 2 - from.left - from.width / 2, dy = to.top + (narrow ? buttonY : h * 0.83) - from.top - from.height / 2;
            button.style.translate = `${dx * finale}px ${dy * finale}px`;
            button.style.scale = mix(1, small ? 1.2 : 1.6, finale);
        } else button.style.translate = button.style.scale = "";

        button.style.opacity = small ? finale : 1; // small screens have no room for it beside the code
        button.style.visibility = small && !finale ? "hidden" : "";

        // Lean into the movement
        const vx = still ? 0 : (root.position.x - prev.x) / Math.max(dt, 0.001);
        root.rotation.z += (THREE.MathUtils.clamp(-vx * 0.12, -0.24, 0.24) - root.rotation.z) * ease(4);

        rpm += ((flying && !still ? 1 : 0) - rpm) * ease(2.5);
        for (const x of spinners) x.rotation.y += x.userData.way * rpm * dt * 34;
        m.blur.opacity = 0.16 * ramp(rpm, 0.3, 0.9);
        m.led.emissiveIntensity = flying ? 1.5 : 0.4;

        for (const [name, list] of Object.entries(parts)) {
            const k = ramp(s.apart, ORDER[name], ORDER[name] + 0.66);
            for (const g of list) g.position.copy(g.userData.home).addScaledVector(g.userData.away, k);
        }
        const lit = part === null ? null : beats[part].dataset.part, glow = part === null ? 0 : alpha[part];
        for (const x of meshes) {
            const k = x.name === lit ? glow * (lit === "frame" ? 0.4 : 1) : 0;
            if (x.outer) {
                x.o.visible = s.alone < 0.98;
                x.o.castShadow = s.alone < 0.4;
                x.o.material.transparent = x.clear || s.alone > 0;
                x.o.material.opacity = 1 - s.alone;
            }
            x.o.material.emissive.setRGB(0, 0.3 * k, 0.36 * k);
        }

        // Narrow windows leave less room beside the text
        const room = narrow ? 1 : w / h < 1.4 ? 1 + 0.3 * aside * (1 - s.alone) : 1;
        const far = fit * s.near * room, flat = Math.cos(s.lift) * far;
        camera.position.set(Math.sin(s.turn) * flat, s.y + Math.sin(s.lift) * far, Math.cos(s.turn) * flat);
        camera.lookAt(0, s.y, 0);
        camera.setViewOffset(w, h, shiftX * w, shiftY * h, w, h);
        camera.updateMatrixWorld();
        if (part !== null) drawLine(part, lit); else line.style.opacity = 0;
        renderer.render(scene, camera);
        if (first) { first = false; page.classList.add("fp-live"); }
    });
}
