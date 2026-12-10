// Dhikr pop-up. Opened by the Android app over other apps (window.IstikametPopup bridge)
// or inside the web app as an iframe (closes through postMessage). Data comes in the URL hash.
(function () {
  const native = window.IstikametPopup || null;
  const SAMPLE = {
    item: { ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', tl: "Sübhânallâhi ve bi-hamdihî, sübhânallâhi'l-azîm", mean: "Allah'ı hamd ile tesbih ederim; yüce Allah'ı tesbih ederim.", cat: 'Tesbih', n: 10 },
    labels: { tap: 'Her birinde dokun', done: 'Tamam, Allah kabul etsin', later: 'Sonra', of: '/ {n}', lang: 'tr' }
  };
  let data = SAMPLE;
  try {
    const raw = decodeURIComponent(location.hash.slice(1));
    if (raw) data = JSON.parse(raw);
  } catch (e) { data = SAMPLE; }
  const item = data.item || {};
  const labels = data.labels || {};
  const lang = labels.lang || 'tr';
  const $ = id => document.getElementById(id);

  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  if (data.scheme) document.documentElement.style.colorScheme = data.scheme;

  $('cat').textContent = item.cat || '';
  $('cat').hidden = !item.cat;
  try {
    $('time').textContent = new Date().toLocaleTimeString(lang === 'ar' ? 'ar' : lang, { hour: '2-digit', minute: '2-digit' });
  } catch (e) { $('time').textContent = ''; }
  $('ar').textContent = item.ar || '';
  $('ar').classList.toggle('long', (item.ar || '').length > 60);
  $('tl').textContent = item.tl || '';
  $('tl').hidden = !item.tl;
  $('mean').textContent = item.mean || '';
  $('mean').hidden = !item.mean;

  const target = Math.max(1, parseInt(item.n, 10) || 1);
  $('of').textContent = (labels.of || '/ {n}').replace('{n}', target);
  $('hint').textContent = labels.tap || '';
  $('close').textContent = labels.later || 'Later';

  // Beads around the ring (at most 33; a bigger count would fill them in steps)
  const beadCount = Math.min(target, 33);
  const svg = $('beads');
  const NS = 'http://www.w3.org/2000/svg';
  const ring = document.createElementNS(NS, 'circle');
  ring.setAttribute('cx', 98); ring.setAttribute('cy', 98); ring.setAttribute('r', 88);
  ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', 'rgba(230,199,121,0.18)'); ring.setAttribute('stroke-width', '1');
  svg.appendChild(ring);
  const r = beadCount <= 3 ? 9 : beadCount <= 10 ? 7.5 : 5;
  const beads = [];
  for (let i = 0; i < beadCount; i++) {
    const a = -Math.PI / 2 + (i / beadCount) * Math.PI * 2;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', (98 + 88 * Math.cos(a)).toFixed(2));
    c.setAttribute('cy', (98 + 88 * Math.sin(a)).toFixed(2));
    c.setAttribute('r', r);
    c.setAttribute('class', 'bead');
    svg.appendChild(c);
    beads.push(c);
  }

  let count = 0;
  function haptic(kind) {
    if (native && native.haptic) { native.haptic(kind); return; }
    try { if (navigator.vibrate) navigator.vibrate(kind === 'done' ? [40, 60, 40] : 12); } catch (e) { /* no vibration */ }
  }
  function close() {
    if (native && native.close) { native.close(); return; }
    if (window.parent !== window) window.parent.postMessage({ type: 'istikamet-dhikr-close' }, location.origin);
  }
  function render(popIndex) {
    $('num').textContent = count;
    const lit = Math.min(beadCount, Math.floor((count / target) * beadCount));
    beads.forEach((b, i) => {
      b.classList.toggle('on', i < lit);
      if (i === popIndex) { b.classList.remove('pop'); void b.getBBox(); b.classList.add('pop'); }
    });
    const done = count >= target;
    document.body.classList.toggle('done', done);
    if (done) {
      $('close').textContent = labels.done || 'Done';
      $('hint').innerHTML = '';
      const msg = document.createElement('span');
      msg.className = 'done-msg';
      msg.textContent = '✦';
      $('hint').appendChild(msg);
    }
  }

  $('tap').addEventListener('click', () => {
    const before = Math.min(beadCount, Math.floor((count / target) * beadCount));
    count++;
    const after = Math.min(beadCount, Math.floor((count / target) * beadCount));
    haptic(count === target ? 'done' : 'tick');
    render(after > before ? after - 1 : -1);
    if (native && native.touch) native.touch();
  });
  $('close').addEventListener('click', close);
  $('scrim').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  render(-1);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));
  if (native && native.ready) native.ready();
  setTimeout(() => $('tap').focus({ preventScroll: true }), 400);
})();
