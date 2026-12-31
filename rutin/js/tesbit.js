// ================= TESBIT: MEMORIZING THE QURAN =================
// A page of new memorization a day plus the revision that keeps the rest. What was memorized and revised goes
// into the day's record (hifz: ayah ranges, rev: ticks), so it syncs with the routines; weak pages and the surahs whose tafsir is done are kept here.
const Tesbit = {
  KEY: 'hrt_tesbit',
  START: '2027-01-01',
  KNOWN: [5105, 6236],   // memorized before the module: al-Mujadila to an-Nas
  RECENT: 10,            // the newest pages, read twice a day
  JUZ_PAGES: 20,
  JUZ_A_DAY: 2,
  folds: {},             // which drop-downs are open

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
    return Object.keys(STATE.db).filter(k => k >= this.START && Array.isArray(STATE.db[k].hifz) && STATE.db[k].hifz.length).sort();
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
    const last = Object.keys(STATE.db).filter(k => k >= this.START && k < key && STATE.db[k].rev && (STATE.db[k].rev.j || []).some(Boolean)).sort().pop();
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
    const current = key < this.START ? [] : surahs(today.length ? today : next ? [next] : []);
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
    if (key < this.START) key = this.START;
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

  render() {
    const root = document.getElementById('tesbit-root');
    if (!root || !root.closest('.tab-pane').classList.contains('active-pane')) return;
    const dict = this.t();
    const e = escapeHTML;
    // Before the first day the screen shows that day's plan, with nothing to tick yet
    const early = this.key() < this.START;
    const key = early ? this.START : this.key();
    const log = (STATE.db[key] || {}).hifz || [];
    const known = this.known();
    const next = this.next(known);
    const f = this.forecast(key);
    const rev = this.revision(key);
    const { weak } = this.read();
    const taf = this.tafsirPlan(this.key());
    const day = parseDateKey(key).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', weekday: 'long' });
    const tick = (attr, on, label) => `<label class="tes-tick"><input type="checkbox" ${attr}${on ? ' checked' : ''}${early && !attr.includes('tafsir') ? ' disabled' : ''} aria-label="${e(label)}"><span class="check"></span></label>`;
    const row = (title, sub, ticks) => `<div class="tes-row"><span class="habit-text"><strong>${e(title)}</strong><small>${e(sub)}</small></span>${ticks}</div>`;
    const tafRow = (n, sub) => {
      const title = dict.tes_taf_of.replace('{s}', this.surahName(n));
      return row(title, sub, tick(`data-tes-tafsir="${n}"`, taf.done.includes(n), title));
    };
    const fold = (id, title, count, body) => `<details class="tes-fold" data-tes-fold="${id}"${this.folds[id] ? ' open' : ''}>
      <summary><span>${e(title)}</span><small>${e(count)}</small><svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>${body}</details>`;
    // The portion in large: surah, ayahs and page, with the Arabic name beside it
    const portion = r => {
      const from = this.locate(r[0]);
      const to = this.locate(r[1]);
      const one = from.surah === to.surah;
      const ayahs = one ? dict.tes_ayahs.replace('{a}', from.ayah === to.ayah ? from.ayah : `${from.ayah}–${to.ayah}`) : this.label(r);
      return `<div class="tes-portion"><div><strong>${e(one ? this.surahName(from.surah) : `${this.surahName(from.surah)} – ${this.surahName(to.surah)}`)}</strong>
        <span>${e(ayahs)} · ${e(this.pageLabel(this.pageOf(r[0]), this.pageOf(r[1])))}</span></div>${STATE.language === 'ar' ? '' : `<b lang="ar" dir="rtl">${MUSHAF_NAMES.ar[from.surah - 1]}</b>`}</div>`;
    };

    const rest = next && !early && this.surahRest(log.length ? [0, next[0] - 1] : next, known);
    const juzPct = j => {
      const [p1, p2] = this.juzPages(j);
      return Math.round(100 - (this.pages(this.missing(this.pageRange(p1)[0], this.pageRange(p2)[1], known)) / (p2 - p1 + 1)) * 100);
    };
    const juz = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, pct: juzPct(i + 1) }));
    const ticks = [...rev.juz.map((_, i) => rev.done.j[i]), ...(rev.recent.length ? [0, 1].map(i => rev.done.r[i]) : [])];
    const scroll = root.querySelector('.tes-list')?.scrollTop || 0;

    root.innerHTML = `
      <section class="tes-hero">
        <div class="tes-hero-top">
          <div><b>${Math.floor(f.done)}<small> / 604</small></b><span>${e(dict.tes_memorized)}</span></div>
          <div class="tes-hero-date"><span>${e(f.plan ? dict.tes_finish_date : dict.tes_complete)}</span>${f.plan ? `<b>${e(this.date(f.plan))}</b>` : ''}</div>
        </div>
        <div class="tes-strip" aria-hidden="true">${juz.map(j => `<i style="--p:${j.pct}%"></i>`).join('')}</div>
        ${f.own ? `<p>${e(dict.tes_own.replace('{d}', this.date(f.own)).replace('{n}', (Math.round(f.pace * 10) / 10).toLocaleString(appLocale())))}</p>` : ''}
      </section>

      <div class="tes-cols">
      <div class="tes-col">
      <section class="card tes-today">
        <div class="card-head card-head--row"><h2>${e(early ? dict.tes_first : dict.tes_today)}</h2><small class="muted">${e(day)}</small></div>
        ${log.map((r, i) => `<div class="tes-done">${portion(r)}<div class="tes-done-bar"><span><svg class="icon" aria-hidden="true"><use href="#i-check-mark"/></svg>${e(dict.tes_add)}</span><button type="button" class="link-btn" data-tes-undo="${i}">${e(dict.tes_undo)}</button></div></div>`).join('')}
        ${!log.length && next ? `${portion(next)}
          <button type="button" class="btn btn-primary tes-main" data-tes-add="${next.join('-')}"${early ? ' disabled' : ''}>${e(early ? dict.tes_starts.replace('{d}', day) : dict.tes_add)}</button>
          <p class="tes-tip">${e(dict.tes_tip)}</p>` : ''}
        ${log.length && next ? `<p class="tes-tip">${e(dict.tes_tomorrow)} <b>${e(this.label(next))}</b></p>` : ''}
        ${next && !early ? `<div class="tes-actions">${rest ? `<button type="button" class="btn btn-secondary btn-sm" data-tes-rest="${rest[0][0]}-${rest[rest.length - 1][1]}">${
          e(dict.tes_finish.replace('{s}', this.surahName(this.locate(rest[0][0]).surah)).replace('{n}', rest.reduce((n, [a, b]) => n + b - a + 1, 0)))}</button>` : ''}<button type="button" class="btn btn-secondary btn-sm" data-tes-form><svg class="icon"><use href="#i-plus"/></svg>${e(dict.tes_more)}</button></div>
        <form class="read-form" id="tes-form" hidden>
          <label class="read-field"><span>${e(dict.tes_surah)}</span><select name="surah"></select></label>
          <div class="tes-ayahs">
            <label class="read-field"><span>${e(dict.tes_from)}</span><input name="from" type="number" inputmode="numeric" min="1" required></label>
            <label class="read-field"><span>${e(dict.tes_to)}</span><input name="to" type="number" inputmode="numeric" min="1" required></label>
          </div>
          <p class="tes-tip" id="tes-form-msg" role="status"></p>
          <div class="read-form-actions"><button type="button" class="btn btn-secondary btn-sm" data-tes-form>${e(dict.read_cancel)}</button><button type="submit" class="btn btn-primary btn-sm">${e(dict.tes_add)}</button></div>
        </form>` : ''}
      </section>

      <section class="card tes-tafsir">
        <div class="card-head"><h2>${e(dict.tes_taf)}</h2></div>
        ${taf.current.map(n => tafRow(n, dict.tes_taf_today)).join('')}
        ${taf.waiting ? tafRow(taf.waiting, dict.tes_taf_waiting) : ''}
        ${fold('taf', dict.tes_taf_all, dict.tes_taf_count.replace('{n}', taf.all.filter(n => taf.done.includes(n)).length).replace('{t}', taf.all.length),
          `<div class="tes-list">${taf.all.map(n => `<label><input type="checkbox" data-tes-tafsir="${n}"${taf.done.includes(n) ? ' checked' : ''}><span class="check"></span><span>${e(this.surahName(n))}</span></label>`).join('')}</div>`)}
      </section>
      </div>

      <div class="tes-col">
      <section class="card tes-rev">
        <div class="card-head card-head--row"><h2>${e(early ? dict.tes_first_rev : dict.tes_rev)}</h2>${early ? '' : `<small class="read-sum${ticks.every(Boolean) ? ' is-done' : ''}">${ticks.filter(Boolean).length}/${ticks.length}</small>`}</div>
        ${rev.juz.map((pages, i) => row(this.surahSpan(pages), `${dict.tes_juz_n.replace('{n}', i + 1)} · ${this.pageList(pages)}`, tick(`data-tes-rev="j-${i}"`, rev.done.j[i], this.surahSpan(pages)))).join('')}
        ${rev.recent.length ? row(dict.tes_recent.replace('{n}', rev.recent.length), `${dict.tes_twice} · ${this.pageList(rev.recent)}`,
          [0, 1].map(i => tick(`data-tes-rev="r-${i}"`, rev.done.r[i], `${dict.tes_recent.replace('{n}', rev.recent.length)}, ${i + 1}`)).join(''))
          : `<p class="tes-tip">${e(dict.tes_recent_none)}</p>`}
        ${weak.length ? `<h3 class="tes-sub">${e(dict.tes_weak)}</h3>${weak.map(p => `
          <div class="tes-row"><span class="habit-text"><strong>${e(this.label(this.pageRange(p)))}</strong><small>${e(this.pageLabel(p, p))}</small></span><button type="button" class="link-btn" data-tes-weak="${p}">${e(dict.tes_strong)}</button></div>`).join('')}` : ''}
      </section>

      <section class="card tes-mapcard">
        ${fold('map', dict.tes_map, dict.tes_map_count.replace('{n}', juz.filter(j => j.pct === 100).length), `
        <p class="tes-tip">${e(dict.tes_map_hint)}</p>
        <div class="tes-map">${juz.map(j => `<button type="button" class="tes-juz${j.pct === 100 ? ' is-full' : ''}" data-tes-juz="${j.n}" aria-pressed="${this.openJuz === j.n}" style="--p:${j.pct}%" aria-label="${e(dict.tes_juz.replace('{n}', j.n))}, ${j.pct}%"><b>${j.n}</b></button>`).join('')}</div>
        ${this.openJuz ? `<h3 class="tes-sub">${e(dict.tes_juz.replace('{n}', this.openJuz))}</h3><div class="tes-pages">${(() => {
          const [p1, p2] = this.juzPages(this.openJuz);
          return Array.from({ length: p2 - p1 + 1 }, (_, i) => p1 + i).map(p => {
            const [a, b] = this.pageRange(p);
            const full = !this.missing(a, b, known).length;
            const isWeak = weak.includes(p);
            return `<button type="button" class="tes-pg${full ? ' is-full' : ''}${isWeak ? ' is-weak' : ''}" ${full ? `data-tes-weak="${p}" aria-pressed="${isWeak}"` : 'disabled'} title="${e(this.label([a, b]))}">${p}</button>`;
          }).join('');
        })()}</div>` : ''}`)}
      </section>
      </div>
      </div>`;
    root.querySelector('.tes-list').scrollTop = scroll;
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
    UIController.showTab('tesbit-tab');
  },

  setup() {
    const root = document.getElementById('tesbit-root');
    if (!root) return;
    root.addEventListener('change', e => {
      const d = e.target.dataset;
      if (d.tesRev) this.tickRevision(d.tesRev[0], Number(d.tesRev.slice(2)), e.target.checked);
      else if (d.tesTafsir) this.toggleTafsir(Number(d.tesTafsir));
      else if (e.target.name === 'surah') this.fillAyahs();
    });
    root.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const d = btn.dataset;
      if (d.tesAdd || d.tesRest) this.add(...(d.tesAdd || d.tesRest).split('-').map(Number));
      else if (d.tesUndo) this.remove(Number(d.tesUndo));
      else if (d.tesWeak) this.toggleWeak(Number(d.tesWeak));
      else if (d.tesJuz) { this.openJuz = this.openJuz === Number(d.tesJuz) ? null : Number(d.tesJuz); this.render(); }
      else if ('tesForm' in d) {
        const form = document.getElementById('tes-form');
        form.hidden = !form.hidden;
        if (!form.hidden) this.fillForm();
      }
    });
    root.addEventListener('toggle', e => {
      if (e.target.dataset.tesFold) this.folds[e.target.dataset.tesFold] = e.target.open;
    }, true);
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
