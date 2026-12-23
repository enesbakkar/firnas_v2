/* FiCo as a 3D model, built in code from the product photo.
   Axes: +z is the front (camera), +x the side the tops of the FiCo letters point to, y is up. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

const BODY = { w: 1.22, l: 2.55, h: 0.86 };
const MOTORS = [[-1.62, 1.34], [1.62, 1.34], [-1.62, -1.34], [1.62, -1.34]];
const RING = 1.2;

const clamp = THREE.MathUtils.clamp;
const clamp01 = t => clamp(t, 0, 1);

// The fine grain of the printed plastic
function grain() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d"), d = g.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 110 + Math.random() * 60;
        d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.5, 1.5);
    return t;
}

function roundRect(w, l, r) {
    const s = new THREE.Shape(), x = w / 2, y = l / 2;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
    s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    return s;
}

// A flat shape given thickness, lying on y = 0
function slab(shape, h, bevel = 0.02) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 48 });
    g.translate(0, 0, bevel);
    g.rotateX(-Math.PI / 2);
    return g;
}

function bladeGeometry() {
    const L = 0.86, g = new THREE.BoxGeometry(L, 0.022, 1, 28, 1, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const u = clamp01(p.getX(i) / L + 0.5), across = p.getZ(i);
        const chord = 0.1 + 0.2 * Math.sin(Math.PI * Math.pow(u, 0.75)) * (1 - 0.25 * u);
        const tip = Math.sqrt(1 - Math.pow(clamp01((u - 0.86) / 0.14), 2) * 0.96);
        const z = across * chord * tip, turn = 0.62 - 0.42 * u;
        const y = p.getY(i) + 0.05 * (1 - 4 * across * across) * chord;
        p.setXYZ(i, 0.05 + u * L, y * Math.cos(turn) - z * Math.sin(turn), y * Math.sin(turn) + z * Math.cos(turn));
    }
    g.computeVertexNormals();
    return g;
}

export function buildFico() {
    const std = o => new THREE.MeshStandardMaterial(o);
    const m = {
        blue: new THREE.MeshPhysicalMaterial({ color: 0x14509a, roughness: 0.56, clearcoat: 0.18, clearcoatRoughness: 0.55, bumpMap: grain(), bumpScale: 0.35 }),
        copper: std({ color: 0xd08a4e, roughness: 0.26, metalness: 1 }),
        steel: std({ color: 0x9aa3ad, roughness: 0.28, metalness: 1 }),
        black: std({ color: 0x15171b, roughness: 0.42 }),
        glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1722, roughness: 0.04, clearcoat: 1, metalness: 0.3 }),
        board: std({ color: 0x0c5f59, roughness: 0.55 }),
        boardDark: std({ color: 0x12283c, roughness: 0.5 }),
        gold: std({ color: 0xe3bb63, roughness: 0.3, metalness: 1 }),
        battery: std({ color: 0xb9c4ce, roughness: 0.45, metalness: 0.3 }),
        led: std({ color: 0x3f9dff, emissive: 0x2288ff, emissiveIntensity: 0.4 }),
        blur: new THREE.MeshBasicMaterial({ color: 0x10151b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    };
    const root = new THREE.Group(), parts = {};
    // home: place when assembled, away: how far it travels when taken apart
    const part = (name, home, away) => {
        const g = new THREE.Group();
        g.userData = { home: new THREE.Vector3(...home), away: new THREE.Vector3(...away) };
        g.position.copy(g.userData.home);
        root.add(g);
        (parts[name] ||= []).push(g);
        return g;
    };
    const add = (g, geo, mat, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(geo, mat);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        g.add(o);
        return o;
    };
    const cyl = (r, h, top = r) => new THREE.CylinderGeometry(top, r, h, 40);
    const bottom = -BODY.h / 2;

    // Body: hollow walls and a floor
    const body = part("body", [0, bottom, 0], [0, 0, 0]);
    const wall = roundRect(BODY.w, BODY.l, 0.17);
    wall.holes.push(new THREE.Path(roundRect(BODY.w - 0.14, BODY.l - 0.14, 0.12).getPoints(32)));
    add(body, slab(wall, BODY.h - 0.13, 0.015), m.blue);
    add(body, slab(roundRect(BODY.w - 0.1, BODY.l - 0.1, 0.14), 0.06, 0.01), m.blue, 0, 0.01, 0);

    // Lid with the light and the lettering
    const lid = part("lid", [0, BODY.h / 2 - 0.125, 0], [0, 2.15, 0]);
    add(lid, slab(roundRect(BODY.w - 0.07, BODY.l - 0.07, 0.15), 0.13, 0.035), m.blue);
    add(lid, slab(roundRect(0.2, 0.38, 0.099), 0.024, 0.006), m.led, 0, 0.118, -0.88);
    add(lid, slab(roundRect(0.13, 0.31, 0.064), 0.03, 0.006), m.steel, 0, 0.12, -0.88);
    const c = document.createElement("canvas");
    c.width = 768; c.height = 320;
    const pen = c.getContext("2d");
    pen.fillStyle = "#c3cad3";
    pen.font = "600 250px Outfit, Arial, sans-serif";
    pen.textAlign = "center"; pen.textBaseline = "middle";
    pen.fillText("FiCo", 384, 172);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const word = add(lid, new THREE.PlaneGeometry(1.02, 0.425), std({ map, transparent: true, roughness: 0.4, metalness: 0.4 }), 0, 0.134, -0.1);
    word.castShadow = false;
    word.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));

    // Inside. A representative drawing, not the real board layout.
    const chip = (g, w, h, l, mat, x, z) => add(g, new THREE.BoxGeometry(w, h, l), mat, x, 0.03 + h / 2, z);
    const board = (name, home, away, mat) => {
        const g = part(name, home, away);
        add(g, slab(roundRect(0.88, 1.5, 0.06), 0.035, 0.004), mat);
        for (let i = 0; i < 12; i++) for (const s of [-1, 1]) chip(g, 0.05, 0.012, 0.045, m.gold, s * 0.395, (i - 5.5) * 0.112);
        return g;
    };
    const ai = board("ai", [0, 0.13, -0.1], [0, 1.5, 0], m.boardDark);
    chip(ai, 0.42, 0.07, 0.42, m.steel, 0, -0.2);
    chip(ai, 0.3, 0.05, 0.22, m.black, 0, 0.34);
    chip(ai, 0.16, 0.05, 0.12, m.black, 0.2, 0.58);
    const fc = board("fc", [0, -0.03, -0.1], [0, 0.98, 0], m.board);
    chip(fc, 0.26, 0.045, 0.26, m.black, -0.1, 0.28);
    chip(fc, 0.26, 0.045, 0.26, m.black, -0.1, -0.22);
    chip(fc, 0.12, 0.05, 0.2, m.gold, 0.24, 0.05);
    chip(fc, 0.4, 0.08, 0.12, m.battery, 0, -0.62);
    const battery = part("battery", [0, -0.25, -0.1], [0, 0.55, 0]);
    add(battery, slab(roundRect(0.78, 1.55, 0.08), 0.2, 0.03), m.battery);
    add(battery, new THREE.BoxGeometry(0.79, 0.206, 0.3), m.boardDark, 0, 0.1, -0.45);

    // Sensors look down from under the floor
    const sensor = part("sensor", [0, bottom - 0.03, 0.1], [0, -0.85, 0]);
    add(sensor, slab(roundRect(0.62, 0.86, 0.06), 0.045, 0.006), m.board);
    for (const x of [-0.16, 0.16]) {
        add(sensor, cyl(0.12, 0.14), m.steel, x, -0.06, 0.22);
        add(sensor, cyl(0.1, 0.02), m.black, x, -0.135, 0.22);
    }
    add(sensor, new THREE.BoxGeometry(0.2, 0.09, 0.2), m.black, 0, -0.04, -0.18);
    add(sensor, cyl(0.055, 0.03), m.glass, 0, -0.095, -0.18);

    // Camera on the front
    const cam = part("camera", [0.02, -0.03, BODY.l / 2 - 0.02], [0, 0, 1]);
    const disc = (r, h, mat, z, top) => add(cam, cyl(r, h, top).rotateX(Math.PI / 2), mat, 0, 0, z);
    disc(0.25, 0.1, m.steel, 0.01); disc(0.235, 0.12, m.black, 0.03, 0.2); disc(0.15, 0.1, m.black, 0.06);
    const lens = add(cam, new THREE.SphereGeometry(0.155, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2), m.glass, 0, 0, 0.09);
    lens.rotation.x = Math.PI / 2; lens.scale.y = 0.45;

    // Rings with their arms, motors and propellers
    const spinners = [], blade = bladeGeometry();
    for (const [x, z] of MOTORS) {
        const inward = Math.atan2(z, -x); // the open side of the ring faces the body (the shape's y is world -z)
        const out = new THREE.Vector3(x, 0, z).normalize();
        const cage = part("frame", [x, 0, z], [out.x * 0.55, -0.1, out.z * 0.55]);
        const gap = 0.52, s = new THREE.Shape();
        s.absarc(0, 0, RING, inward + gap, inward + Math.PI * 2 - gap, false);
        s.absarc(0, 0, RING - 0.055, inward + Math.PI * 2 - gap, inward + gap, true);
        add(cage, new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 96 }).rotateX(-Math.PI / 2), m.blue, 0, -0.02, 0);
        for (const turn of [-0.95, 0.95]) {
            const a = inward + Math.PI + turn, r = RING / 2 + 0.03;
            add(cage, new THREE.BoxGeometry(RING - 0.12, 0.06, 0.07), m.blue, Math.cos(a) * r, 0.05, -Math.sin(a) * r).rotation.y = a;
        }
        add(cage, cyl(0.155, 0.1), m.blue, 0, 0.05, 0);
        add(cage, cyl(0.155, 0.15), m.blue, 0, -0.5, 0);
        // The arm runs from under the motor to the body's lower edge
        const from = new THREE.Vector3(0, -0.45, 0), to = new THREE.Vector3(-x + Math.sign(x) * 0.56, -0.28, -z + Math.sign(z) * 0.8);
        const arm = add(cage, new THREE.BoxGeometry(0.17, 0.1, from.distanceTo(to)), m.blue);
        arm.position.copy(from).lerp(to, 0.5);
        arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().sub(from).normalize());

        const motor = part("motor", [x, 0, z], [out.x * 0.55, 0.5, out.z * 0.55]);
        add(motor, cyl(0.125, 0.5), m.steel, 0, -0.2, 0);
        add(motor, cyl(0.135, 0.07), m.copper, 0, 0.14, 0);
        add(motor, cyl(0.1, 0.05), m.copper, 0, 0.19, 0);

        const prop = part("prop", [x, 0.27, z], [out.x * 0.55, 1.05, out.z * 0.55]);
        const spin = new THREE.Group();
        spin.rotation.y = x * 2 + z;
        spin.userData.way = x * z > 0 ? 1 : -1;
        prop.add(spin);
        add(spin, cyl(0.075, 0.17, 0.065), m.black);
        for (const half of [0, Math.PI]) add(spin, blade, m.black).rotation.y = half;
        add(prop, new THREE.SphereGeometry(0.066, 24, 16), m.copper, 0, 0.115, 0);
        const haze = new THREE.Mesh(new THREE.CircleGeometry(0.93, 64), m.blur);
        haze.rotation.x = -Math.PI / 2; haze.position.y = 0.02;
        prop.add(haze);
        spinners.push(spin);
    }
    return { root, parts, spinners, m };
}

/** Starts the scene. The canvas moves between hero and stage; labels: [[part, text, side], …]. */
