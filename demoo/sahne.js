/* What the two 3D scenes share: renderer, daylight, and a wall that shows nothing but shadows. */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
import { RoomEnvironment } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js";

export { THREE };
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const smooth = t => t * t * (3 - 2 * t);
export const ramp = (t, from, to) => smooth(clamp01((t - from) / (to - from)));
export const mix = THREE.MathUtils.lerp;
export const FOV = 24;

export function stage(host, wallZ = -1.1) {
    const small = Math.min(screen.width, screen.height) < 600;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); // throws without WebGL: the page then shows its still picture
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.2);
    sun.position.set(-7, 9, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 });
    scene.add(sun, sun.target);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), new THREE.ShadowMaterial({ color: 0x1d4a57, opacity: 0.2 }));
    wall.position.z = wallZ; wall.receiveShadow = true;
    scene.add(wall);

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300), size = { w: 0, h: 0 };
    host.append(renderer.domElement);
    return {
        renderer, scene, camera, sun, size,
        fit() { // true when the size changed
            if (size.w === host.clientWidth && size.h === host.clientHeight) return false;
            size.w = host.clientWidth; size.h = host.clientHeight;
            renderer.setSize(size.w, size.h, false);
            camera.aspect = size.w / size.h; camera.updateProjectionMatrix();
            return true;
        }
    };
}

/* Propellers turn into soft discs when they are fast. */
export function rotors({ spinners, m }) {
    let rpm = 0;
    return (dt, on) => {
        rpm += (on - rpm) * (1 - Math.exp(-dt * 2.5));
        for (const x of spinners) x.rotation.y += x.userData.way * rpm * dt * 34;
        m.blur.opacity = 0.16 * ramp(rpm, 0.3, 0.9);
        m.led.emissiveIntensity = on ? 1.5 : 0.4;
        return rpm;
    };
}
