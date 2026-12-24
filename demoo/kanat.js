/* One bar, cut at the logo's own angle (22.5°), copied 48 times. Folded it is the logo's stem,
   open it is İbn Firnas's wing, turned sixteen times it is an Andalusian star, and FiCo flies out of its middle. */
import { THREE, stage, rotors, clamp01, smooth, ramp, mix, FOV } from "./sahne.js";
import { buildFico } from "/products/fico/model.js";

const TILT = Math.PI / 8, TAN = Math.tan(TILT), LONG = 4;
const COLORS = { kar: 0xf6fafb, acik: 0x42bdb9, koyu: 0x25968f, kursun: 0x38414a, sari: 0xf5b335 };
// Three rows of feathers, sixteen in each. wing: length at the tip and at the arm; star: distance from the middle, length
const ROWS = [
    { wing: [9.6, 5.4], star: [3.05, 3.6], turn: 0, z: 0, tint: i => i === 3 ? "sari" : "kar" },
    { wing: [5.9, 3.5], star: [2.15, 2.45], turn: 0.5, z: 1.15, tint: () => "acik" },
    { wing: [3.3, 2.1], star: [1.5, 1.5], turn: 0, z: 2.1, tint: () => "koyu" }
];
const ARM = 7, WRIST = 0.6; // the first 60% of a row fans out from the wrist, the rest sits along the arm
// Per step: visible height, visible width at least, and where the middle of the figure stands on the stage
const WIDE = [{ h: 14.8, w: 30, x: 0.635, y: 0.74 }, { h: 14.9, w: 31.5, x: 0.72, y: 0.535 }, { h: 14, w: 30.5, x: 0.735, y: 0.535 }];
const TALL = [{ h: 13.6, w: 14, x: 0.32, y: 0.6 }, { h: 14.2, w: 14.2, x: 0.5, y: 0.5 }, { h: 13.4, w: 13.4, x: 0.5, y: 0.5 }];

// Width 1, both ends cut 22.5° off square. The far end carries a morph target, so the length changes and the corners do not.
function bar() {
    const s = new THREE.Shape(), k = TAN / 2, r = 0.17, q = 0.05;
    const c = [[-0.5, k], [0.5, -k], [0.5, LONG - k], [-0.5, LONG + k]];
    c.forEach((p, i) => {
        const R = i % 2 ? r : q, near = o => { const d = Math.hypot(o[0] - p[0], o[1] - p[1]); return [p[0] + (o[0] - p[0]) * R / d, p[1] + (o[1] - p[1]) * R / d]; };
        const from = near(c[(i + 3) % 4]);
        i ? s.lineTo(...from) : s.moveTo(...from);
        s.quadraticCurveTo(...p, ...near(c[(i + 1) % 4]));
    });
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 6 });
    g.translate(0, 0, -0.025);
    const pos = g.attributes.position, move = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > LONG / 2) move[i * 3 + 1] = 1;
    g.morphAttributes.position = [new THREE.BufferAttribute(move, 3)];
    g.morphTargetsRelative = true;
    return g;
}

