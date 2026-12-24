/* The aircraft picture in three layers: sky, body and clouds drift by different amounts. */
export default function layers(host, { still, whileVisible }) {
    if (still) return;
    const [sky, body, cloud] = ["gok", "ucak", "bulut"].map(c => host.querySelector("." + c)), scene = host.closest(".kare, .acilis");
    const aim = { x: 0, y: 0 }, now = { x: 0, y: 0, f: 0 };
    let time = 0;
    if (matchMedia("(hover: hover)").matches) addEventListener("pointermove", e => { aim.x = e.clientX / innerWidth - 0.5; aim.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    whileVisible(host, dt => {
        time += dt;
        const ease = 1 - Math.exp(-dt * 3), gone = scene.progress ?? Math.min(1, Math.max(0, -scene.getBoundingClientRect().top / scene.clientHeight)), come = 1 - (scene.enter ?? 1);
        now.x += (aim.x - now.x) * ease; now.y += (aim.y - now.y) * ease; now.f += (gone - now.f) * (1 - Math.exp(-dt * 9));
        const w = host.clientWidth, f = now.f, up = Math.sin(time * 0.7), side = Math.sin(time * 0.43);
        sky.style.transform = `translate3d(${-now.x * w * 0.008 + f * w * 0.012}px, ${-now.y * 8}px, 0)`;
        body.style.transform = `translate3d(${now.x * w * 0.014 + side * 5 - f * w * 0.16 + come * w * 0.1}px, ${now.y * 14 + up * 9 + f * 40}px, 0) rotate(${side * 0.5 - f * 3}deg) scale(${1 + f * 0.16})`;
        cloud.style.transform = `translate3d(${now.x * w * 0.03 + Math.sin(time * 0.05) * w * 0.05 + f * w * 0.12}px, ${now.y * 20 - f * 60}px, 0)`;
    });
}
