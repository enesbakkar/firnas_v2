/* Route planning on a sample landscape, 6 km wide. A* looks for the easiest way through the valleys.
   A click sets a new goal, a button puts an obstacle in the way; the numbers below are the real ones of that search. */
import { THREE, stage, fico, glow, rotors, smooth, ramp, mix, clamp01, rtl, TAN, RENK, tight } from "./sahne.js";

const NX = 121, NZ = 85, HX = (NX - 1) / 2, HZ = (NZ - 1) / 2, KM = 0.05;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
function height(x, z) {
    let a = 1, f = 0.034, s = 0, n = 0;
    for (let o = 0; o < 5; o++, a *= 0.47, f *= 2.07) { const r = 1 - Math.abs(noise(x * f + o * 17 + 40, z * f - o * 9 + 61) * 2 - 1); s += r * r * a; n += a; }
    return 25 * Math.pow(s / n, 2.3);
}

const node = (x, z) => Math.round(clamp01((z + HZ) / (NZ - 1)) * (NZ - 1)) * NX + Math.round(clamp01((x + HX) / (NX - 1)) * (NX - 1));
const px = n => n % NX - HX, pz = n => Math.floor(n / NX) - HZ;
const toll = new Float32Array(NX * NZ).map((_, n) => 1 + Math.pow(height(px(n), pz(n)) / 4.5, 2)); // a step over high ground costs more

export function search(from, to, blocked) {
    const N = NX * NZ, cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = [], seen = [];
    const guess = n => Math.hypot(px(n) - px(to), pz(n) - pz(to));
    const push = (f, n) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
        const top = heap[0], end = heap.pop();
        if (heap.length) { heap[0] = end; for (let i = 0, c; (c = 2 * i + 1) < heap.length; i = c) { if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; } }
        return top[1];
    };
    cost[from] = 0; push(guess(from), from);
    while (heap.length) {
        const n = pop(); if (done[n]) continue;
        done[n] = 1; seen.push(n); if (n === to) break;
        const x = n % NX, z = Math.floor(n / NX);
        for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) {
            const a = x + dx, b = z + dz, m = b * NX + a;
            if (a < 0 || b < 0 || a >= NX || b >= NZ || done[m] || blocked[m]) continue;
            const c = cost[n] + Math.hypot(dx, dz) * toll[m];
            if (c < cost[m]) { cost[m] = c; prev[m] = n; push(c + guess(m), m); }
        }
    }
    if (!done[to]) return null;
    const path = []; for (let n = to; n >= 0; n = prev[n]) path.unshift(n);
    return { path, seen };
}

