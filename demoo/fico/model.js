/* FiCo in daylight: whole beside the headline, taken apart beside the list of its parts. */
import { THREE, stage, rotors, clamp01, smooth, ramp, mix, FOV } from "../sahne.js";
import { buildFico } from "/products/fico/model.js";

const ORDER = { prop: 0, motor: 0.08, lid: 0.1, frame: 0.12, camera: 0.2, sensor: 0.2, ai: 0.22, fc: 0.28, battery: 0.34, body: 0 };
// turn, lift: how the model stands; h: visible height; y: which height of the opened model is in the middle
const WHOLE = { turn: 0.62, lift: 0.44, h: 6.1, y: 0 };
const VIEW = { sensor: { turn: 0.46, lift: -0.5, h: 7.7, y: -0.28 }, frame: { turn: 0.62, lift: 0.72, h: 8.8, y: 0.35 }, ai: { turn: 0.85, lift: 0.5, h: 5.6, y: 1.35 }, fc: { turn: 1.1, lift: 0.5, h: 5.6, y: 1.05 } };
const OWNER = { frame: "frame", body: "frame", lid: "frame", motor: "frame", prop: "frame", sensor: "sensor", camera: "sensor", ai: "ai", fc: "fc", battery: null };
const PAPER = new THREE.Color(0xe9f1f4);

export function viewer({ host, steps, still, whileVisible, choose, chosen }) {
    const { renderer, scene, camera, sun, fit } = stage(host, -3.4);
    const model = buildFico(), { root, parts } = model, turnRotors = rotors(model), body = new THREE.Group();
    body.add(root); scene.add(body);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.shadow.camera.updateProjectionMatrix();

    const meshes = [];
    for (const [name, list] of Object.entries(parts)) for (const g of list) g.traverse(o => {
        if (!o.isMesh) return;
        if (o.material === model.m.blur || o.material === model.m.led) return;
        o.material = o.material.clone();
        meshes.push({ o, name, own: OWNER[name], color: o.material.color.clone(), metal: o.material.metalness, pale: 0 });
    });

    const canvas = renderer.domElement, tall = matchMedia("(max-width: 860px)");
    canvas.style.cursor = "grab"; canvas.style.touchAction = "pan-y";
    let hold = null, drag = 0, dragGoal = 0, last = chosen();
    canvas.addEventListener("pointerdown", e => { hold = { x: e.clientX, from: dragGoal, moved: 0 }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", e => { if (!hold) return; hold.moved = Math.max(hold.moved, Math.abs(e.clientX - hold.x)); dragGoal = hold.from + (e.clientX - hold.x) * 0.009; });
    const ray = new THREE.Raycaster(), spot = new THREE.Vector2();
    const release = e => {
        canvas.style.cursor = "grab";
        if (hold && hold.moved < 5 && e.type === "pointerup" && now.apart > 0.5) { // a tap picks the part under it
            const b = canvas.getBoundingClientRect();
            ray.setFromCamera(spot.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
            const hit = ray.intersectObjects(meshes.map(m => m.o), false)[0], own = hit && meshes.find(m => m.o === hit.object).own;
            if (own) choose(own);
        }
        hold = null;
    };
    canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);

    const now = { f: -1, apart: 0, ...WHOLE, enter: still ? 1 : 0 };
    let time = 0;
    whileVisible(host, dt => {
        const ease = k => still ? 1 : 1 - Math.exp(-dt * k), mid = innerHeight / 2;
        const c = steps.map(el => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; }), goal = clamp01((mid - c[0]) / (c[1] - c[0]));
        const first = now.f < 0; fit();
        now.f = first ? goal : now.f + (goal - now.f) * ease(7);
        now.enter = Math.min(1, now.enter + dt / 1.5);
        const part = chosen(); if (part !== last) { last = part; dragGoal = 0; }
        const k = ramp(now.f, 0.25, 0.9), v = VIEW[part];
        for (const n of ["turn", "lift", "h", "y"]) now[n] += (mix(WHOLE[n], v[n], k) - now[n]) * (first ? 1 : ease(4.5));
        now.apart = k; drag += (dragGoal - drag) * ease(10); time += still ? 0 : dt;

        const rtl = html.dir === "rtl" ? -1 : 1, small = tall.matches, come = 1 - Math.pow(1 - now.enter, 3);
        const near = clamp01((camera.aspect - 1.2) / 0.8); // a narrow window: smaller and further from the text
        const H = Math.max(now.h, (small ? 7.2 : mix(14.8, 12.9, near)) * (now.h / WHOLE.h) / camera.aspect), W = H * camera.aspect;
        const x = small ? 0 : mix(0.262, 0.225, near) * W * rtl;
        camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
        for (const [name, list] of Object.entries(parts)) {
            const a = ramp(k, ORDER[name] * 0.9, ORDER[name] * 0.9 + 0.66);
            for (const g of list) g.position.copy(g.userData.home).addScaledVector(g.userData.away, a);
        }
        body.rotation.set(now.lift, (now.turn + drag + Math.sin(time * 0.5) * 0.06 * (1 - k)) * rtl, 0);
        root.position.y = -now.y * k;
        const hover = Math.sin(time * 1.5) * 0.05 * (1 - k);
        body.position.set(x + (1 - come) * 1.2 * rtl, (small ? 0 : -0.02 * H) + hover - (1 - come) * 2.6, 0);
        body.rotation.z = (1 - come) * -0.35 * rtl;
        sun.position.x = x - 7 * rtl; sun.target.position.x = x; // the shadow falls away from the text

        // everything but the chosen part turns to paper
        for (const m of meshes) {
            m.pale += ((m.own === part ? 0 : k) - m.pale) * ease(6);
            m.o.material.color.copy(m.color).lerp(PAPER, m.pale * 0.93);
            m.o.material.metalness = m.metal * (1 - m.pale);
        }
        turnRotors(still ? 0 : dt, still || k > 0.05 ? 0 : 1);
        renderer.render(scene, camera);
    });
}
const html = document.documentElement;
