/* What a camera sees and what the software makes of it, on the two sides of the logo's line.
   Every box is measured from the scene, the speed is that of the body one follows. */
import { THREE, fico, rotors, clamp01, rtl, TAN, RENK, small, tight } from "./sahne.js";
import { hall } from "./salon.js";

const FLOOR = 0, SINIF = { top: 0xff7d6b, kutu: 0x42bdb9, dron: 0xd9f3f5 };

export default function vision(host, { still, whileVisible, t }) {
    const { renderer, scene, camera, canvas, size, fit, ground, light } = hall(host, { fov: 30, floor: FLOOR }), root = host.closest("section");
    renderer.autoClear = false;
    const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false, ...o });
    const seenAs = Object.fromEntries(Object.entries(SINIF).map(([k, c]) => [k, new THREE.ShaderMaterial({ // class colour, darker where the surface turns away
        uniforms: { c: { value: new THREE.Color(c) } }, vertexShader: "varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: "uniform vec3 c; varying vec3 n; void main(){ gl_FragColor = vec4(c * (.34 + .5 * abs(n.z)), 1.);\n#include <colorspace_fragment>\n}"
    })]));
    const things = [];
    function hull(object) { // the outermost points of a body in many directions: enough to measure its box in the picture
        object.updateMatrixWorld(true); const pts = [], out = new Set(), inv = object.matrixWorld.clone().invert(), m = new THREE.Matrix4();
        object.traverse(o => { if (!o.isMesh || o.material.transparent) return; m.multiplyMatrices(inv, o.matrixWorld); const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) pts.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m)); });
        for (let i = 0; i < 90; i++) { const y = 1 - 2 * (i + 0.5) / 90, k = Math.sqrt(1 - y * y), f = i * 2.39996, x = k * Math.cos(f), z = k * Math.sin(f); let best, far = -1e9; for (const p of pts) { const d = p.x * x + p.y * y + p.z * z; if (d > far) { far = d; best = p; } } out.add(best); }
        return [...out];
    }
    function thing(kind, object, move, r) {
        const meshes = []; object.traverse(o => { if (o.isMesh) { o.castShadow = true; meshes.push([o, o.material]); } });
        things.push({ kind, object, move, r, meshes, hull: hull(object), at: new THREE.Vector3(), old: new THREE.Vector3(), speed: 0, el: Object.assign(document.createElement("i"), { className: "bulunan", innerHTML: "<b></b>" }) });
        scene.add(object);
    }
    const ball = (c, r) => { // two colours, so that one sees it roll
        const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.42 }), w = new THREE.MeshStandardMaterial({ color: 0xe8f0f1, roughness: 0.5 });
        g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m), new THREE.Mesh(new THREE.TorusGeometry(r * 0.985, r * 0.07, 12, 64), w)); return g;
    };
    const crate = (s, c) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.15 }), e = new THREE.MeshStandardMaterial({ color: 0x9fb2b8, roughness: 0.4, metalness: 0.5 }); g.add(new THREE.Mesh(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94), m)); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const r of [[0, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(s * 0.09, s, s * 0.09), e); o.rotation.set(...r); const k = s * 0.455; r[2] ? o.position.set(0, a * k, b * k) : r[0] ? o.position.set(a * k, b * k, 0) : o.position.set(a * k, 0, b * k); g.add(o); } return g; };
    const path = (x, z, a, b, u, v, p) => s => [x + a * Math.sin(s * u + p), z + b * Math.cos(s * v + p * 1.7)];
    thing("top", ball(0xd2463d, 0.95), path(1.6, 2.2, 4.4, 2.6, 0.31, 0.43, 0.4), 0.95);
    thing("top", ball(0x2a8f8a, 0.72), path(0.4, -3.4, 4.2, 2.2, 0.27, 0.36, 2.4), 0.72);
    thing("kutu", crate(1.9, 0x274c5a), path(6.2, -2.6, 1.4, 1, 0.13, 0.17, 1), 0.95);
    thing("kutu", crate(1.45, 0x35606c), path(-2.8, 1.8, 0.9, 1.2, 0.16, 0.12, 3), 0.725);
    const models = [fico(), fico()], turns = models.map(rotors);
    models.forEach((m, i) => { m.root.scale.setScalar(i ? 0.5 : 0.62); const g = new THREE.Group(); g.add(m.root); thing("dron", g, i ? path(3.4, -6.4, 5.4, 1.4, 0.22, 0.3, 4.4) : path(1.4, 0.4, 4.8, 3.2, 0.24, 0.33, 5.4), i ? 3.6 : 3.3); });

    // the software's floor: only a grid
    const net = new THREE.Group(), grid = new THREE.GridHelper(120, 60, 0x2f8a8c, 0x1f6367); grid.material.fog = true; grid.position.y = 0.02;
    net.add(new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), flat(0x0a232c, { fog: true })), grid); net.visible = false; scene.add(net);
    const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: RENK.isik, transparent: true, opacity: 0.9, toneMapped: false })); trail.frustumCulled = false; net.add(trail);

    // the second picture is laid over the first one, on one side of the line
    const target = new THREE.WebGLRenderTarget(4, 4, { samples: small ? 0 : 4, type: THREE.HalfFloatType }), over = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const cut = { map: { value: target.texture }, x: { value: 0 }, tan: { value: TAN }, px: { value: 0.001 }, way: { value: 1 } };
    over.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: cut, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position, 1.); }",
        fragmentShader: "uniform sampler2D map; uniform float x, tan, px, way; varying vec2 u; void main(){ float d = (u.x - x - (u.y - .5) * tan) * way; if (d < -px * 1.5) discard; vec3 c = texture2D(map, u).rgb; c = mix(vec3(.21, .815, .775), c, smoothstep(px, px * 2., d)); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n }" })));

    const boxes = Object.assign(document.createElement("div"), { className: "bulunanlar" }); boxes.setAttribute("aria-hidden", "true");
    for (const o of things) boxes.append(o.el); host.append(boxes);
    let on = things[0], split = 0.6, goal = 0.6, time = 9.4, held = [], drawn = "", say = 0;
    const range = root.querySelector("[data-bol]"), show = root.querySelectorAll("[data-o]");
    const num = n => n.toLocaleString({ ar: "ar-u-nu-latn" }[document.documentElement.lang] || document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const follow = o => { on = o; held = []; say = 0; drawn = ""; };
    range.addEventListener("input", () => { goal = range.value / 100; drawn = ""; });
    canvas.style.touchAction = "pan-y"; canvas.style.cursor = "pointer";
    canvas.addEventListener("click", e => { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; follow(things.reduce((a, o) => o.in && Math.hypot(o.cx - x, o.cy - y) < Math.hypot(a.cx - x, a.cy - y) ? o : a, on)); });
    let drag = false; const slide = e => { if (!drag) return; const b = canvas.getBoundingClientRect(); goal = clamp01((e.clientX - b.left) / b.width); range.value = goal * 100; };
    canvas.addEventListener("pointerdown", e => { const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = 1 - (e.clientY - b.top) / b.height; drag = Math.abs(x - split - (y - 0.5) * TAN * b.height / b.width * rtl()) < 0.03; if (drag) canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", slide); for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => drag = false);
    root.querySelector("[data-cisim]").addEventListener("click", () => follow(things[(things.indexOf(on) + 1) % things.length]));
    addEventListener("dil", () => { say = 0; drawn = ""; });

    const v = new THREE.Vector3();
    whileVisible(host, dt => {
        const key = host.clientWidth + "x" + host.clientHeight + document.documentElement.dir;
        if (fit()) { const r = renderer.getPixelRatio(); target.setSize(size.w * r, size.h * r); cut.px.value = 1 / size.w; }
        if (still && key === drawn) return; drawn = key;
        if (!still) time += dt;
        const side = rtl(), phone = tight.matches, W = size.w, H = size.h;
        for (const o of things) { // on wide screens they stay clear of the text
            o.old.copy(o.at); const [x, z] = o.move(time), dron = o.kind === "dron"; o.at.set((x - (phone ? 0.8 : 0)) * side, dron ? o.r + Math.sin(time * 0.8 + o.r) * 0.35 : o.r, z);
            const dx = o.at.x - o.old.x, dz = o.at.z - o.old.z; if (dt && o.old.lengthSq()) o.speed += (Math.hypot(dx, o.at.y - o.old.y, dz) / dt - o.speed) * Math.min(1, dt * 4);
            o.object.position.copy(o.at);
            if (o.kind === "top") { const d = Math.hypot(dx, dz); if (d > 1e-5 && d < 1) o.object.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(v.set(dz / d, 0, -dx / d), d / o.r)); }
            else o.object.rotation.set(0, dron ? Math.atan2(dx, dz) : time * 0.12 + o.r * 3, 0);
        }
        for (const f of turns) f(still ? 1 : dt, 1);
        const a = (0.32 + Math.sin(time * 0.07) * 0.12) * side, far = phone ? Math.max(25, 29.5 / camera.aspect) : Math.max(25, 48 / camera.aspect);
        camera.position.set(Math.sin(a) * far * 0.86, far * 0.46, Math.cos(a) * far * 0.86); camera.lookAt(0, 1, -1);
        camera.setViewOffset(W, H, phone ? 0 : -0.135 * W * side, phone ? 0 : -0.035 * H, W, H); camera.updateMatrixWorld();
        light(v.set(0, 0, 0), side); Object.assign(scene.children.find(o => o.isDirectionalLight && o.castShadow).shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 60 }).updateProjectionMatrix();
        ground.material.uniforms.eye.value.copy(camera.position);

        renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); // the camera's picture
        for (const o of things) for (const m of o.meshes) { m[0].material = seenAs[o.kind]; }
        held.push(on.at.x, 0.06, on.at.z); if (held.length > 420) held.splice(0, 3);
        trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(held, 3));
        ground.visible = false; net.visible = true;
        renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); // the software's
        ground.visible = true; net.visible = false; for (const o of things) for (const m of o.meshes) m[0].material = m[1];
        split += (goal - split) * (still ? 1 : 1 - Math.exp(-dt * 9));
        cut.x.value = split; cut.tan.value = TAN * H / W * side; cut.way.value = side;
        renderer.setRenderTarget(null); renderer.render(over, eye);

        let count = 0;
        for (const o of things) { // the box: smallest rectangle around the body as the camera sees it
            let l = 1e9, r = -1e9, u = 1e9, d = -1e9;
            for (const q of o.hull) { v.copy(q).applyMatrix4(o.object.matrixWorld).project(camera); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; l = Math.min(l, x); r = Math.max(r, x); u = Math.min(u, y); d = Math.max(d, y); }
            o.cx = (l + r) / 2; o.cy = (u + d) / 2; o.in = o.cx > 0 && o.cx < W && o.cy > 0 && o.cy < H; count += o.in;
            const read = (o.cx / W - split - (0.5 - o.cy / H) * cut.tan.value) * side > 0, main = o === on, s = o.el.style;
            s.transform = `translate(${l}px, ${u}px)`; s.width = r - l + "px"; s.height = d - u + "px"; s.opacity = o.in && (read || main) ? 1 : 0; o.el.classList.toggle("bu", main);
            if (say <= 0) o.el.firstChild.textContent = t("c_" + o.kind);
        }
        if ((say -= dt) <= 0) { say = 0.4; for (const el of show) el.textContent = { sayi: count, ad: t("c_" + on.kind), hiz: num(on.speed) + " " + t("hiz_birim") }[el.dataset.o]; }
    });
}
