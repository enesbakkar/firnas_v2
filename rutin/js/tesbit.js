// ================= TESBIT: MEMORIZING THE QURAN =================
// A page of new memorization a day plus the revision that keeps the rest. What was memorized and revised goes
// into the day's record (hifz: ayah ranges, rev: ticks), so it syncs with the routines; weak pages and the surahs whose tafsir is done are kept here.
const Tesbit = {
  KEY: 'hrt_tesbit',
  KNOWN: [5105, 6236],   // memorized before the module: al-Mujadila to an-Nas
  RECENT: 10,            // the newest pages, read twice a day
  JUZ_PAGES: 20,
  JUZ_A_DAY: 2,

  // ---------- The mushaf ----------
  _pageOf: null,
  pageOf(id) {
    if (!this._pageOf) {
      this._pageOf = new Uint16Array(6237);
      MUSHAF_PAGES.forEach((from, i) => this._pageOf.fill(i + 1, from));
    }
    return this._pageOf[id];
  },
  pageRange: p => [MUSHAF_PAGES[p - 1], (MUSHAF_PAGES[p] || 6237) - 1],
  pageShare(id) { const [a, b] = this.pageRange(this.pageOf(id)); return 1 / (b - a + 1); },
  ayahId: (surah, ayah) => MUSHAF_COUNTS.slice(0, surah - 1).reduce((s, n) => s + n, 0) + ayah,
  locate(id) {
    let surah = 1;
    while (id > MUSHAF_COUNTS[surah - 1]) { id -= MUSHAF_COUNTS[surah - 1]; surah++; }
    return { surah, ayah: id };
  },
  // Pages of a juz as printed: 20 each, the first has 21 and the last 23
  juzPages: j => [j === 1 ? 1 : (j - 1) * 20 + 2, j === 30 ? 604 : j * 20 + 1],

  // Memorizing goes from the last juz to the first, each one read downwards. Juz 27 begins at the start of
  // adh-Dhariyat instead of its 31st ayah, so the surah is learned whole.
  _order: null,
  order() {
    if (this._order) return this._order;
    const starts = [...MUSHAF_JUZ];
    starts[26] = this.ayahId(51, 1);
    this._order = [];
    for (let j = 30; j >= 1; j--) for (let id = starts[j - 1]; id < (starts[j] || 6237); id++) this._order.push(id);
    return this._order;
  },

  // ---------- What is memorized ----------
  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    return { weak: [], tafsir: [], ...(s || {}) };
  },
  write(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },
  toRecords() {
    const raw = localStorage.getItem(this.KEY);
    if (raw === null) return {};
    try { return { tesbit: JSON.parse(raw) }; } catch (e) { return {}; }
  },
  fromRecords(values) {
    if (values && values.tesbit) localStorage.setItem(this.KEY, JSON.stringify(values.tesbit));
  },
  logDays() {
    return Object.keys(STATE.db).filter(k => Array.isArray(STATE.db[k].hifz) && STATE.db[k].hifz.length).sort();
  },
  // 1 for every memorized ayah; `before` leaves out that day and the ones after it
  known(before) {
    const set = new Uint8Array(6237).fill(1, this.KNOWN[0], this.KNOWN[1] + 1);
    this.logDays().filter(k => !before || k < before).forEach(k => STATE.db[k].hifz.forEach(([a, b]) => set.fill(1, a, b + 1)));
    return set;
  },
  pages(ranges) {
    let n = 0;
    ranges.forEach(([a, b]) => { for (let id = a; id <= b; id++) n += this.pageShare(id); });
    return Math.round(n * 100) / 100;
  },
  // The parts of [a, b] not memorized yet
  missing(a, b, known) {
    const out = [];
    for (let id = a; id <= b; id++) {
      if (known[id]) continue;
      const last = out[out.length - 1];
      if (last && last[1] === id - 1) last[1] = id; else out.push([id, id]);
    }
    return out;
  },

  // The next portion: to the end of a page. Less than half a page is not a day's work, so it takes the next page
  // too, and a scrap left at the end of a juz is taken along.
  next(known) {
    const order = this.order();
    const i = order.findIndex(id => !known[id]);
    if (i < 0) return null;
    const run = [];
    for (let k = i; k < order.length && !known[order[k]] && order[k] === order[i] + (k - i); k++) run.push(order[k]);
    let share = 0;
    let end = 0;
    for (; end < run.length; end++) {
      share += this.pageShare(run[end]);
      if (share >= 0.5 && (run[end] === run[run.length - 1] || this.pageOf(run[end] + 1) !== this.pageOf(run[end]))) break;
    }
    end = Math.min(end, run.length - 1);
    if (end < run.length - 1 && this.pages([[run[end + 1], run[run.length - 1]]]) < 0.5) end = run.length - 1;
    return [run[0], run[end]];
  },
  // The rest of the surah the portion stops in, if it is short enough to finish today
  surahRest([, to], known) {
    const { surah } = this.locate(to);
    const end = this.ayahId(surah, MUSHAF_COUNTS[surah - 1]);
    const rest = this.missing(to + 1, end, known);
    return rest.length && this.pages(rest) <= 2 ? rest : null;
  },

  // ---------- Revision ----------
  // The newest pages, and two juz of everything older, going round from where the last day stopped
  revision(key) {
    const known = this.known(key);
    const recent = [];
    [...this.logDays()].filter(k => k < key).reverse().forEach(k => [...STATE.db[k].hifz].reverse().forEach(([a, b]) => {
      for (let p = this.pageOf(b); p >= this.pageOf(a); p--) if (recent.length < this.RECENT && !recent.includes(p)) recent.push(p);
    }));
    const old = [];
    for (let p = 1; p <= 604; p++) {
      const [a, b] = this.pageRange(p);
      let has = false;
      for (let id = a; id <= b && !has; id++) has = !!known[id];
      if (has && !recent.includes(p)) old.push(p);
    }
    const rev = (STATE.db[key] || {}).rev || {};
    const from = rev.s || this.revisionStart(key, old);
    const at = Math.max(0, old.findIndex(p => p >= from));
    const round = [...old.slice(at), ...old.slice(0, at)];
    const juz = Array.from({ length: this.JUZ_A_DAY }, (_, i) => round.slice(i * this.JUZ_PAGES, (i + 1) * this.JUZ_PAGES)).filter(x => x.length);
    return { recent: recent.sort((a, b) => a - b), juz, start: round[0], done: { r: rev.r || [], j: rev.j || [] } };
  },
  revisionStart(key, old) {
    const last = Object.keys(STATE.db).filter(k => k < key && STATE.db[k].rev && (STATE.db[k].rev.j || []).some(Boolean)).sort().pop();
    if (!last) return old[0];
    const { juz, done } = this.revision(last);
    const read = juz[done.j.lastIndexOf(1)] || [];
    return (read[read.length - 1] || 0) + 1;
  },

  // ---------- Tafsir ----------
  // Every surah in memory, even in part, needs its tafsir read or watched: today's surah, and one of those still
  // waiting (the ones learned here first, then the old ones from an-Nas on)
  tafsirPlan(key) {
    const { tafsir } = this.read();
    const surahs = ranges => [...new Set(ranges.flatMap(([a, b]) => {
      const from = this.locate(a).surah;
      return Array.from({ length: this.locate(b).surah - from + 1 }, (_, i) => from + i);
    }))];
    const today = (STATE.db[key] || {}).hifz || [];
    const next = this.next(this.known());
    const current = surahs(today.length ? today : next ? [next] : []);
    const learned = surahs(this.logDays().flatMap(k => STATE.db[k].hifz));
    const all = [...new Set([...current, ...learned, ...surahs([this.KNOWN]).reverse()])];
    return {
      current,
      waiting: all.find(n => !current.includes(n) && !tafsir.includes(n)),
      all: all.sort((a, b) => a - b),
      done: tafsir
    };
  },
  toggleTafsir(surah) {
    const s = this.read();
    s.tafsir = s.tafsir.includes(surah) ? s.tafsir.filter(n => n !== surah) : [...s.tafsir, surah];
    this.write(s);
    this.render();
  },

  // ---------- When it ends ----------
  forecast(key) {
    const known = this.known();
    let left = 0;
    for (let id = 1; id <= 6236; id++) if (!known[id]) left += this.pageShare(id);
    left = Math.round(left * 100) / 100;
    const today = ((STATE.db[key] || {}).hifz || []).length > 0;
    const date = pace => {
      const d = parseDateKey(key);
      d.setDate(d.getDate() + Math.ceil(left / pace) - (today ? 0 : 1));
      return d;
    };
    // Own pace: the last 30 days, missed ones included, once there is a week of it
    const from = parseDateKey(key);
    from.setDate(from.getDate() - 29);
    const first = this.logDays()[0];
    let pace = 0;
    if (first && first <= key) {
      const since = first > formatDateKey(from) ? first : formatDateKey(from);
      const days = Math.round((parseDateKey(key) - parseDateKey(since)) / 864e5) + 1;
      if (days >= 7) pace = this.pages(this.logDays().filter(k => k >= since && k <= key).flatMap(k => STATE.db[k].hifz)) / days;
    }
    return { left, done: Math.round((604 - left) * 10) / 10, plan: left ? date(1) : null, own: left && pace > 0 ? date(pace) : null, pace };
  },

  // ---------- Changes ----------
  key: () => formatDateKey(STATE.activeDate),
  save(key, change, kind, count) {
    const day = StorageManager.getDayState(key);
    change(day);
    StorageManager.saveDayState(key, day);
    if (kind) Reading.set(kind, count(day));
    this.render();
  },
  add(a, b) {
    const parts = this.missing(a, b, this.known());
    if (!parts.length) return false;
    this.save(this.key(), day => { day.hifz = [...(day.hifz || []), ...parts]; }, 'hifz', day => this.pages(day.hifz));
    return true;
  },
  remove(i) {
    this.save(this.key(), day => {
      day.hifz = day.hifz.filter((_, k) => k !== i);
      if (!day.hifz.length) delete day.hifz;
    }, 'hifz', day => this.pages(day.hifz || []));
  },
  tickRevision(list, i, on) {
    const key = this.key();
    const plan = this.revision(key);
    this.save(key, day => {
      const rev = { s: plan.start, r: [0, 0], j: [0, 0], ...(day.rev || {}) };
      rev[list] = rev[list].map((v, k) => (k === i ? Number(on) : v));
      if ([...rev.r, ...rev.j].some(Boolean)) day.rev = rev; else delete day.rev;
    }, list === 'j' ? 'quran' : null, day => plan.juz.reduce((n, pages, k) => n + (day.rev && day.rev.j[k] ? pages.length : 0), 0));
  },
  toggleWeak(page) {
    const s = this.read();
    s.weak = s.weak.includes(page) ? s.weak.filter(p => p !== page) : [...s.weak, page].sort((a, b) => a - b);
    this.write(s);
    this.render();
  },

  // ---------- Screen ----------
  t: () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en,
  surahName: n => (MUSHAF_NAMES[STATE.language] || MUSHAF_NAMES.en)[n - 1],
  label([a, b]) {
    const from = this.locate(a);
    const to = this.locate(b);
    return from.surah === to.surah
      ? `${this.surahName(from.surah)} ${from.ayah === to.ayah ? from.ayah : `${from.ayah}–${to.ayah}`}`
      : `${this.surahName(from.surah)} ${from.ayah} – ${this.surahName(to.surah)} ${to.ayah}`;
  },
  pageLabel(a, b) { return this.t().tes_page.replace('{p}', a === b ? a : `${a}–${b}`); },
  // [542, 543, 602] → "542–543, 602"
  pageList(pages) {
    const runs = [];
    pages.forEach(p => { const l = runs[runs.length - 1]; if (l && l[1] === p - 1) l[1] = p; else runs.push([p, p]); });
    return this.t().tes_page.replace('{p}', runs.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', '));
  },
  surahSpan(pages) {
    const name = p => this.surahName(this.locate(this.pageRange(p)[0]).surah);
    const a = name(pages[0]);
    const b = this.surahName(this.locate(this.pageRange(pages[pages.length - 1])[1]).surah);
    return a === b ? a : `${a} – ${b}`;
  },
  date: d => d.toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }),
  peek() {
    const { done } = this.forecast(this.key());
    return this.t().tes_peek.replace('{n}', Math.floor(done));
  },

  render() {
    const root = document.getElementById('tesbit-root');
    if (!root || root.closest('.mod-pane').hidden) return;
    const dict = this.t();
    const key = this.key();
    const log = (STATE.db[key] || {}).hifz || [];
    const known = this.known();
    const next = this.next(known);
    const f = this.forecast(key);
    const rev = this.revision(key);
    const { weak } = this.read();
    const taf = this.tafsirPlan(key);
    const tafRow = (n, sub) => check(`data-tes-tafsir="${n}"`, taf.done.includes(n), dict.tes_taf_of.replace('{s}', this.surahName(n)), sub);
    const check = (attr, on, title, sub) => `
      <label class="habit-row"><input type="checkbox" ${attr}${on ? ' checked' : ''}><span class="check"></span>
        <span class="habit-text"><strong>${escapeHTML(title)}</strong><small>${escapeHTML(sub)}</small></span></label>`;

    const rest = next && this.surahRest(log.length ? [0, next[0] - 1] : next, known);
    const restBtn = rest ? `<button type="button" class="btn btn-secondary btn-sm" data-tes-rest="${rest[0][0]}-${rest[rest.length - 1][1]}">${
      escapeHTML(dict.tes_finish.replace('{s}', this.surahName(this.locate(rest[0][0]).surah)).replace('{n}', rest.reduce((n, [a, b]) => n + b - a + 1, 0)))}</button>` : '';

    root.innerHTML = `
      <section class="card tes-hero">
        <div class="tes-hero-main"><b>${Math.floor(f.done)}<small> / 604</small></b><span>${escapeHTML(dict.tes_memorized)}</span></div>
        <div class="tes-hero-date"><span>${escapeHTML(f.plan ? dict.tes_finish_date : dict.tes_complete)}</span>${f.plan ? `<b>${escapeHTML(this.date(f.plan))}</b>` : ''}
          ${f.own ? `<small>${escapeHTML(dict.tes_own.replace('{d}', this.date(f.own)).replace('{n}', (Math.round(f.pace * 10) / 10).toLocaleString(appLocale())))}</small>` : ''}</div>
        <div class="read-bar"><span style="width:${(f.done / 604) * 100}%"></span></div>
      </section>

      <div class="tes-cols">
      <section class="card">
        <div class="card-head card-head--row"><h2>${escapeHTML(dict.tes_today)}</h2><small class="muted">${escapeHTML(parseDateKey(key).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', weekday: 'long' }))}</small></div>
        ${log.map((r, i) => check(`data-tes-undo="${i}"`, true, this.label(r), this.pageLabel(this.pageOf(r[0]), this.pageOf(r[1])))).join('')}
        ${!log.length && next ? `${check(`data-tes-add="${next.join('-')}"`, false, this.label(next), this.pageLabel(this.pageOf(next[0]), this.pageOf(next[1])))}
          <p class="tes-tip">${escapeHTML(dict.tes_tip)}</p>` : ''}
        ${log.length && next ? `<p class="tes-tip">${escapeHTML(dict.tes_tomorrow)} <b>${escapeHTML(this.label(next))}</b></p>` : ''}
        ${next ? `<div class="tes-actions">${restBtn}<button type="button" class="btn btn-secondary btn-sm" data-tes-form><svg class="icon"><use href="#i-plus"/></svg>${escapeHTML(dict.tes_more)}</button></div>
        <form class="read-form" id="tes-form" hidden>
          <label class="read-field"><span>${escapeHTML(dict.tes_surah)}</span><select name="surah"></select></label>
          <div class="tes-ayahs">
            <label class="read-field"><span>${escapeHTML(dict.tes_from)}</span><input name="from" type="number" inputmode="numeric" min="1" required></label>
            <label class="read-field"><span>${escapeHTML(dict.tes_to)}</span><input name="to" type="number" inputmode="numeric" min="1" required></label>
          </div>
          <p class="tes-tip" id="tes-form-msg" role="status"></p>
          <div class="read-form-actions"><button type="button" class="btn btn-secondary btn-sm" data-tes-form>${escapeHTML(dict.read_cancel)}</button><button type="submit" class="btn btn-primary btn-sm">${escapeHTML(dict.tes_add)}</button></div>
        </form>` : ''}
      </section>

      <section class="card">
        <div class="card-head"><h2>${escapeHTML(dict.tes_rev)}</h2></div>
        ${rev.juz.map((pages, i) => check(`data-tes-rev="j-${i}"`, rev.done.j[i], dict.tes_juz_n.replace('{n}', i + 1), `${this.pageList(pages)} · ${this.surahSpan(pages)}`)).join('')}
        ${rev.recent.length ? [0, 1].map(i => check(`data-tes-rev="r-${i}"`, rev.done.r[i], dict.tes_recent.replace('{n}', rev.recent.length).replace('{i}', i + 1), this.pageList(rev.recent))).join('')
          : `<p class="tes-tip">${escapeHTML(dict.tes_recent_none)}</p>`}
        ${weak.length ? `<h3 class="tes-sub">${escapeHTML(dict.tes_weak)}</h3>${weak.map(p => `
          <div class="tes-weak"><span><b>${escapeHTML(this.pageLabel(p, p))}</b> ${escapeHTML(this.label(this.pageRange(p)))}</span><button type="button" class="link-btn" data-tes-weak="${p}">${escapeHTML(dict.tes_strong)}</button></div>`).join('')}` : ''}
      </section>
      </div>

      <section class="card">
        <div class="card-head card-head--row"><h2>${escapeHTML(dict.tes_taf)}</h2><small class="muted">${escapeHTML(dict.tes_taf_count.replace('{n}', taf.all.filter(n => taf.done.includes(n)).length).replace('{t}', taf.all.length))}</small></div>
        ${taf.current.map(n => tafRow(n, dict.tes_taf_today)).join('')}
        ${taf.waiting ? tafRow(taf.waiting, dict.tes_taf_waiting) : ''}
        <h3 class="tes-sub">${escapeHTML(dict.tes_taf_all)}</h3>
        <div class="tes-surahs">${taf.all.map(n => `<button type="button" class="tes-pg${taf.done.includes(n) ? ' is-full' : ''}" data-tes-tafsir="${n}" aria-pressed="${taf.done.includes(n)}">${escapeHTML(this.surahName(n))}</button>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><h2>${escapeHTML(dict.tes_map)}</h2><p>${escapeHTML(dict.tes_map_hint)}</p></div>
        <div class="tes-map">${Array.from({ length: 30 }, (_, i) => {
          const j = i + 1;
          const [p1, p2] = this.juzPages(j);
          const a = this.pageRange(p1)[0];
          const b = this.pageRange(p2)[1];
          const pct = Math.round(100 - (this.pages(this.missing(a, b, known)) / (p2 - p1 + 1)) * 100);
          return `<button type="button" class="tes-juz${pct === 100 ? ' is-full' : ''}" data-tes-juz="${j}" aria-pressed="${this.openJuz === j}" style="--p:${pct}%" aria-label="${escapeHTML(dict.tes_juz.replace('{n}', j))}, ${pct}%"><b>${j}</b></button>`;
        }).join('')}</div>
        ${this.openJuz ? `<h3 class="tes-sub">${escapeHTML(dict.tes_juz.replace('{n}', this.openJuz))}</h3><div class="tes-pages">${(() => {
          const [p1, p2] = this.juzPages(this.openJuz);
          return Array.from({ length: p2 - p1 + 1 }, (_, i) => p1 + i).map(p => {
            const [a, b] = this.pageRange(p);
            const full = !this.missing(a, b, known).length;
            const isWeak = weak.includes(p);
            return `<button type="button" class="tes-pg${full ? ' is-full' : ''}${isWeak ? ' is-weak' : ''}" ${full ? `data-tes-weak="${p}" aria-pressed="${isWeak}"` : 'disabled'} title="${escapeHTML(this.label([a, b]))}">${p}</button>`;
          }).join('');
        })()}</div>` : ''}
      </section>`;
  },

  fillForm() {
    const form = document.getElementById('tes-form');
    const known = this.known();
    const next = this.next(known);
    const seen = new Set();
    this.order().forEach(id => { if (!known[id]) seen.add(this.locate(id).surah); });
    form.elements.surah.innerHTML = [...seen].map(n => `<option value="${n}">${n}. ${escapeHTML(this.surahName(n))}</option>`).join('');
    form.elements.surah.value = this.locate(next[0]).surah;
    this.fillAyahs();
  },
  // First missing ayah of the chosen surah to its end
  fillAyahs() {
    const { surah, from, to } = document.getElementById('tes-form').elements;
    const n = Number(surah.value);
    const count = MUSHAF_COUNTS[n - 1];
    const gap = this.missing(this.ayahId(n, 1), this.ayahId(n, count), this.known())[0];
    from.max = to.max = count;
    from.value = this.locate(gap[0]).ayah;
    to.value = this.locate(gap[1]).ayah;
  },

  open() {
    document.querySelector('[data-tab="modules-tab"]').click();
    UIController.openModule('tesbit');
  },

  setup() {
    const root = document.getElementById('tesbit-root');
    if (!root) return;
    root.addEventListener('change', e => {
      const d = e.target.dataset;
      if (d.tesAdd) this.add(...d.tesAdd.split('-').map(Number));
      else if (d.tesUndo) this.remove(Number(d.tesUndo));
      else if (d.tesRev) this.tickRevision(d.tesRev[0], Number(d.tesRev.slice(2)), e.target.checked);
      else if (d.tesTafsir) this.toggleTafsir(Number(d.tesTafsir));
      else if (e.target.name === 'surah') this.fillAyahs();
    });
    root.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const d = btn.dataset;
      if (d.tesRest) this.add(...d.tesRest.split('-').map(Number));
      else if (d.tesWeak) this.toggleWeak(Number(d.tesWeak));
      else if (d.tesTafsir) this.toggleTafsir(Number(d.tesTafsir));
      else if (d.tesJuz) { this.openJuz = this.openJuz === Number(d.tesJuz) ? null : Number(d.tesJuz); this.render(); }
      else if ('tesForm' in d) {
        const form = document.getElementById('tes-form');
        form.hidden = !form.hidden;
        if (!form.hidden) this.fillForm();
      }
    });
    root.addEventListener('submit', e => {
      e.preventDefault();
      const { surah, from, to } = e.target.elements;
      const n = Number(surah.value);
      const a = Number(from.value);
      const b = Number(to.value);
      const ok = a >= 1 && b >= a && b <= MUSHAF_COUNTS[n - 1];
      if (!ok || !this.add(this.ayahId(n, a), this.ayahId(n, b))) {
        document.getElementById('tes-form-msg').textContent = ok ? this.t().tes_already : this.t().tes_bad;
      }
    });
    // A tap on the memorization and revision routines opens the module; their check box still ticks by hand
    ['daily_hifz', 'quran_devotion'].forEach(routine => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      row.classList.add('has-sheet');
      row.addEventListener('click', e => {
        if (e.target.closest('input, .check')) return;
        e.preventDefault();
        this.open();
      });
    });
  }
};
