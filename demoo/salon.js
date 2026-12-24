/* The flight hall FiCo practises in: a dark polished floor, lit hoops, light that sweeps over the drone. */
import { Reflector } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/objects/Reflector.js";
import { THREE, stage, glow, RENK, small } from "./sahne.js";

const DARK = new THREE.Color(0x0a1f29);

export function hall(host, { fov = 32, floor = -4.2 } = {}) {
    const s = stage(host, { fov, alpha: false, far: 160, shadow: 1, env: { sun: 0.3, glow: 0.9, ground: "#1c3a45" } }), { scene, renderer } = s;
    renderer.toneMappingExposure = 1.05; scene.environmentIntensity = 0.34;
    scene.fog = new THREE.Fog(DARK, 16, 74);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), new THREE.MeshBasicMaterial({ color: DARK, side: THREE.BackSide, fog: false })));
    const key = new THREE.DirectionalLight(0xf0fbff, 3.1), rim = new THREE.DirectionalLight(0x59dcd6, 3.4);
    key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 34 });
    scene.add(key, key.target, rim, rim.target);
    const light = (at, side) => { key.position.set(at.x + 5 * side, at.y + 11, at.z + 4); key.target.position.copy(at); rim.position.set(at.x + 5 * side, at.y + 2.5, at.z - 9); rim.target.position.copy(at); }; // from the side without text, a little behind

    const ground = new Reflector(new THREE.PlaneGeometry(240, 240), {
        textureWidth: small ? 512 : 1024, textureHeight: small ? 512 : 1024, clipBias: 0.002, color: 0x0a1f29,
        shader: {
            name: "Zemin", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, eye: { value: new THREE.Vector3() }, run: { value: 0 }, pool: { value: new THREE.Vector4(0, 0, 11, 1) } },
            vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP; void main(){ vUv = textureMatrix * vec4(position, 1.); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
            fragmentShader: `uniform vec3 color, eye; uniform vec4 pool; uniform float run; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vP;
                float line(float v, float w){ float d = abs(fract(v - .5) - .5), a = fwidth(v); return 1. - smoothstep(w, w + a * 1.4, d); }
                void main(){
                    vec2 uv = vUv.xy / vUv.w; vec3 c = vec3(0.); float n = 0.;
                    for (int i = -3; i <= 3; i++) for (int j = -2; j <= 2; j++) { float w = 1. / (1. + float(i * i) * .4 + float(j * j) * .5); c += texture2D(tDiffuse, uv + vec2(float(i) * .0016, float(j) * .0034)).rgb * w; n += w; }
                    float far = 1. - smoothstep(14., 70., distance(vP.xz, eye.xz));
                    vec3 base = color + vec3(.012, .06, .072) * pool.w * exp(-dot(vP.xz - pool.xy, vP.xz - pool.xy) / (pool.z * pool.z)); // light falls on the middle
                    float grid = max(line(vP.x / 6., .003), line((vP.z + run) / 6., .003)) * .035;
                    gl_FragColor = vec4(mix(color, base * .8 + max(c / n - color, 0.) * .5 + vec3(.26, .74, .72) * grid, far), 1.);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`
        }
    });
    ground.rotation.x = -Math.PI / 2; ground.position.y = floor;
    const mirror = ground.onBeforeRender; // the mirror's camera sees left and right swapped, so a sideways shifted view has to be swapped too
    ground.onBeforeRender = (r, sc, cam) => { const m = cam.projectionMatrix.elements, x = m[8]; m[8] = -x; mirror(r, sc, cam); m[8] = x; };
    scene.add(ground);
    return { ...s, ground, light, lit: () => ground.material.uniforms.eye.value.copy(s.camera.position) };
}

/* A hoop of light on its stand. Its glow is a drawn ring, so that no after-effects are needed. */
let ring;
export function hoop(r, floor) {
    if (!ring) {
        const n = 512, c = document.createElement("canvas"); c.width = c.height = n;
        const g = c.getContext("2d"), d = g.createImageData(n, n);
        for (let i = 0; i < n * n; i++) { // brightness by the distance from the circle
            const e = Math.abs(Math.hypot(i % n - 255.5, (i / n | 0) - 255.5) - 190), a = 0.5 * Math.exp(-e / 5) + 0.34 * Math.exp(-e / 17) * Math.max(0, 1 - e / 64);
            d.data.set([255, 255, 255, 255 * a], i * 4);
        }
        g.putImageData(d, 0, 0); ring = new THREE.CanvasTexture(c);
    }
    const g = new THREE.Group(), add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); g.add(o); return o; };
    const tube = add(new THREE.TorusGeometry(r, 0.07, 12, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x62e2dc).multiplyScalar(1.2), transparent: true, fog: false }));
    const halo = add(new THREE.PlaneGeometry(r * 512 / 190, r * 512 / 190), new THREE.MeshBasicMaterial({ map: ring, color: RENK.turkuaz, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const stand = new THREE.MeshStandardMaterial({ color: 0x0b1418, metalness: 0.2, roughness: 0.7 });
    g.userData.pole = add(new THREE.CylinderGeometry(0.09, 0.09, 1, 12), stand);
    g.userData.foot = add(new THREE.CylinderGeometry(0.5, 0.56, 0.1, 32), stand);
    g.userData.set = (x, y, z) => { g.position.set(x, y, z); const low = y - r - floor; g.userData.pole.scale.y = Math.max(0.01, low); g.userData.pole.position.y = -r - low / 2; g.userData.foot.position.y = floor - y + 0.05; };
    g.userData.dim = k => { tube.material.opacity = k; halo.material.opacity = k * 0.9; };
    return g;
}

/* Two rows of ground lights, like the edge of a runway. */
export function runway(scene, floor, { x = 7.6, gap = 5, length = 90 } = {}) {
    const n = Math.floor(length / gap), group = new THREE.Group();
    for (let i = 0; i < n * 2; i++) { const g = glow(RENK.turkuaz, 1.5, 0.85); g.position.set(i % 2 ? x : -x, floor + 0.12, 0); group.add(g); }
    scene.add(group);
    return (run, near) => group.children.forEach((g, i) => { const z = ((Math.floor(i / 2) * gap - run) % length + length) % length - length + near; g.position.z = z; g.material.opacity = 0.85 * Math.max(0, 1 + z / 70); });
}
