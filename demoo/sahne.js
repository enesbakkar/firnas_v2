/* What the 3D scenes share: renderer, the light of the opening landscape, small helpers. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
import { buildFico } from "/products/fico/model.js";

export { THREE };
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const smooth = t => t * t * (3 - 2 * t);
export const ramp = (t, from, to) => smooth(clamp01((t - from) / (to - from)));
export const mix = THREE.MathUtils.lerp;
export const TILT = Math.PI / 8, TAN = Math.tan(TILT); // the logo's angle
export const RENK = { gece: 0x07141b, derin: 0x0c2029, petrol: 0x25968f, turkuaz: 0x42bdb9, isik: 0x7fe9e4, kar: 0xf1f7f8, kursun: 0x38414a };
export const tight = matchMedia("(max-width: 760px), (max-width: 1100px) and (max-aspect-ratio: 7/5)"); // narrow or tall window: the subject stands above the text, as in stil.css
export const small = Math.min(screen.width, screen.height) < 600;
export const rtl = () => document.documentElement.dir === "rtl" ? -1 : 1;

/* The sky of the landscape pictures as light: dark above, a pale band at the horizon, bright where the sun stands. */
export function sky(renderer, { sun = 0.62, glow = 1, ground = "#5f7f88" } = {}) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 256;
    const g = c.getContext("2d"), v = g.createLinearGradient(0, 0, 0, 256);
    for (const [at, color] of [[0, "#0b222c"], [0.34, "#17414e"], [0.48, "#5c929d"], [0.515, "#8fb9c0"], [0.55, ground], [0.72, "#24424c"], [1, "#0a1b22"]]) v.addColorStop(at, color);
    g.fillStyle = v; g.fillRect(0, 0, 512, 256);
    for (const x of [sun * 512, sun * 512 - 512, sun * 512 + 512]) {
        const r = g.createRadialGradient(x, 112, 4, x, 112, 120);
        r.addColorStop(0, `rgb(255 255 255 / ${glow})`); r.addColorStop(0.16, `rgb(214 246 248 / ${0.8 * glow})`); r.addColorStop(1, "rgb(120 190 200 / 0)");
        g.fillStyle = r; g.fillRect(0, 0, 512, 256);
    }
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.PMREMGenerator(renderer), env = p.fromEquirectangular(t).texture;
    p.dispose(); t.dispose();
    return env;
}

export function stage(host, { fov = 30, shadow = 0, env, alpha = true, far = 400 } = {}) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha, powerPreference: "high-performance" }); // throws without WebGL: the page then keeps its still picture
    renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    if (shadow) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.1, far), size = { w: 0, h: 0 };
    scene.environment = sky(renderer, env);
    const canvas = renderer.domElement; canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    return {
        renderer, scene, camera, size, canvas,
        fit() { // true when the size changed
            if (size.w === host.clientWidth && size.h === host.clientHeight) return false;
            size.w = host.clientWidth; size.h = host.clientHeight;
            renderer.setSize(size.w, size.h, false);
            camera.aspect = size.w / Math.max(1, size.h); camera.updateProjectionMatrix();
            return true;
        }
    };
}

/* How far the full-screen scene around host has gone, 0 to 1: film.js says it, on other pages the scroll does. */
export function leaving(host) {
    const s = host.closest(".kare, .acilis");
    return () => s.progress ?? clamp01(-s.getBoundingClientRect().top / s.clientHeight);
}

/* Which step of a story stands in the middle of the screen: 0, 1, 2 and everything between, while one passes into the next. */
export function walk(host) {
    const steps = [...host.closest(".hikaye").querySelectorAll(".adim")];
    const f = () => {
        const mid = innerHeight / 2, c = steps.map(el => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; });
        let i = 0; while (i < c.length - 2 && c[i + 1] < mid) i++;
        return i + clamp01((mid - c[i]) / (c[i + 1] - c[i]));
    };
    return { steps, f };
}

/* Soft round light, drawn once. */
let dot;
export function glow(color, size, opacity = 1) {
    if (!dot) {
        const c = document.createElement("canvas"); c.width = c.height = 128;
        const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        for (const [a, o] of [[0, 1], [0.12, 0.72], [0.35, 0.2], [0.7, 0.04], [1, 0]]) r.addColorStop(a, `rgb(255 255 255 / ${o})`);
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
        dot = new THREE.CanvasTexture(c);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.scale.setScalar(size);
    return s;
}

/* The drone of the product page, a little glossier: in the dark its shape is drawn by reflections. */
export function fico() {
    const f = buildFico();
    Object.assign(f.m.blue, { clearcoat: 0.55, clearcoatRoughness: 0.3, roughness: 0.5, envMapIntensity: 1.7 }); f.m.blue.color.set(0x114a94);
    f.m.copper.color.set(0xa9bcc3); f.m.gold.color.set(0x7fd0cb); // no yellow metal on these pages
    return f;
}

/* Propellers turn into soft discs when they are fast. */
export function rotors({ spinners, m }) {
    let rpm = 0;
    return (dt, on) => {
        rpm += (on - rpm) * (1 - Math.exp(-dt * 2.5));
        for (const x of spinners) x.rotation.y += x.userData.way * rpm * dt * 34;
        m.blur.opacity = 0.2 * ramp(rpm, 0.3, 0.9);
        m.led.emissiveIntensity = on ? 1.5 : 0.4;
        return rpm;
    };
}