export default function land(host, { still, whileVisible }) {
    const { renderer, scene, camera, canvas, size, fit } = stage(host, { fov: 27, far: 500, env: { sun: 0.7 } }), root = host.closest("section");
    scene.environmentIntensity = 0.8;
    const sun = new THREE.DirectionalLight(0xe9fbff, 2.6); sun.position.set(40, 60, -30); scene.add(sun);

    const g = new THREE.PlaneGeometry(NX - 1, NZ - 1, 260, 184).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, uniforms: { sun: { value: new THREE.Vector3(0.62, 0.6, -0.5).normalize() }, size2: { value: new THREE.Vector2(HX, HZ) } },
        vertexShader: "varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: `varying vec3 vP, vN; uniform vec3 sun; uniform vec2 size2;
            float line(float v, float w){ return 1. - smoothstep(0., fwidth(v) * w, abs(fract(v - .5) - .5)); }
            void main(){
                vec3 n = normalize(vN); float h = vP.y, light = max(dot(n, sun), 0.);
                vec3 c = mix(vec3(.011, .034, .045), vec3(.035, .1, .122), smoothstep(0., 12., h)) * (.55 + .5 * n.y + light * 2.1);
                c += vec3(.5, .72, .76) * smoothstep(7., 17., h) * light * .34;
                c += vec3(.03, .34, .33) * (line(h / 1.05, 1.1) * .5 + line(h / 5.25, 1.7) * .9) * (.45 + light);
                vec2 e = abs(vP.xz) / size2; float edge = 1. - smoothstep(.72, 1., max(e.x, e.y));
                gl_FragColor = vec4(c, edge);
                #include <colorspace_fragment>
            }`
    }));
    scene.add(ground);

    /* The nodes the search looked at, in their order */
    const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { head: { value: 0 }, fade: { value: 1 }, px: { value: 1 } },
        vertexShader: "attribute float order; uniform float head, px; varying float a; void main(){ a = step(order, head) * (.35 + .65 * exp((order - head) * .004)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 900. * px / gl_Position.w; }",
        fragmentShader: "uniform float fade; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.15, .62, .6, a * fade * (1. - smoothstep(.2, .5, d))); }"
    }));
    dots.frustumCulled = false; scene.add(dots);

    const bright = new THREE.MeshBasicMaterial({ color: RENK.isik, toneMapped: false }), soft = new THREE.MeshBasicMaterial({ color: RENK.turkuaz, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Mesh(new THREE.BufferGeometry(), bright), halo = new THREE.Mesh(new THREE.BufferGeometry(), soft);
    line.frustumCulled = halo.frustumCulled = false; scene.add(line, halo);
    const goal = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 8, 64).rotateX(Math.PI / 2), bright), beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 13, 8), bright), spot = glow(RENK.isik, 17, 0.9);
    beam.position.y = 6.5; spot.position.y = 0.6; goal.add(ring, beam, spot); scene.add(goal);

    const model = fico(), turn = rotors(model), drone = new THREE.Group(); model.root.scale.setScalar(1.7); drone.add(model.root); scene.add(drone);
    const aura = glow(RENK.turkuaz, 19, 0.5); drone.add(aura);

    /* Obstacles: the logo's bar as a tower */
    const towers = [], blocked = new Uint8Array(NX * NZ), LONG = 11, WIDE = 4.6;
    const shape = new THREE.Shape([[-WIDE / 2 - LONG / 2 * TAN, -LONG / 2], [WIDE / 2 - LONG / 2 * TAN, -LONG / 2], [WIDE / 2 + LONG / 2 * TAN, LONG / 2], [-WIDE / 2 + LONG / 2 * TAN, LONG / 2]].map(v => new THREE.Vector2(...v)));
    const block = new THREE.ExtrudeGeometry(shape, { depth: 13, bevelEnabled: false }).rotateX(-Math.PI / 2), frame = new THREE.EdgesGeometry(block);
    const steel = new THREE.MeshBasicMaterial({ color: RENK.turkuaz, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), wire = new THREE.LineBasicMaterial({ color: RENK.isik, toneMapped: false });
    function mark() {
        blocked.fill(0);
        for (const o of towers) for (let n = 0; n < NX * NZ; n++) { const z = -(pz(n) - o.position.z), x = px(n) - o.position.x - z * TAN; if (Math.abs(z) < LONG / 2 + 2.4 && Math.abs(x) < WIDE / 2 + 2.6) blocked[n] = 1; }
    }
    function tower(x, z) {
        const o = new THREE.Group(); o.add(new THREE.Mesh(block, steel), new THREE.LineSegments(frame, wire));
        o.position.set(x, Math.min(height(x, z), height(x + 4, z), height(x - 4, z), height(x, z + 4), height(x, z - 4)) - 1, z); o.userData.age = still ? 1 : 0;
        towers.push(o); scene.add(o);
        if (towers.length > 6) scene.remove(towers.shift());
        mark();
    }

    const show = root.querySelectorAll("[data-o]"), num = (n, d = 0, unit) => n.toLocaleString({ ar: "ar-u-nu-latn" }[document.documentElement.lang] || document.documentElement.lang, { minimumFractionDigits: d, maximumFractionDigits: d, ...(unit && { style: "unit", unit }) });
    const read = { yol: 0, nokta: 0, sure: 0 };
    const tell = () => { for (const el of show) el.textContent = { yol: num(read.yol, 1, "kilometer"), nokta: num(read.nokta), sure: num(read.sure, 1, "millisecond") }[el.dataset.o]; };

    const air = (x, z) => Math.max(height(x, z), height(x + 1.6, z), height(x - 1.6, z), height(x, z + 1.6), height(x, z - 1.6)) + 2.6;
    let curve = null, long = 1, gone = 0, age = 0, rest = 0, at = new THREE.Vector3(-33, 0, 15), seen = 0;
    const nearest = n => { if (!blocked[n]) return n; let best = n, d = Infinity; for (let m = 0; m < NX * NZ; m++) if (!blocked[m]) { const e = Math.hypot(px(m) - px(n), pz(m) - pz(n)); if (e < d) { d = e; best = m; } } return best; };
    function plan(x, z) {
        const from = nearest(node(at.x, at.z)), to = nearest(node(clamp01((x / HX + 0.7) / 1.4) * 1.4 * HX - 0.7 * HX, clamp01((z / HZ + 0.82) / 1.64) * 1.64 * HZ - 0.82 * HZ));
        const start = performance.now(), found = from !== to && search(from, to, blocked), time = performance.now() - start;
        if (!found) return false;
        const { path } = found, pts = path.filter((_, i) => i % 5 === 0 || i === path.length - 1).map(n => new THREE.Vector3(px(n), 0, pz(n)));
        pts[0].set(at.x, 0, at.z); if (pts.length < 3) pts.splice(1, 0, pts[0].clone().lerp(pts.at(-1), 0.5));
        const flat = new THREE.CatmullRomCurve3(pts, false, "centripetal").getSpacedPoints(Math.max(24, path.length));
        const ys = flat.map(v => air(v.x, v.z)); if (at.y) ys[0] = at.y; ys[ys.length - 1] = height(flat.at(-1).x, flat.at(-1).z) + 2;
        for (let k = 0; k < 5; k++) for (let i = 1; i < ys.length - 1; i++) ys[i] = Math.max(air(flat[i].x, flat[i].z) - 0.9, (ys[i - 1] + ys[i] + ys[i + 1]) / 3);
        curve = new THREE.CatmullRomCurve3(flat.map((v, i) => v.setY(ys[i]))); curve.arcLengthDivisions = 400; long = curve.getLength();
        line.geometry.dispose(); halo.geometry.dispose();
        line.geometry = new THREE.TubeGeometry(curve, 300, 0.17, 6); halo.geometry = new THREE.TubeGeometry(curve, 300, 0.62, 8);
        const where = new Float32Array(found.seen.length * 3); found.seen.forEach((n, i) => where.set([px(n), height(px(n), pz(n)) + 0.25, pz(n)], i * 3));
        dots.geometry.dispose(); dots.geometry = new THREE.BufferGeometry(); dots.geometry.setAttribute("position", new THREE.BufferAttribute(where, 3)); dots.geometry.setAttribute("order", new THREE.BufferAttribute(new Float32Array(found.seen.length).map((_, i) => i), 1));
        goal.position.set(px(to), height(px(to), pz(to)), pz(to));
        gone = 0; rest = 0; age = still ? 9 : 0; seen = found.seen.length;
        Object.assign(read, { yol: long * KM, nokta: seen, sure: time }); tell();
        return true;
    }
    const wander = () => { for (let i = 0; i < 40; i++) { const x = (Math.random() * 1.6 - 0.8) * HX, z = (Math.random() * 1.5 - 0.75) * HZ; if (Math.hypot(x - at.x, z - at.z) > 55 && height(x, z) < 6 && plan(x, z)) return; } };
    tower(-12, 6); tower(20, -8); at.y = air(at.x, at.z); plan(35, -13);

    const ray = new THREE.Raycaster(), spot2 = new THREE.Vector2(); let drawn = "";
    canvas.style.cursor = "crosshair";
    canvas.addEventListener("click", e => {
        const b = canvas.getBoundingClientRect(); ray.setFromCamera(spot2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
        const hit = ray.intersectObject(ground)[0]; if (hit) plan(hit.point.x, hit.point.z); drawn = "";
    });
    root.querySelector("[data-hedef]").addEventListener("click", () => { wander(); drawn = ""; });
    root.querySelector("[data-engel]").addEventListener("click", () => { // on the way that is still ahead
        const v = curve.getPointAt(clamp01(gone / long + Math.max(0.3 * (1 - gone / long), Math.min(12 / long, 0.5))));
        tower(v.x, v.z); const g2 = goal.position; plan(g2.x, g2.z); drawn = "";
    });
    addEventListener("dil", () => { tell(); drawn = ""; });

    let time = 0; const tangent = new THREE.Vector3();
    whileVisible(host, dt => {
        const key = host.clientWidth + "x" + host.clientHeight + document.documentElement.dir; fit();
        if (still && key === drawn) return; drawn = key;
        if (!still) { time += dt; age += dt; }
        dots.material.uniforms.px.value = renderer.getPixelRatio() * size.h / 900;
        dots.material.uniforms.head.value = seen * ramp(age, 0, 0.9); dots.material.uniforms.fade.value = still ? 0.35 : 1 - ramp(age, 1.1, 2.2);
        if (!still && age > 0.9) gone = Math.min(long, gone + dt * 8.5 * ramp(age, 0.9, 1.8));
        const u = gone / long, one = 300 * 36, from = Math.floor(300 * u), upto = Math.floor(300 * ramp(age, 0.6, 1.3));
        line.geometry.setDrawRange(from * 36, Math.max(0, upto - from) * 36); halo.geometry.setDrawRange(from * 48, Math.max(0, upto - from) * 48);
        curve.getPointAt(u, at); curve.getTangentAt(Math.min(0.999, u), tangent);
        drone.position.copy(at); drone.position.y += Math.sin(time * 2) * 0.12;
        const want = Math.atan2(tangent.x, tangent.z), d = Math.atan2(Math.sin(want - drone.rotation.y), Math.cos(want - drone.rotation.y)), k = still ? 1 : 1 - Math.exp(-dt * 4);
        drone.rotation.order = "YXZ"; drone.rotation.y += d * k; drone.rotation.z += (clamp01(Math.abs(d) * 1.4) * -Math.sign(d) * 0.5 - drone.rotation.z) * k; drone.rotation.x += ((u < 1 ? 0.2 : 0) - drone.rotation.x) * k;
        turn(still ? 1 : dt, 1);
        for (const o of towers) { o.userData.age = Math.min(1, o.userData.age + dt * 1.6); o.scale.y = Math.max(0.01, 1 - Math.pow(1 - o.userData.age, 3)); }
        ring.scale.setScalar(1 + 0.1 * Math.sin(time * 3)); goal.visible = age > 0.5;
        if (!still && gone >= long && (rest += dt) > 1.8) wander();

        const side = rtl(), phone = tight.matches, a = (0.36 + Math.sin(time * 0.09) * 0.16) * side, up = phone ? 0.86 : 0.66, far = (phone ? 108 : Math.max(156, 236 / camera.aspect));
        camera.position.set(Math.sin(a) * Math.cos(up) * far, Math.sin(up) * far, Math.cos(a) * Math.cos(up) * far);
        const look = phone ? [at.x * 0.55, 2, at.z * 0.4] : [0, 0, 2]; camera.position.x += look[0]; camera.position.z += look[2]; camera.lookAt(...look);
        camera.setViewOffset(size.w, size.h, phone ? 0 : -0.125 * size.w * side, phone ? 0 : 0.01 * size.h, size.w, size.h);
        renderer.render(scene, camera);
    });
}
