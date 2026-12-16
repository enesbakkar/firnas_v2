// Dhikr pop-up. Opened by the Android app over other apps (window.IstikametPopup bridge)
// or inside the web app as an iframe (closes through postMessage). Data comes in the URL hash.
(function () {
  const native = window.IstikametPopup || null;
  const SAMPLE = {
    item: { ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', tl: "Sübhânallâhi ve bi-hamdihî, sübhânallâhi'l-azîm", mean: "Allah'ı hamd ile tesbih ederim; yüce Allah'ı tesbih ederim.", cat: 'Tesbih', n: 10 },
    labels: { tap: 'Her birinde dokun', done: 'Tamam, Allah kabul etsin', later: 'Sonra', of: '/ {n}', lang: 'tr' }
  };
  const PRAYER_SAMPLE = {
    item: { kind: 'prayer', date: '2026-12-16', key: 'dhuhr_fard', ar: 'صَلَاةُ الظُّهْر', tl: 'Öğle namazı', mean: 'Öğle namazında kıldıklarını işaretle', cat: 'Namaz', adhan: 'Ezan 12:58',
      chips: [{ key: 'dhuhr_sunnah1', n: 4, t: 's' }, { key: 'dhuhr_fard', n: 4, t: 'f' }, { key: 'dhuhr_sunnah2', n: 2, t: 's' }, { key: 'dhuhr_tasbih', t: 't' }] },
    labels: { save: 'Kaydet', later: 'Sonra', abbrS: 'S', abbrF: 'F', jamaat: 'Farz: cemaatle', tekbir: 'Farz: cemaatle, iftitah tekbirine yetişildi', fardHint: 'Farz: 1 dokunuş cemaat, 2 dokunuş iftitah tekbiri', lang: 'tr' }
  };
  let data = SAMPLE;
  try {
    const raw = decodeURIComponent(location.hash.slice(1));
    if (raw === 'prayer') data = PRAYER_SAMPLE;
    else if (raw) data = JSON.parse(raw);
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

  const prayer = item.kind === 'prayer';
  document.body.classList.toggle('prayer', prayer);
  ['adhan', 'chips', 'state', 'yes'].forEach(id => { $(id).hidden = !prayer; });
  const levels = [];
  const chips = prayer && Array.isArray(item.chips) ? item.chips : [];
  const TASBIH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="3.4" r="1.7"/><circle cx="7.1" cy="5.3" r="1.7"/><circle cx="5" cy="9.9" r="1.7"/><circle cx="7.1" cy="14.5" r="1.7"/><circle cx="16.9" cy="5.3" r="1.7"/><circle cx="19" cy="9.9" r="1.7"/><circle cx="16.9" cy="14.5" r="1.7"/><path d="M12 14.6v2.6" fill="none"/><path d="M12 17.2 10.3 22h3.4Z"/></svg>';
  function paintChips() {
    chips.forEach((c, i) => {
      const el = $('chips').children[i];
      el.classList.toggle('on', levels[i] > 0);
      el.classList.toggle('on2', levels[i] > 1);
      el.setAttribute('aria-pressed', levels[i] > 0 ? 'true' : 'false');
    });
    const f = chips.findIndex(c => c.t === 'f');
    $('state').textContent = f < 0 ? '' : levels[f] === 2 ? (labels.tekbir || '') : levels[f] === 1 ? (labels.jamaat || '') : (labels.fardHint || '');
    $('yes').disabled = !levels.some(l => l > 0);
  }
  if (prayer) {
    $('adhan').textContent = item.adhan || '';
    $('adhan').hidden = !item.adhan;
    $('yes').textContent = labels.save || 'Save';
    chips.forEach((c, i) => {
      levels.push(0);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip chip--' + c.t;
      b.setAttribute('aria-label', c.label || c.key);
      if (c.t === 't') b.innerHTML = TASBIH;
      else {
        const n = document.createElement('b'); n.textContent = c.n;
        const ab = document.createElement('i'); ab.textContent = c.t === 'f' ? (labels.abbrF || 'F') : (labels.abbrS || 'S');
        b.append(n, ab);
        if (c.t === 'f') { const d = document.createElement('span'); d.className = 'dots'; d.innerHTML = '<span></span><span></span>'; b.appendChild(d); }
      }
      // Like the app: a fard goes none, with the congregation, caught the opening takbir; the rest on/off
      b.addEventListener('click', () => {
        levels[i] = (levels[i] + 1) % (c.t === 'f' ? 3 : 2);
        haptic('tick');
        paintChips();
        if (native && native.touch) native.touch();
      });
      $('chips').appendChild(b);
    });
  }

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
  // Save: the app marks these keys (natively they wait in Android until the app opens)
  $('yes').addEventListener('click', () => {
    if (document.body.classList.contains('done')) return;
    const keys = [];
    chips.forEach((c, i) => {
      if (levels[i] > 0) keys.push(c.key);
      if (levels[i] > 1) keys.push(c.key + '_tekbir');
    });
    if (!keys.length) return;
    if (native && native.mark) native.mark(item.date || '', JSON.stringify(keys));
    else if (window.parent !== window) window.parent.postMessage({ type: 'istikamet-prayer-mark', date: item.date, keys }, location.origin);
    haptic('done');
    document.body.classList.add('done');
    $('yes').textContent = '✓';
    setTimeout(close, 1100);
  });
  $('close').addEventListener('click', close);
  $('scrim').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  if (prayer) paintChips(); else render(-1);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));
  if (native && native.ready) native.ready();
  setTimeout(() => (prayer ? $('chips').firstChild || $('close') : $('tap')).focus({ preventScroll: true }), 400);
})();