export function kanat({ host, steps, still, whileVisible }) {
    const { renderer, scene, camera, sun, fit } = stage(host);
    const mats = Object.fromEntries(Object.entries(COLORS).map(([k, color]) => [k, new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.6 })]));
    const group = new THREE.Group(), g = bar(), bars = [];
    scene.add(group);
    ROWS.forEach((row, r) => {
        for (let i = 0; i < 16; i++) {
            const o = new THREE.Mesh(g, mats[row.tint(i)]);
            o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
            group.add(o); bars.push({ o, row, r, i });
        }
    });
    const lead = bars.find(b => b.r === 2 && b.i === 0).o; // the arm: slate in the wing, one of the ring in the star
    lead.material = mats.kursun.clone();

    const model = buildFico(), turn = rotors(model), drone = new THREE.Group();
    drone.add(model.root); scene.add(drone);

    function pose(open, star, iris) {
        for (const { o, row, r, i } of bars) {
            const u = i / 15, late = u * 0.35 + r * 0.05, k = ramp(star, late, late + 0.6), v = smooth(iris), isLead = o === lead;
            const fan = smooth(clamp01(open * 1.45 - u * 0.45)); // opens feather by feather
            const along = clamp01((u - WRIST) / (1 - WRIST));
            const wing = 22.5 + ((u < WRIST ? mix(22.5, 92, Math.pow(u / WRIST, 0.95)) : mix(92, 122, along)) + r * 1.5 - 22.5) * fan;
            const a = mix(isLead ? 22.5 : wing, (i + row.turn) * 22.5, k) * Math.PI / 180;
            const long = isLead ? 3.9 + ARM + 1.5 : mix(row.wing[0], row.wing[1], Math.pow(u, 1.25));
            const len = mix(long, row.star[1], k) * mix(1, 0.84, v);
            const root = mix(0.25, row.star[0], k) + v * 2.35;
            const back = -(isLead ? ARM + 1.5 : ARM * along * fan) * (1 - k);
            o.position.set(Math.sin(a) * root + back * Math.sin(TILT), Math.cos(a) * root + back * Math.cos(TILT), mix(row.z + (15 - i) * 0.066 + (isLead ? 0.12 : 0), row.z * 0.42, k));
            o.rotation.set(0, 0, 0);
            o.rotateZ(-a - v * 0.95);
            o.rotateY(mix(0.12, 0.15, k));
            o.morphTargetInfluences[0] = len - LONG;
            if (isLead) o.material.color.copy(mats.kursun.color).lerp(mats.koyu.color, k);
        }
    }

    const tall = matchMedia("(max-width: 860px)"), seen = { f: -1, open: still ? 1 : 0, px: 0, py: 0 }, aim = { x: 0, y: 0 };
    if (!still && matchMedia("(hover: hover)").matches) addEventListener("pointermove", e => { aim.x = e.clientX / innerWidth - 0.5; aim.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    let time = 0, last = "";

    // 0, 1, 2: the step whose text is in the middle of the screen
    function step() {
        const mid = innerHeight / 2, c = steps.map(el => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; });
        const i = c[1] < mid ? 1 : 0;
        return i + clamp01((mid - c[i]) / (c[i + 1] - c[i]));
    }

    whileVisible(host, dt => {
        const ease = k => 1 - Math.exp(-dt * k), goal = step();
        const resized = fit(), first = seen.f < 0;
        if (still) seen.f = Math.round(goal);
        else {
            seen.f = first ? goal : seen.f + (goal - seen.f) * ease(7); // a little behind the wheel, which hides its steps
            seen.open = first && goal > 0.2 ? 1 : Math.min(1, seen.open + dt / 2.1);
            seen.px += (aim.x - seen.px) * ease(4); seen.py += (aim.y - seen.py) * ease(4);
        }
        const { f, open, px, py } = seen, star = ramp(f, 0.1, 0.9), iris = clamp01((f - 1.12) / 0.76);
        const rtl = document.documentElement.dir === "rtl", key = [f, open, px, py].map(v => v.toFixed(4)).join() + rtl;
        drone.visible = iris > 0.02;
        if (key === last && !resized && (!drone.visible || still)) return; // nothing moved: nothing to draw
        last = key; time += dt;

        const views = tall.matches ? TALL : WIDE, n = Math.min(1, Math.floor(f)), a = views[n], b = views[n + 1], k = smooth(f - n);
        const high = v => Math.max(v.h, v.w / camera.aspect), H = mix(high(a), high(b), k);
        const x = (mix(a.x, b.x, k) - 0.5) * (rtl ? -1 : 1) * H * camera.aspect, y = (0.5 - mix(a.y, b.y, k)) * H;
        camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
        group.position.set(x, y, 0);
        sun.position.x = x + (rtl ? 7 : -7); sun.target.position.x = x; // the shadow area follows the figure
        group.rotation.set(py * 0.09, px * 0.13, 0);
        group.scale.x = rtl ? -1 : 1;
        pose(smooth(open), star, iris);

        const out = smooth(clamp01((iris - 0.12) / 0.88)), hover = Math.sin(time * 1.5) * 0.07 * out;
        drone.scale.setScalar(Math.max(0.001, 1.42 * mix(0.18, 1, out)));
        drone.position.set(x, y + hover, mix(-0.9, 4.2, out));
        drone.rotation.set(0.46 + py * 0.25, (0.67 + Math.sin(time * 0.5) * 0.08 + px * 0.5) * (rtl ? -1 : 1), 0);
        turn(still ? 0 : dt, drone.visible && !still ? 1 : 0);
        renderer.render(scene, camera);
    });
}
