/* FiCo flies through a row of lit hoops. The drone stays near the middle, the hall runs past it. */
import { THREE, leaving, fico, ramp, mix, clamp01, rotors, rtl, RENK, tight as tall } from "./sahne.js";
import { hall, hoop, runway } from "./salon.js";

const GAP = 15, SPEED = 9.5, COUNT = 7, FLOOR = -4.6, R = 3.7;
const X = u => 2.5 * Math.sin(u * 1.05 + 0.6) + 1.1 * Math.sin(u * 0.47), Y = u => 0.75 * Math.sin(u * 1.27 + 1); // the line through the hoops

export default function flight(host, { still, whileVisible }) {
    const { renderer, scene, camera, size, fit, ground, light, lit } = hall(host, { fov: 31, floor: FLOOR });
    const model = fico(), turn = rotors(model), body = new THREE.Group(); body.add(model.root); scene.add(body);
    const hoops = Array.from({ length: COUNT }, () => { const h = hoop(R, FLOOR); scene.add(h); return h; });
    const lamps = [0, 1].map(() => { const l = new THREE.PointLight(RENK.turkuaz, 0, 26, 1.6); scene.add(l); return l; });
    const edge = runway(scene, FLOOR), progress = leaving(host);
    let way = 1.55 * GAP, time = 0, drawn = "", f = 0;
    renderer.compile(scene, camera);

    whileVisible(host, dt => {
        const key = size.w + "x" + size.h + document.documentElement.dir + tall.matches;
        const resized = fit(); if (still && !resized && key === drawn) return;
        drawn = size.w + "x" + size.h + document.documentElement.dir + tall.matches;
        if (!still) { way += dt * SPEED; time += dt; }
        const side = rtl(), u = way / GAP, x = X(u), y = Y(u) + Math.sin(time * 1.7) * 0.05, slope = (X(u + 0.02) - X(u - 0.02)) / (0.04 * GAP), bend = (X(u + 0.06) - 2 * X(u) + X(u - 0.06)) / (0.06 * GAP) ** 2;
        body.position.set(x, y, 0);
        body.rotation.set(0.17 + (Y(u) - Y(u + 0.05)) * 0.6, Math.atan(slope) * 0.8, THREE.MathUtils.clamp(-bend * 26, -0.5, 0.5), "YXZ");
        turn(still ? 1 : dt, 1);

        const first = Math.floor(u) - COUNT + 3;
        hoops.forEach((h, i) => { const n = first + ((i - first) % COUNT + COUNT) % COUNT; h.userData.set(X(n), Y(n), (n - u) * GAP); h.rotation.y = Math.atan((X(n + 0.02) - X(n - 0.02)) / (0.04 * GAP)); h.userData.z = (n - u) * GAP; h.userData.dim((1 - ramp(-h.userData.z, 26, 66)) * (1 - 0.94 * ramp(h.userData.z, 1, 7))); });
        const near = [...hoops].sort((a, b) => Math.abs(a.userData.z) - Math.abs(b.userData.z));
        lamps.forEach((l, i) => { l.position.copy(near[i].position); l.position.y += R * 0.6; l.intensity = 150 * (1 - ramp(Math.abs(near[i].userData.z), 1, 13)); });

        edge(way, 16); light(body.position, side);
        // the camera goes ahead of the drone and looks back at it
        f += (progress() - f) * (still ? 1 : 1 - Math.exp(-dt * 6));
        const t = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(mix(12.6, 11.2, clamp01((camera.aspect - 1.3) / 0.8)), 7.4 / (2 * t * camera.aspect), tall.matches ? 13.4 : 0);
        const a = 0.74 + Math.sin(time * 0.21) * 0.22 + f * 0.5, up = 0.27 + Math.sin(time * 0.16 + 1) * 0.07;
        camera.position.set(x * 0.62 - Math.sin(a) * Math.cos(up) * dist * side, y * 0.5 + Math.sin(up) * dist, Math.cos(a) * Math.cos(up) * dist);
        camera.lookAt(x * 0.86, y * 0.8 - 0.1, 0);
        const W = size.w, H = size.h;
        camera.setViewOffset(W, H, tall.matches ? 0 : -0.215 * W * side, tall.matches ? 0.235 * H : 0, W, H);
        ground.material.uniforms.run.value = way; lit();
        renderer.render(scene, camera);
    });
}
