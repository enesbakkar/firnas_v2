/* The mission in the flight hall. */
import { THREE, fico, glow, rotors, ramp, mix, clamp01, rtl, RENK, tight } from "./sahne.js";
import { hall, hoop } from "./salon.js";

const PAD = new THREE.Vector3(-3.4, 0, 2.6), BALL = 0.62, UP = 3.7, REST = 0.62; // resting height of the drone, flying height
const WAY = new THREE.CatmullRomCurve3([[2.6, 1.4], [5.6, -0.6], [6.4, -4.6], [3, -7.4], [-1.6, -6.6], [-5.2, -4], [-5.8, -0.2], [-2.6, 1.2], [0.6, 0.6]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true); // where the ball rolls

export default function (host, at, LONG, { still, whileVisible }) {
    const { renderer, scene, camera, size, fit, light, lit, ground } = hall(host, { fov: 30, floor: 0 });
    ground.material.uniforms.pool.value.set(0, -1.5, 12, 1.2);
    const model = fico(), turn = rotors(model), drone = new THREE.Group(); model.root.scale.setScalar(0.72); drone.add(model.root); drone.rotation.order = "YXZ"; scene.add(drone);
    const red = new THREE.MeshStandardMaterial({ color: 0xd8473c, roughness: 0.38 }), white = new THREE.MeshStandardMaterial({ color: 0xeef4f5, roughness: 0.5 });
    const ball = new THREE.Group(); ball.add(new THREE.Mesh(new THREE.SphereGeometry(BALL, 48, 32), red), new THREE.Mesh(new THREE.TorusGeometry(BALL * 0.985, BALL * 0.075, 12, 64), white)); scene.add(ball);
    scene.traverse(o => { if (o.isMesh && o !== ground && !o.material.transparent && o.material.side !== THREE.BackSide) o.castShadow = true; });
    const lamp = (r, w, o = 1) => new THREE.Mesh(new THREE.RingGeometry(r, r + w, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RENK.isik, transparent: true, opacity: o, depthWrite: false, toneMapped: false }));
    const pad = lamp(2.3, 0.1, 0.9), pulse = lamp(2.3, 0.06, 0), mark = lamp(BALL + 0.35, 0.09, 0); pad.position.copy(PAD).setY(0.03); pulse.position.copy(pad.position); mark.position.y = 0.04; scene.add(pad, pulse, mark);
    for (const u of [0.27, 0.63]) { const h = hoop(2.9, 0), p = WAY.getPointAt(u), d = WAY.getTangentAt(u); h.userData.set(p.x, 3.1, p.z); h.rotation.y = Math.atan2(d.x, d.z); h.userData.dim(0.85); scene.add(h); }
    // what the camera looks at: a cone of light
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 48, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 } },
        vertexShader: "varying float z; void main(){ z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float z; uniform float a; void main(){ gl_FragColor = vec4(.16, .7, .67, a * .34 * (1. - z)); }" }));
    scene.add(cone); const eye = glow(RENK.isik, 1.5, 0); scene.add(eye);

    const pos = new THREE.Vector3(PAD.x, REST, PAD.z), want = pos.clone(), aim = new THREE.Vector3(), view = new THREE.Vector3(0, 1.4, -1), old = new THREE.Vector3(), v = new THREE.Vector3();
    let yaw = 0.5, roll = 0, tilt = 0, time = 0, u = 0, drawn = ""; ball.position.copy(WAY.getPointAt(0)).setY(BALL);
    whileVisible(host, dt => {
        const key = [host.clientWidth, host.clientHeight, document.documentElement.dir, at.line].join(); fit();
        if (still && key === drawn) return; drawn = key; if (!still) time += dt;
        const ease = k => still ? 1 : 1 - Math.exp(-dt * k), n = at.line, k = n < 0 ? 0 : n > 3 ? 1 : still ? 1 : clamp01(at.time / LONG[n]);
        // the ball waits, then it rolls away; once the mission is over it goes back to its place
        const goal = n < 3 ? 0 : n > 3 ? u : ramp(k, 0, 1) * 0.9; old.copy(ball.position);
        if (n < 3 && u > 0) u = still ? 0 : u + (1 - u) * ease(3); if (n < 3 && (u > 0.997 || u < 0.003)) u = 0; if (n >= 3) u = goal;
        WAY.getPointAt(u % 1, ball.position).setY(BALL); v.subVectors(ball.position, old).setY(0); const d = v.length();
        if (d > 1e-5 && d < 2) ball.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(v.z / d, 0, -v.x / d), d / BALL));

        const seen = n > 3 ? 1 : n === 3 ? 1 : n === 2 ? ramp(k, 0.62, 0.8) : 0, air = n < 1 ? 0 : n === 1 ? ramp(k, 0.25, 1) : 1;
        want.set(PAD.x, mix(REST, UP, air) + (air ? Math.sin(time * 1.6) * 0.07 : 0), PAD.z);
        if (n >= 3) { WAY.getPointAt(((u - 0.105) % 1 + 1) % 1, v); const j = n > 3 ? 1 : ramp(k, 0, 0.22); want.x = mix(PAD.x, v.x, j); want.z = mix(PAD.z, v.z, j); want.y = mix(UP, 3.15, j) + Math.sin(time * 1.6) * 0.07; }
        old.copy(pos); pos.lerp(want, ease(n >= 3 ? 5 : 3)); drone.position.copy(pos);
        const face = Math.atan2(ball.position.x - pos.x, ball.position.z - pos.z), look = n === 2 ? face + mix(-1.25, 0, ramp(k, 0.05, 0.68)) : n < 2 ? 0.5 : face;
        const turnBy = Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)); yaw += turnBy * ease(n === 2 ? 9 : 4);
        const speed = dt ? Math.min(6, Math.hypot(pos.x - old.x, pos.z - old.z) / dt) : 0; tilt += (speed * 0.045 - tilt) * ease(4); roll += (THREE.MathUtils.clamp(-turnBy * speed * 0.35, -0.4, 0.4) - roll) * ease(4);
        drone.rotation.set(tilt, yaw, roll); turn(still ? 1 : dt, n >= 1 || (n < 0 && pos.y > REST + 0.15) ? 1 : 0); drone.updateMatrixWorld();

        const scan = n === 2 ? ramp(k, 0, 0.1) : n === 3 ? 1 - 0.55 * ramp(k, 0, 0.2) : 0, from = drone.localToWorld(v.set(0, -0.05, 1.05)); cone.material.uniforms.a.value += (scan - cone.material.uniforms.a.value) * ease(8);
        const reach = Math.hypot(ball.position.x - from.x, ball.position.z - from.z, from.y) * 1.08; cone.position.copy(from); aim.set(from.x + Math.sin(yaw) * reach, 0.2, from.z + Math.cos(yaw) * reach); cone.lookAt(aim); cone.scale.set(reach * 0.2, reach * 0.2, reach);
        eye.position.copy(from); eye.material.opacity = 0.7 * cone.material.uniforms.a.value;
        mark.position.set(ball.position.x, 0.04, ball.position.z); mark.material.opacity = seen; mark.scale.setScalar(1 + (1 - seen) * 1.4 + Math.sin(time * 5) * 0.03);
        pulse.material.opacity = n === 0 ? 0.8 * (1 - (k * 2.4) % 1) : 0; pulse.scale.setScalar(1 + (n === 0 ? (k * 2.4) % 1 : 0) * 0.9);

        const side = rtl(), phone = tight.matches, a = (0.3 + Math.sin(time * 0.1) * 0.12) * side, far = phone ? Math.max(22, 27.6 / camera.aspect) : Math.max(21.5, 35 / camera.aspect);
        view.lerp(v.set(pos.x * 0.35 + ball.position.x * 0.2, 1.6, (pos.z + ball.position.z) * 0.24), ease(1.6));
        camera.position.set(view.x + Math.sin(a) * far * 0.93, 7.6, view.z + Math.cos(a) * far * 0.93); camera.lookAt(view);
        camera.setViewOffset(size.w, size.h, phone ? 0 : -0.205 * size.w * side, phone ? 0 : -0.01 * size.h, size.w, size.h);
        light(pos, side); lit(); renderer.render(scene, camera);
    });
}
