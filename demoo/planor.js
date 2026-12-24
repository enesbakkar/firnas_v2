/* İbn Firnas's glider, built from one shape: the bar of the logo, cut at 22.5°.
   It flies above the landscape picture and follows the scroll and the pointer. */
import { THREE, stage, leaving, clamp01, ramp, mix, TAN, RENK, rtl, tight as tall } from "./sahne.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* A feather: a flat bar along +z, both ends cut at the logo's angle, a little bent and arched. */
function feather(w, len, bend, side) {
    const k = w * TAN / 2 * side, r = w * 0.2, s = new THREE.Shape();
    const c = [[-w / 2, -k], [w / 2, k], [w / 2, len + k], [-w / 2, len - k]];
    c.forEach((p, i) => {
        const near = o => { const d = Math.hypot(o[0] - p[0], o[1] - p[1]); return [p[0] + (o[0] - p[0]) * r / d, p[1] + (o[1] - p[1]) * r / d]; };
        const from = near(c[(i + 3) % 4]);
        i ? s.lineTo(...from) : s.moveTo(...from);
        s.quadraticCurveTo(...p, ...near(c[(i + 1) % 4]));
    });
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 4 });
    g.rotateX(Math.PI / 2); // the shape's y becomes z
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const u = clamp01(p.getZ(i) / len), across = p.getX(i) / w;
        p.setY(i, p.getY(i) - bend * u * u * len - across * across * w * 0.12);
    }
    g.computeVertexNormals();
    return g;
}

function merge(list) { // many feathers, one drawing
    const n = list.reduce((a, g) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const name of ["position", "normal"]) {
        const a = new Float32Array(n * 3); let at = 0;
        for (const g of list) { a.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(a, 3));
    }
    return out;
}
const place = (g, p, turn) => g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(turn), V(1, 1, 1)));

/* One wing, right (side 1) or left (-1), in two parts that move at the wrist. */
function wing(side, mats) {
    const S = V(0.32, 0, 0), E = V(3.1, 0.62, -0.95), W = V(6.1, 0.72, -0.5), T = V(7.7, 0.5, 0.55); // shoulder, elbow, wrist, tip
    const arm = new THREE.CatmullRomCurve3([S, E, W]), hand = new THREE.CatmullRomCurve3([W, V(7.05, 0.66, -0.06), T]);
    const sets = { arm: {}, hand: {} };
    const put = (set, mat, p, yaw, w, len, bend, lift, roll) => (sets[set][mat] ||= []).push(place(feather(w, len, bend, side), V(p.x * side, p.y + lift, p.z), new THREE.Euler(0, yaw * side, roll * side, "YXZ")));
    // three rows: long flight feathers, then two rows that cover their roots
    for (const [mat, n, w, scale, lift, back] of [["gumus", 15, 0.6, 1, 0, 0], ["turkuaz", 14, 0.52, 0.56, 0.11, 0.05], ["koyu", 13, 0.46, 0.31, 0.2, 0.08]]) {
        const m = Math.round(n * 0.72), o = V(0, 0, -back);
        for (let i = 0; i < n; i++) { const u = i / (n - 1); put("arm", mat, arm.getPoint(u).add(o), mix(0.03, 0.2, u), w, mix(2.5, 3.9, Math.pow(u, 1.3)) * scale, 0.05, lift + 0.004 * (n - i), -0.07); }
        for (let i = 0; i <= m; i++) { const u = i / m; put("hand", mat, hand.getPoint(u).add(o), mix(0.2, 1.42, Math.pow(u, 1.12)), w, mix(3.9, 4.9, Math.sin(u * Math.PI * 0.72)) * (scale < 1 ? scale * mix(1, 0.86, u) : 1), 0.045 + 0.03 * u, lift + 0.004 * (m - i), -0.05); }
    }
    const group = new THREE.Group(), outer = new THREE.Group(), hinge = V(W.x * side, W.y, W.z);
    outer.position.copy(hinge); group.add(outer);
    for (const [part, holder, curve] of [["arm", group, arm], ["hand", outer, hand]]) {
        const off = part === "hand" ? hinge.clone().negate() : V(0, 0, 0), line = new THREE.CatmullRomCurve3(curve.getPoints(16).map(p => V(p.x * side, p.y + 0.14, p.z - 0.1)));
        const add = (g, mat, z = 0) => { const o = new THREE.Mesh(g, mats[mat]); o.position.copy(off); o.position.z += z; o.castShadow = o.receiveShadow = mat !== "isik"; holder.add(o); };
        for (const [mat, list] of Object.entries(sets[part])) add(merge(list), mat);
        add(new THREE.TubeGeometry(line, 32, 0.17, 10), "koyu"); // the arm
        add(new THREE.TubeGeometry(line, 32, 0.028, 6), "isik", -0.165); // a line of light on its front edge
    }
    return { group, outer, side };
}

