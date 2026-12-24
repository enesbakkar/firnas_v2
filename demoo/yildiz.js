/* One bar with the logo's cut, copied 48 times. Spread along an arm it is a wing, turned sixteen times it is an Andalusian star. */
import { THREE, stage, walk, glow, clamp01, smooth, ramp, mix, rtl, TAN, TILT, RENK, tight } from "./sahne.js";

const LONG = 4, ARM = 7, WRIST = 0.6; // the first 60% of a row fans out from the wrist, the rest sits along the arm
const ROWS = [ // wing: length at the tip and at the arm; star: distance from the middle, length
    { wing: [9.6, 5.4], star: [3.05, 3.6], turn: 0, z: 0, mat: "gumus" },
    { wing: [5.9, 3.5], star: [2.15, 2.45], turn: 0.5, z: 1.15, mat: "turkuaz" },
    { wing: [3.3, 2.1], star: [1.5, 1.5], turn: 0, z: 2.1, mat: "koyu" }
];

// Width 1, both ends cut 22.5° off square. The far end is a morph target, so the length changes and the corners do not.
function bar() {
    const s = new THREE.Shape(), k = TAN / 2, c = [[-0.5, k], [0.5, -k], [0.5, LONG - k], [-0.5, LONG + k]];
    c.forEach((p, i) => {
        const R = i % 2 ? 0.17 : 0.05, near = o => { const d = Math.hypot(o[0] - p[0], o[1] - p[1]); return [p[0] + (o[0] - p[0]) * R / d, p[1] + (o[1] - p[1]) * R / d]; }, from = near(c[(i + 3) % 4]);
        i ? s.lineTo(...from) : s.moveTo(...from);
        s.quadraticCurveTo(...p, ...near(c[(i + 1) % 4]));
    });
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 6 }), pos = g.attributes.position, move = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > LONG / 2) move[i * 3 + 1] = 1;
    g.morphAttributes.position = [new THREE.BufferAttribute(move, 3)]; g.morphTargetsRelative = true;
    return g;
}

export default function star(host, { still, whileVisible }) {
    const { renderer, scene, camera, size, fit } = stage(host, { fov: 20, shadow: 1, env: { sun: 0.72, glow: 1, ground: "#2c5662" } }), { f } = walk(host);
    renderer.toneMappingExposure = 1; scene.environmentIntensity = 0.85;
    const key = new THREE.DirectionalLight(0xeefcff, 2.8), rim = new THREE.DirectionalLight(0x59dcd6, 2.2); key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.radius = 6;
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); scene.add(key, rim);
    const metal = o => new THREE.MeshStandardMaterial(o), mats = { gumus: metal({ color: 0xc3d3d8, metalness: 0.8, roughness: 0.34 }), turkuaz: metal({ color: 0x35b5ae, metalness: 0.65, roughness: 0.34 }), koyu: metal({ color: 0x1f6f6c, metalness: 0.6, roughness: 0.4 }) };
    const group = new THREE.Group(), g = bar(), bars = [], halo = glow(RENK.petrol, 44, 0.55), core = glow(RENK.isik, 7, 0); halo.position.z = -4; core.position.z = 1.4; scene.add(group, halo); group.add(core);
    ROWS.forEach((row, r) => { for (let i = 0; i < 16; i++) { const o = new THREE.Mesh(g, mats[row.mat]); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.morphTargetInfluences = [0]; group.add(o); bars.push({ o, row, r, i }); } });
    const lead = bars.find(b => b.r === 2 && b.i === 0).o; // the arm of the wing

    function pose(open, k0) {
        for (const { o, row, r, i } of bars) {
            const u = i / 15, late = u * 0.35 + r * 0.05, k = ramp(k0, late, late + 0.6), isLead = o === lead, fan = smooth(clamp01(open * 1.45 - u * 0.45)), along = clamp01((u - WRIST) / (1 - WRIST)); // opens feather by feather
            const wing = 22.5 + ((u < WRIST ? mix(22.5, 92, Math.pow(u / WRIST, 0.95)) : mix(92, 122, along)) + r * 1.5 - 22.5) * fan, a = mix(isLead ? 22.5 : wing, (i + row.turn) * 22.5, k) * Math.PI / 180;
            const len = mix(isLead ? 3.9 + ARM + 1.5 : mix(row.wing[0], row.wing[1], Math.pow(u, 1.25)), row.star[1], k), out = mix(0.25, row.star[0], k), back = -(isLead ? ARM + 1.5 : ARM * along * fan) * (1 - k);
            o.position.set(Math.sin(a) * out + back * Math.sin(TILT), Math.cos(a) * out + back * Math.cos(TILT), mix(row.z + (15 - i) * 0.075 + (isLead ? 0.12 : 0), row.z * 0.42, k));
            o.rotation.set(0, 0, 0); o.rotateZ(-a); o.rotateY(mix(0.12, 0.2, k)); o.morphTargetInfluences[0] = len - LONG;
        }
    }
    const aim = { x: 0, y: 0 }, now = { f: -1, open: still ? 1 : 0, x: 0, y: 0 }; let time = 0;
    if (!still && matchMedia("(hover: hover)").matches) addEventListener("pointermove", e => { aim.x = e.clientX / innerWidth - 0.5; aim.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    whileVisible(host, dt => {
        const ease = k => still ? 1 : 1 - Math.exp(-dt * k), goal = still ? Math.round(f()) : f(), first = now.f < 0; fit();
        now.f = first ? goal : now.f + (goal - now.f) * ease(7); now.open = Math.min(1, now.open + dt / 2.2); now.x += (aim.x - now.x) * ease(3); now.y += (aim.y - now.y) * ease(3); time += still ? 0 : dt;
        const k = ramp(now.f, 0.15, 0.85), side = rtl(), phone = tight.matches, H = Math.max(phone ? 26 : 15.4, (phone ? mix(16.5, 14.4, k) : mix(30, 27, k)) / camera.aspect);
        camera.position.set(0, 0, H / 2 / Math.tan(camera.fov * Math.PI / 360)); camera.setViewOffset(size.w, size.h, phone ? 0 : -mix(0.215, 0.235, k) * size.w * side, phone ? 0.21 * size.h : 0, size.w, size.h);
        pose(smooth(now.open), k);
        group.position.set(0, mix(-1.9, 0, k), 0); group.scale.x = side;
        group.rotation.set(-0.12 * k + now.y * 0.16 + Math.sin(time * 0.5) * 0.02, (0.32 * k + now.x * 0.3 + Math.sin(time * 0.37) * 0.05) * side, k * time * 0.035);
        core.material.opacity = 0.75 * ramp(k, 0.6, 1); key.position.set(7 * side, 10, 14); rim.position.set(-9 * side, -3, 6);
        renderer.render(scene, camera);
    });
}
