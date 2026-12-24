/* The three abilities of the concept as light: stations sense together, the dome decides, sealed messages travel between them. */
import { THREE, walk, glow, clamp01, ramp, mix, rtl, RENK, tight } from "./sahne.js";
import { hall } from "./salon.js";

export default function dome(host, { still, whileVisible }) {
    const { renderer, scene, camera, size, fit, light, lit, ground } = hall(host, { fov: 30, floor: 0 }), { f } = walk(host), R = 5.4;
    ground.material.uniforms.pool.value.set(0, 0, 11, 1.5);
    const ball = new THREE.IcosahedronGeometry(R, 5), p = ball.attributes.position, tri = [], lines = [], when = [], ends = new Set(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
        const c = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i + k)); if (Math.min(...c.map(q => q.y)) < -0.35) continue;
        const mid = c[0].clone().add(c[1]).add(c[2]).divideScalar(3), at = Math.acos(clamp01(mid.y / R)) / (Math.PI / 2);
        for (const q of c) { q.y = Math.max(0, q.y); tri.push(q.x, q.y, q.z); when.push(at); }
        for (let k = 0; k < 3; k++) { const a = c[k], b = c[(k + 1) % 3], id = [a, b].map(q => q.toArray().map(n => n.toFixed(2)).join()).sort().join("|"); if (!ends.has(id)) { ends.add(id); lines.push(...a.toArray(), ...b.toArray()); } }
    }
    const web = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: RENK.isik, transparent: true, opacity: 0.5, toneMapped: false }));
    const skin = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)).setAttribute("when", new THREE.Float32BufferAttribute(when, 1)), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } },
        vertexShader: "attribute float when; varying float w, rim; void main(){ w = when; vec4 m = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normalize(position)); rim = pow(1. - abs(dot(n, normalize(m.xyz))), 2.4); gl_Position = projectionMatrix * m; }",
        fragmentShader: "uniform float k, t; varying float w, rim; void main(){ float wave = exp(-pow((fract(t * .22) * 1.5 - w) * 7., 2.)); gl_FragColor = vec4(.14, .62, .6, .035 + rim * .3 + k * (.05 + wave * .34)); }"
    }));
    scene.add(web, skin); const heart = glow(RENK.isik, 9, 0.35); heart.position.y = 1.4; scene.add(heart);

    // stations: the logo's bar, standing around the dome
    const N = 7, FAR = 9.6, steel = new THREE.MeshStandardMaterial({ color: 0x4d7480, metalness: 0.45, roughness: 0.42 }), glowing = new THREE.MeshBasicMaterial({ color: RENK.isik, toneMapped: false });
    const mast = new THREE.BoxGeometry(0.42, 2.6, 0.42).translate(0, 1.3, 0), q = mast.attributes.position; for (let i = 0; i < q.count; i++) q.setX(i, q.getX(i) + (q.getY(i) - 1.3) * 0.41421); mast.computeVertexNormals();
    const stations = Array.from({ length: N }, (_, i) => {
        const a = i / N * Math.PI * 2 + 0.3, at = new THREE.Vector3(Math.cos(a) * FAR, 0, Math.sin(a) * FAR), m = new THREE.Mesh(mast, steel), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), glowing), shine = glow(RENK.isik, 1.7, 0.8), top = at.clone().add(v.set(0.54, 2.75, 0));
        m.position.copy(at); m.castShadow = true; lamp.position.copy(top); shine.position.copy(top); scene.add(m, lamp, shine);
        const rings = [0, 1, 2].map(() => { const o = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RENK.isik, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); o.position.copy(at).setY(0.03 + i * 0.002); scene.add(o); return o; });
        const end = v.set(Math.cos(a) * R * 0.52, R * 0.855, Math.sin(a) * R * 0.52).clone(), arc = new THREE.QuadraticBezierCurve3(top, top.clone().lerp(end, 0.5).setY(R * 1.34), end), wire = new THREE.Mesh(new THREE.TubeGeometry(arc, 48, 0.022, 6), new THREE.MeshBasicMaterial({ color: RENK.turkuaz, transparent: true, opacity: 0, toneMapped: false }));
        const packs = [0, 1, 2].map(() => { const s = glow(RENK.isik, 0.85, 0); scene.add(s); return s; }); scene.add(wire);
        return { shine, rings, arc, wire, packs, i };
    });

    const now = { f: -1 }; let time = still ? 2.4 : 0, drawn = "";
    whileVisible(host, dt => {
        const goal = still ? Math.round(f()) : f(), key = [host.clientWidth, host.clientHeight, goal, document.documentElement.dir].join(); fit();
        if (still && key === drawn) return; drawn = key; if (!still) time += dt;
        now.f = now.f < 0 || still ? goal : now.f + (goal - now.f) * (1 - Math.exp(-dt * 6));
        const on = n => ramp(1 - Math.abs(now.f - n), 0.25, 0.85), sense = on(0), decide = on(1), talk = on(2);
        skin.material.uniforms.k.value = decide; skin.material.uniforms.t.value = time; web.material.opacity = 0.42 + 0.4 * decide; heart.material.opacity = 0.3 + 0.35 * decide + 0.06 * Math.sin(time * 2);
        for (const s of stations) {
            s.shine.material.opacity = 0.55 + 0.35 * Math.sin(time * 2 + s.i);
            s.rings.forEach((o, n) => { const u = (time * 0.2 + n / 3 + s.i * 0.05) % 1; o.scale.setScalar(0.6 + u * 7.2); o.material.opacity = sense * 0.75 * (1 - u) * Math.min(1, u * 8); });
            s.wire.material.opacity = 0.8 * talk;
            s.packs.forEach((o, n) => { const u = (time * 0.24 + n / 3 + s.i * 0.13) % 1; s.arc.getPoint((s.i + n) % 2 ? u : 1 - u, o.position); o.material.opacity = talk * Math.min(1, u * 8, (1 - u) * 8); });
        }
        const side = rtl(), phone = tight.matches, a = (0.3 + now.f * 0.42 + time * 0.03) * side, up = mix(0.42, 0.24, clamp01(now.f / 2)), far = (phone ? Math.max(38, 21.2 / camera.aspect) : Math.max(33, 54 / camera.aspect)) - 3 * decide;
        camera.position.set(Math.sin(a) * Math.cos(up) * far, 2 + Math.sin(up) * far, Math.cos(a) * Math.cos(up) * far); camera.lookAt(0, 1.9, 0);
        camera.setViewOffset(size.w, size.h, phone ? 0 : -0.215 * size.w * side, phone ? 0.2 * size.h : 0, size.w, size.h);
        light(v.set(0, 1, 0), side); lit(); renderer.render(scene, camera);
    });
}