function glider() {
    const metal = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
    const mats = {
        gumus: metal({ color: 0xc9d8dd, metalness: 0.78, roughness: 0.34 }),
        turkuaz: metal({ color: 0x35b5ae, metalness: 0.66, roughness: 0.34 }),
        koyu: metal({ color: 0x4b5f6a, metalness: 0.62, roughness: 0.42 }),
        isik: new THREE.MeshBasicMaterial({ color: RENK.isik, toneMapped: false })
    };
    const root = new THREE.Group(), wings = [wing(1, mats), wing(-1, mats)], tail = [], cover = [];
    const add = (g, mat) => { const o = new THREE.Mesh(g, mats[mat]); o.castShadow = o.receiveShadow = true; root.add(o); return o; };
    for (const w of wings) root.add(w.group);
    add(new THREE.LatheGeometry([[0, -2.6], [0.12, -2.35], [0.26, -1.6], [0.36, -0.5], [0.34, 0.6], [0.2, 2.1], [0.05, 3]].map(p => new THREE.Vector2(...p)), 32).rotateX(Math.PI / 2), "koyu").position.y = 0.05; // body
    for (let i = -4; i <= 4; i++) for (const [list, w, len, y, z] of [[tail, 0.5, 3.1 - Math.abs(i) * 0.12, 0.02, 1.9], [cover, 0.42, 1.35, 0.12, 1.7]])
        list.push(place(feather(w, len, 0.03, i < 0 ? -1 : 1), V(i * 0.05, y - Math.abs(i) * 0.012, z), new THREE.Euler(0, i * 0.135, 0)));
    add(merge(tail), "gumus"); add(merge(cover), "turkuaz");
    return { root, wings };
}

export default function planor(host, { still, whileVisible }) {
    const { renderer, scene, camera, canvas, fit } = stage(host, { fov: 26, shadow: 1, env: { sun: 0.36 } });
    renderer.toneMappingExposure = 0.92; scene.environmentIntensity = 0.95;
    const sun = new THREE.DirectionalLight(0xe4fbff, 2.6), fill = new THREE.DirectionalLight(0x9fdfe9, 1.1);
    sun.position.set(12, 6, -14); fill.position.set(-8, 7, 12); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
    const g = glider(), figure = new THREE.Group(); figure.add(g.root);
    scene.add(sun, sun.target, fill, figure);

    const progress = leaving(host), aim = { x: 0, y: 0 }, now = { x: 0, y: 0, f: -1, open: still ? 1 : 0 };
    if (!still && matchMedia("(hover: hover)").matches) addEventListener("pointermove", e => { aim.x = e.clientX / innerWidth - 0.5; aim.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    let time = 0, drawn = "";
    whileVisible(host, dt => {
        const key = host.clientWidth + "x" + host.clientHeight + document.documentElement.dir;
        if (still && key === drawn) return; // nothing moves: one picture is enough
        drawn = key; fit(); time += still ? 0 : dt;
        const ease = k => still ? 1 : 1 - Math.exp(-dt * k), goal = progress();
        now.f = now.f < 0 ? goal : now.f + (goal - now.f) * ease(8);
        now.open = Math.min(1, now.open + dt / 2.4);
        now.x += (aim.x - now.x) * ease(2.5); now.y += (aim.y - now.y) * ease(2.5);
        const way = rtl(), f = now.f, shut = Math.pow(1 - now.open, 3), a = camera.aspect, t = Math.tan(camera.fov * Math.PI / 360);
        // seen from behind and a little above, as if one flew after it
        const far = Math.max(17, (tall.matches ? 20.6 : mix(31, 35, clamp01((a - 1.3) / 0.8))) / 2 / t / a), H = 2 * far * t, W = H * a;
        camera.position.set(0, 0, far);
        const beat = Math.sin(time * 0.9), slow = Math.sin(time * 0.43 + 1);
        figure.position.set((tall.matches ? 0 : 0.18 * W * way) + slow * 0.12 + f * 4.5 * way, (tall.matches ? 0.215 : 0.12) * H + beat * 0.13 + f * 2.2 - shut * 1.4, -f * 26 - shut * 9);
        figure.rotation.set(0.5 - f * 0.16 + now.y * 0.16 + slow * 0.02, (0.34 - now.x * 0.3) * way, (-0.2 + slow * 0.035 - f * 0.3 - now.x * 0.12) * way, "YXZ");
        for (const w of g.wings) { // spread out at the start, then a slow glide
            w.group.rotation.set(0, shut * 0.75 * w.side, (0.1 + beat * 0.035 - shut * 0.5) * w.side);
            w.outer.rotation.set(0, shut * 1.1 * w.side, (0.09 + Math.sin(time * 0.9 - 0.7) * 0.055 - shut * 0.3) * w.side);
        }
        sun.position.x = 12 * way; sun.target.position.copy(figure.position);
        canvas.style.opacity = still ? 1 : ramp(now.open, 0, 0.18);
        renderer.render(scene, camera);
    });
}
