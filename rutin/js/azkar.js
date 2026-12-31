// ================= DHIKR AND DUAS =================
// Two lists from azkar-data.js. A tap counts one repetition; the counts are for today only and stay on the device.
const Azkar = {
  KEY: 'hrt_azkar',
  kind: 'zikr',
  open: {},

  counts() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    return s && s.date === formatDateKey(new Date()) ? s.n : {};
  },
  save(n) { localStorage.setItem(this.KEY, JSON.stringify({ date: formatDateKey(new Date()), n })); },
  tap(cat, i) {
    const n = this.counts();
    const id = `${cat.id}:${i}`;
    n[id] = Math.min((n[id] || 0) + 1, cat.items[i].n || 1);
    this.save(n);
  },
  reset(cat) {
    const n = this.counts();
    cat.items.forEach((_, i) => delete n[`${cat.id}:${i}`]);
    this.save(n);
  },
  done(cat) {
    const n = this.counts();
    return cat.items.filter((it, i) => (n[`${cat.id}:${i}`] || 0) >= (it.n || 1)).length;
  },

  // The list to offer at this hour, or null when there is nothing (left) to say.
  // shortcut: fixed hours, take the prayer times when the afternoon start feels wrong
  now(hour, day) {
    const id = hour >= 4 && hour < 12 ? 'morning' : hour >= 15 && hour < 21 ? 'evening' : hour >= 21 || hour < 4 ? 'sleep' : null;
    const cat = AZKAR.find(c => c.id === id);
    if (!cat || !cat.items.length || day[`${id}_dhikr`]) return null;
    return this.done(cat) < cat.items.length ? id : null;
  },
  openAt(id, from) {
    this.kind = AZKAR.find(c => c.id === id).kind;
    this.open = { [id]: true };
    UIController.openModuleFrom(from, 'azkar');
    document.querySelector(`[data-azk-cat="${id}"]`).scrollIntoView({ block: 'center' });
  },

  render() {
    const root = document.getElementById('azkar-root');
    if (!root) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const lang = STATE.language;
    const e = escapeHTML;
    const n = this.counts();
    const cats = AZKAR.filter(c => c.kind === this.kind);
    const item = (cat, it, i) => {
      const said = n[`${cat.id}:${i}`] || 0;
      const times = it.n || 1;
      const ar = (text, cls) => (text ? `<span class="${cls}" lang="ar" dir="rtl">${e(text)}</span>` : '');
      const latin = lang === 'tr' ? `${it.tl ? `<span class="azk-tl">${e(it.tl)}</span>` : ''}${it.tr ? `<span class="azk-mean">${e(it.tr)}</span>` : ''}` : '';
      const text = `${ar(it.intro, 'azk-side')}${ar(it.ar, it.plain ? 'azk-ar azk-ar--plain' : 'azk-ar')}${ar(it.after, 'azk-side')}${latin}${
        it.src ? `<small>${e(it.src[lang] || it.src.ar)}</small>` : ''}`;
      if (cat.kind === 'dua') return `<div class="azk-item">${text}</div>`;
      return `<button type="button" class="azk-item${said >= times ? ' is-done' : ''}" data-azk-tap="${cat.id}:${i}">${text}
        <span class="read-sum${said >= times ? ' is-done' : ''}">${said}/${times}</span></button>`;
    };
    const fold = cat => {
      const done = this.done(cat);
      const count = !cat.items.length ? dict.azk_soon : cat.kind === 'dua' ? '' : `${done}/${cat.items.length}`;
      return `<details class="tes-fold" data-azk-cat="${cat.id}"${this.open[cat.id] ? ' open' : ''}>
        <summary><span>${e(cat[lang] || cat.en)}</span><small>${e(count)}</small><svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>
        ${cat.items.length ? `<div class="azk-items">${cat.items.map((it, i) => item(cat, it, i)).join('')}</div>${
          cat.items.some((_, i) => n[`${cat.id}:${i}`]) ? `<button type="button" class="link-btn" data-azk-reset="${cat.id}">${e(dict.azk_again)}</button>` : ''}`
          : `<p class="tes-tip">${e(dict.azk_empty)}</p>`}</details>`;
    };
    root.innerHTML = `
      <div class="segmented">${['zikr', 'dua'].map(k => `<button type="button" data-azk-kind="${k}" class="${this.kind === k ? 'active' : ''}" aria-pressed="${this.kind === k}">${e(dict[`azk_${k}`])}</button>`).join('')}</div>
      ${[...new Set(cats.map(c => c.group))].map(g =>
        `<section class="card azk-card"><div class="card-head"><h2>${e(dict[`azk_${g}`])}</h2></div>${cats.filter(c => c.group === g).map(fold).join('')}</section>`).join('')}`;
  },

  setup() {
    const root = document.getElementById('azkar-root');
    if (!root) return;
    root.addEventListener('click', e => {
      const d = (e.target.closest('button') || { dataset: {} }).dataset;
      if (d.azkKind) this.kind = d.azkKind;
      else if (d.azkReset) this.reset(AZKAR.find(c => c.id === d.azkReset));
      else if (d.azkTap) {
        const [id, i] = d.azkTap.split(':');
        this.tap(AZKAR.find(c => c.id === id), Number(i));
      } else return;
      this.render();
      if (d.azkTap) root.querySelector(`[data-azk-tap="${d.azkTap}"]`).focus({ preventScroll: true });
    });
    root.addEventListener('toggle', e => { if (e.target.dataset.azkCat) this.open[e.target.dataset.azkCat] = e.target.open; }, true);
  }
};
