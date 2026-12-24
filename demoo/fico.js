/* FiCo, whole beside the headline. While one scrolls it comes apart, and each step lights the parts its text is about. */
import { THREE, stage, fico, walk, glow, rotors, clamp01, ramp, mix, rtl, RENK, tight } from "./sahne.js";

const ORDER = { prop: 0, motor: 0.08, lid: 0.1, frame: 0.12, camera: 0.2, sensor: 0.2, ai: 0.22, fc: 0.28, battery: 0.34, body: 0 };
const OWNER = { frame: "frame", body: "frame", lid: "frame", motor: "frame", prop: "frame", sensor: "sensor", camera: "sensor", ai: "ai", fc: "fc", battery: "" };
// turn, lift: how the model stands; h: visible height; y: which height of the opened model is in the middle
const VIEW = { whole: { turn: 0.62, lift: 0.4, h: 6.7, y: 0, open: 0 }, sensor: { turn: 0.46, lift: -0.42, h: 8.4, y: -0.28, open: 1 }, frame: { turn: 0.62, lift: 0.62, h: 9.6, y: 0.35, open: 1 }, ai: { turn: 0.85, lift: 0.5, h: 6.4, y: 1.35, open: 1 }, fc: { turn: 1.1, lift: 0.5, h: 6.4, y: 1.05, open: 1 } };
const SHADE = new THREE.Color(0x10262f), PALE = new THREE.Color(0xc9f4f1);

export default function model(host, { still, whileVisible }) {
    const { renderer, scene, camera, canvas, size, fit } = stage(host, { fov: 26, shadow: 1, env: { sun: 0.66, glow: 1, ground: "#27505c" } }), { steps, f } = walk(host);
    renderer.toneMappingExposure = 1.1; scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xf0fbff, 3), rim = new THREE.DirectionalLight(0x59dcd6, 3.6), fill = new THREE.DirectionalLight(0x9fd6df, 0.7);
    key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
    scene.add(key, key.target, rim, rim.target, fill);
    const it = fico(), { root, parts } = it, spin = rotors(it), body = new THREE.Group(), halo = glow(RENK.petrol, 21, 0.5); body.add(root); scene.add(body, halo);

    const meshes = [];
    for (const [name, list] of Object.entries(parts)) for (const g of list) g.traverse(o => {
        if (!o.isMesh || o.material === it.m.blur || o.material === it.m.led) return;
        o.material = o.material.clone(); o.castShadow = o.receiveShadow = true;
        meshes.push({ o, own: OWNER[name], color: o.material.color.clone(), metal: o.material.metalness, dim: 0, lit: 0 }); if (OWNER[name] !== "frame") o.material.emissive.set(0x1fb5ae);
    });

    let hold = null, drag = 0, dragGoal = 0; // it can be turned by hand
    canvas.style.cursor = "grab"; canvas.style.touchAction = "pan-y";
    canvas.addEventListener("pointerdown", e => { hold = { x: e.clientX, from: dragGoal }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", e => { if (hold) dragGoal = hold.from + (e.clientX - hold.x) * 0.009; });
    for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { hold = null; canvas.style.cursor = "grab"; });

    const now = { f: -1, ...VIEW.whole, come: still ? 1 : 0 };
    let time = 0, last = 0;
    whileVisible(host, dt => {
        const ease = k => still ? 1 : 1 - Math.exp(-dt * k), first = now.f < 0, goal = still ? Math.round(f()) : f(); fit();
        now.f = first ? goal : now.f + (goal - now.f) * ease(7); now.come = Math.min(1, now.come + dt / 1.6); time += still ? 0 : dt;
        const i = Math.min(steps.length - 2, Math.floor(now.f)), k = ramp(now.f - i, 0.18, 0.82), a = VIEW[steps[i].dataset.part || "whole"], b = VIEW[steps[i + 1].dataset.part || "whole"], near = Math.round(now.f), part = steps[near].dataset.part;
        if (near !== last) { last = near; dragGoal = 0; }
        for (const n of ["turn", "lift", "h", "y", "open"]) now[n] = mix(a[n], b[n], k);
        drag += (dragGoal - drag) * ease(10);

        const side = rtl(), phone = tight.matches, come = 1 - Math.pow(1 - now.come, 3), open = now.open, H = Math.max(now.h * (phone ? 1.5 : 1), (phone ? 7.4 : 13.4) * now.h / VIEW.whole.h / camera.aspect), dist = H / 2 / Math.tan(camera.fov * Math.PI / 360);
        camera.position.set(0, 0, dist); camera.setViewOffset(size.w, size.h, phone ? 0 : -0.225 * size.w * side, phone ? 0.2 * size.h : 0, size.w, size.h);
        for (const [name, list] of Object.entries(parts)) { const o = ramp(open, ORDER[name] * 0.9, ORDER[name] * 0.9 + 0.66); for (const g of list) g.position.copy(g.userData.home).addScaledVector(g.userData.away, o); }
        body.rotation.set(now.lift, (now.turn + drag + Math.sin(time * 0.5) * 0.09 * (1 - open)) * side, (1 - come) * -0.35 * side);
        root.position.y = -now.y * open;
        body.position.set((1 - come) * 1.6 * side, Math.sin(time * 1.5) * 0.06 * (1 - open) - (1 - come) * 2.8, 0);
        key.position.set(5 * side, 9, 9); rim.position.set(6 * side, 1.5, -9); fill.position.set(-8 * side, -1, 7);
        halo.position.set(1.4 * side, 0.4, -7); halo.scale.setScalar(H * 3.1);
        for (const m of meshes) { // what the text is not about steps back into the dark
            m.dim += ((part && m.own !== part ? open : 0) - m.dim) * ease(6);
            m.o.material.color.copy(m.color).lerp(SHADE, m.dim * 0.94); m.o.material.metalness = m.metal * (1 - m.dim); m.o.material.envMapIntensity = 1.4 - m.dim;
            m.lit += ((part && m.own === part && part !== "frame" ? open : 0) - m.lit) * ease(5); if (m.lit > 0.001 || m.was) { m.o.material.color.lerp(PALE, m.lit * 0.5); m.o.material.emissiveIntensity = m.lit * (0.42 + 0.1 * Math.sin(time * 3)); m.was = m.lit > 0.001; } else if (m.own !== "frame") m.o.material.emissiveIntensity = 0;
        }
        spin(still ? 0 : dt, still || open > 0.05 ? 0 : 1);
        renderer.render(scene, camera);
    });
}
