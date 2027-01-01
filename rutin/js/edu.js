// ================= EDUCATION: THE SIX-MONTH LEARNING PLAN =================
// What is done on a day lives in that day's record (learn: {type, done, made, sec}) and syncs with it. The plan's
// settings and the notes are kept here. The book itself belongs to Reading and the English video to its routine.
const Edu = {
  KEY: 'hrt_learn',
  TIMER_KEY: 'hrt_learn_timer', // this device only
  WEEKS: 26,
  LATE_WEEK: 14,                // after three months the later subjects open
  TOPICS: ['siyer', 'sahabe', 'yonetim', 'fikih'],
  LATER: ['siir', 'tarih', 'devlet', 'finans', 'mba'],
  view: 'today',
  folds: {},
  draft: {},
  find: { q: '', topic: '' },

  // ---------- Stored ----------
  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    return {
      ...s,
      start: s.start || '',
      at: { commute: '18:15', study: '20:15', ...s.at },
      min: { video: 45, arabic: 45, talk: 15, topic: 30, speak: 10, ...s.min },
      // By weekday, Sunday first
      days: Array.isArray(s.days) && s.days.length === 7 ? s.days : ['review', 'siyer', 'yonetim', 'fikih', 'yonetim', 'siyer', 'fikih'],
      notes: Array.isArray(s.notes) ? s.notes : []
    };
  },
  write(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },
  // Every note is a record of its own, so notes written on two devices are both kept
  toRecords() {
    if (localStorage.getItem(this.KEY) === null) return {};
    const { notes, ...learn } = this.read();
    return { learn, ...Object.fromEntries(notes.map(n => [`learn_note_${n.id}`, n])) };
  },
  fromRecords(values) {
    if (!values || !values.learn) return;
    const notes = Object.keys(values).filter(k => k.startsWith('learn_note_')).map(k => values[k]);
    localStorage.setItem(this.KEY, JSON.stringify({ ...values.learn, notes }));
  },

  // ---------- The plan ----------
  t: () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en,
  key: () => formatDateKey(STATE.activeDate),
  shift(key, days) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + days);
    return formatDateKey(d);
  },
  week(s, key) { return s.start && key >= s.start ? Math.floor(Math.round((parseDateKey(key) - parseDateKey(s.start)) / 864e5) / 7) + 1 : 0; },
  phase(week) { return week >= this.LATE_WEEK ? 3 : week >= 2 ? 2 : 1; },
  log: key => (STATE.db[key] || {}).learn || {},
  tasks(s, key) {
    const { type } = this.log(key);
    const week = this.week(s, key);
    if (!week || type === 'break') return [];
    if (type === 'tired') return [{ id: 'speak', min: s.min.speak, at: '' }];
    const later = n => {
      const [h, m] = s.at.study.split(':').map(Number);
      const t = (h * 60 + m + n) % 1440;
      return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    const list = [
      { id: 'video', min: s.min.video, at: s.at.commute },
      { id: 'arabic', min: s.min.arabic, at: later(0) },
      { id: 'talk', min: s.min.talk, at: later(s.min.arabic) }
    ];
    if (week > 1) list.push({ id: 'topic', min: s.min.topic, at: later(s.min.arabic + s.min.talk), topic: s.days[parseDateKey(key).getDay()] });
    return list;
  },
  isDone(key, id) {
    return id === 'video' ? (STATE.db[key] || {}).english_video === true : !!(this.log(key).done || {})[id];
  },
  isMade(key, id) { return !!(this.log(key).made || {})[id]; },
  // Days in a row with everything done. A break day is passed over, and today only adds once it is complete.
  streak(s, todayKey) {
    let n = 0;
    for (let k = todayKey; s.start && k >= s.start; k = this.shift(k, -1)) {
      if (this.log(k).type === 'break') continue;
      if (this.tasks(s, k).every(t => this.isDone(k, t.id) || this.isMade(k, t.id))) n++;
      else if (k !== todayKey) break;
    }
    return n;
  },
  // On Saturday: what was left undone from Monday to Friday
  missed(s, key) {
    if (parseDateKey(key).getDay() !== 6) return [];
    return [5, 4, 3, 2, 1].map(n => this.shift(key, -n))
      .flatMap(k => this.tasks(s, k).filter(t => !this.isDone(k, t.id)).map(t => ({ ...t, key: k })));
  },
  // Notes come back the next day and a week later
  due(s, key) { return s.notes.filter(n => [1, 7].some(d => this.shift(n.date, d) === key)); },
  search(s, { q, topic }) {
    const low = x => String(x).toLocaleLowerCase(appLocale());
    return s.notes.filter(n => (!topic || n.topic === topic) && (!q.trim() || low(n.text).includes(low(q.trim()))))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  },

  // ---------- Changes ----------
  change(key, fn) {
    const day = StorageManager.getDayState(key);
    const learn = { ...day.learn };
    fn(learn);
    day.learn = learn;
    StorageManager.saveDayState(key, day);
  },
  tick(id, on) {
    const key = this.key();
    const t = this.timer();
    if (t && t.id === id && t.key === key) this.pause();
    if (id === 'video') {
      const cb = document.querySelector('#today-tab .task-checkbox[data-key="english_video"]');
      if (cb && cb.checked !== on) cb.click();
    } else {
      AudioFeedback.playClick(on);
      this.change(key, l => { l.done = { ...l.done, [id]: on }; });
      // The day's pages are part of this task: log the target unless pages were entered by hand
      const book = Reading.read();
      if (id === 'arabic' && on && book.book && !(Number(STATE.db[key].book_pages) > 0)) Reading.set('book', book.targets.book);
    }
    this.render();
  },

  // ---------- Timer: one at a time, and it goes on while the app is closed ----------
  timer() { try { return JSON.parse(localStorage.getItem(this.TIMER_KEY)); } catch (e) { return null; } },
  limit(key, id) { return (this.tasks(this.read(), key).find(t => t.id === id) || { min: 0 }).min * 60; },
  spent(key, id) {
    const t = this.timer();
    const sec = Number((this.log(key).sec || {})[id]) || 0;
    const live = t && t.key === key && t.id === id ? Math.max(0, Math.round((Date.now() - t.from) / 1000)) : 0;
    return Math.max(sec, Math.min(this.limit(key, id), sec + live));
  },
  pause() {
    const t = this.timer();
    if (!t) return;
    const sec = this.spent(t.key, t.id);
    localStorage.removeItem(this.TIMER_KEY);
    this.change(t.key, l => { l.sec = { ...l.sec, [t.id]: sec }; });
  },
  play(id) {
    const key = this.key();
    const t = this.timer();
    const same = t && t.id === id && t.key === key;
    this.pause();
    if (!same) localStorage.setItem(this.TIMER_KEY, JSON.stringify({ id, key, from: Date.now() }));
    this.render();
  },
  clock(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; },
  beat() {
    const t = this.timer();
    if (!t || !STATE.authenticated) return;
    const left = this.limit(t.key, t.id) - this.spent(t.key, t.id);
    if (left <= 0) {
      this.pause();
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      AudioFeedback.playClick();
      this.refresh();
      return;
    }
    const el = t.key === this.key() && document.querySelector(`#edu-root [data-edu-clock="${t.id}"]`);
    if (el) el.textContent = this.clock(left);
  },

  // ---------- Screen ----------
  topicName(id) { return this.t()[`edu_topic_${id}`] || id; },
  options(ids, chosen) { return ids.map(id => `<option value="${id}"${id === chosen ? ' selected' : ''}>${escapeHTML(this.topicName(id))}</option>`).join(''); },
  date: (key, o = { day: 'numeric', month: 'long' }) => parseDateKey(key).toLocaleDateString(appLocale(), o),
  // Called when something else changed: never while a field here is being typed in
  refresh() {
    const a = document.activeElement;
    const root = document.getElementById('edu-root');
    if (root && root.contains(a) && a.matches('textarea, select, input:not([type="checkbox"]):not([type="radio"])')) return;
    this.render();
  },

  render() {
    const root = document.getElementById('edu-root');
    if (!root || !root.closest('.tab-pane').classList.contains('active-pane')) return;
    const dict = this.t();
    const s = this.read();
    root.innerHTML = `
      <div class="segmented">${['today', 'books', 'notes', 'settings'].map(v =>
        `<button type="button" data-edu-view="${v}"${v === this.view ? ' class="active" aria-pressed="true"' : ' aria-pressed="false"'}>${escapeHTML(dict[`edu_view_${v}`])}</button>`).join('')}</div>
      ${this[`${this.view}View`](s, dict)}`;
    if (this.view === 'notes') this.renderNotes(s);
  },

  todayView(s, dict) {
    const e = escapeHTML;
    const key = this.key();
    if (!s.start) {
      return `<form class="card mos-form" data-edu-start><h2>${e(dict.edu_start_title)}</h2><p class="muted">${e(dict.edu_start_desc)}</p>
        <label class="read-field"><span>${e(dict.edu_start)}</span><input type="date" name="start" value="${formatDateKey(STATE.todayDate)}" required></label>
        <button type="submit" class="btn btn-primary btn-block">${e(dict.edu_start_btn)}</button></form>`;
    }
    const week = this.week(s, key);
    if (!week) return `<section class="card"><h2>${e(dict.edu_starts_on.replace('{d}', this.date(s.start, { day: 'numeric', month: 'long', weekday: 'long' })))}</h2></section>`;

    const type = this.log(key).type || 'normal';
    const tasks = this.tasks(s, key);
    const running = this.timer();
    const done = tasks.filter(t => this.isDone(key, t.id)).length;
    const tick = (attr, on, label) => `<label class="tes-tick"><input type="checkbox" ${attr}${on ? ' checked' : ''} aria-label="${e(label)}"><span class="check"></span></label>`;
    const title = t => (t.id === 'topic' ? this.topicName(t.topic) : dict[`edu_task_${t.id}`]);
    const fold = (id, name, count, body) => `<details class="tes-fold" data-edu-fold="${id}"${this.folds[id] ? ' open' : ''}>
      <summary><span>${e(name)}</span><small>${e(count)}</small><svg class="icon" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>${body}</details>`;

    const card = t => {
      const on = this.isDone(key, t.id);
      const live = running && running.id === t.id && running.key === key;
      const spent = this.spent(key, t.id);
      const left = Math.max(0, t.min * 60 - spent);
      const steps = dict[t.topic === 'review' ? 'edu_steps_review' : `edu_steps_${t.id}`].split('|');
      const noteTopic = { video: 'english', talk: 'english', speak: 'english', arabic: 'arabic' }[t.id] || t.topic;
      return `<section class="card edu-task${on ? ' is-done' : ''}">
        <div class="edu-task-head"><span class="habit-text"><strong>${e(title(t))}</strong><small>${e([t.at, dict.edu_min.replace('{n}', t.min)].filter(Boolean).join(' · '))}</small></span>
          ${tick(`data-edu-tick="${t.id}"`, on, title(t))}</div>
        ${on ? '' : `<button type="button" class="btn ${live ? 'btn-primary' : 'btn-secondary'} edu-timer" data-edu-play="${t.id}"${left ? '' : ' disabled'}>
          <b data-edu-clock="${t.id}">${this.clock(left)}</b><span>${e(!left ? dict.edu_time_up : live ? dict.edu_pause : spent ? dict.edu_resume : dict.edu_play)}</span></button>`}
        ${t.id === 'arabic' ? this.bookLine(key, dict) : ''}
        ${fold(t.id, dict.edu_how, '', `<ol class="edu-steps">${steps.map(x => `<li>${e(x)}</li>`).join('')}</ol>
          ${t.id === 'arabic' && Reading.read().targets.book > 6 ? `<p class="tes-tip">${e(dict.edu_heavy)} <button type="button" class="link-btn" data-edu-lighter>${e(dict.edu_heavy_btn)}</button></p>` : ''}
          ${t.topic === 'review' ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-edu-write="${noteTopic}">${e(dict.edu_write)}</button>`}`)}
      </section>`;
    };
    const missed = this.missed(s, key);
    const due = this.due(s, key);

    return `
      <section class="tes-hero edu-hero">
        <div class="tes-hero-top">
          <div><b>${e(dict.edu_week.replace('{n}', week))}</b><span>${e(dict[`edu_phase_${this.phase(week)}`])}</span></div>
          <div class="tes-hero-date"><span>${e(dict.edu_streak)}</span><b>${e(dict.edu_days.replace('{n}', this.streak(s, formatDateKey(STATE.todayDate))))}</b></div>
        </div>
        <div class="edu-bar" aria-hidden="true"><i style="width:${Math.min(100, (week / this.WEEKS) * 100)}%"></i></div>
      </section>
      <div class="edu-day"><strong>${e(this.date(key, { day: 'numeric', month: 'long', weekday: 'long' }))}</strong>${tasks.length ? `<span class="section-count">${done} / ${tasks.length}</span>` : ''}</div>
      <div class="segmented" role="group" aria-label="${e(dict.edu_type)}">${['normal', 'tired', 'break'].map(v =>
        `<button type="button" data-edu-type="${v}"${v === type ? ' class="active" aria-pressed="true"' : ' aria-pressed="false"'}>${e(dict[`edu_type_${v}`])}</button>`).join('')}</div>
      ${type === 'normal' ? '' : `<p class="tes-tip">${e(dict[`edu_type_${type}_note`])}</p>`}
      ${tasks.length ? `<div class="edu-tasks">${tasks.map(card).join('')}</div>` : ''}
      ${missed.length ? `<section class="card"><div class="card-head"><h2>${e(dict.edu_missed)}</h2></div>${missed.map(t => `<div class="tes-row"><span class="habit-text"><strong>${e(title(t))}</strong><small>${
        e(`${this.date(t.key, { weekday: 'long' })} · ${dict.edu_min.replace('{n}', t.min)}`)}</small></span>${tick(`data-edu-made="${t.key}" data-id="${t.id}"`, this.isMade(t.key, t.id), title(t))}</div>`).join('')}</section>` : ''}
      ${due.length ? `<section class="card tes-mapcard">${fold('due', dict.edu_due, due.length, due.map(n => this.noteHTML(n, dict, false)).join(''))}</section>` : ''}`;
  },

  // Today's pages of the current book, inside the Arabic task
  bookLine(key, dict) {
    const r = Reading.read();
    const b = Reading.book(r, formatDateKey(STATE.todayDate));
    if (!b) return `<button type="button" class="read-add edu-book" data-edu-view="books"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg><span>${escapeHTML(dict.edu_book_none)}</span></button>`;
    const n = Number((STATE.db[key] || {}).book_pages) || 0;
    return `<div class="read-row edu-book"><span class="read-label" dir="auto">${escapeHTML(b.title)}</span>
      <span class="read-stepper"><button type="button" class="read-step" data-edu-page="${n - 1}" aria-label="-1">−</button><input type="number" class="read-n" data-edu-pages inputmode="numeric" min="0" max="999" value="${n}" aria-label="${
      escapeHTML(dict.read_today)}"><button type="button" class="read-step" data-edu-page="${n + 1}" aria-label="+1">+</button></span><span class="read-of">${escapeHTML(dict.read_of_book.replace('{n}', r.targets.book))}</span></div>`;
  },

  booksView(s, dict) {
    const e = escapeHTML;
    const r = Reading.read();
    const today = formatDateKey(STATE.todayDate);
    const b = Reading.book(r, today);
    const pages = x => dict.read_book_pages.replace('{p}', x.read).replace('{t}', x.total);
    const pct = x => Math.round((x.read / x.total) * 100);
    return `
      ${b ? `<section class="card edu-current"><div class="card-head card-head--row"><h2>${e(dict.edu_book_now)}</h2><button type="button" class="link-btn" data-edu-sheet>${e(dict.edu_book_edit)}</button></div>
        <strong class="edu-book-title" dir="auto">${e(b.title)}</strong>
        <div class="read-bar"><span style="width:${pct(b)}%"></span></div>
        <div class="read-meta"><span>${e(pages(b))} · ${pct(b)}%</span><span>${e(dict.edu_book_target.replace('{n}', r.targets.book))}</span></div>
        <p class="tes-tip">${e(dict.edu_book_end)} <b>${e(this.date(this.shift(today, Math.ceil((b.total - b.read) / r.targets.book)), { day: 'numeric', month: 'long', year: 'numeric' }))}</b></p></section>` : ''}
      ${r.waiting.length ? `<section class="card"><div class="card-head"><h2>${e(dict.edu_book_waiting)}</h2></div>${r.waiting.map((x, i) => `<div class="tes-row"><span class="habit-text"><strong dir="auto">${e(x.title)}</strong><small>${
        e(pages(x))}</small></span><button type="button" class="link-btn" data-edu-switch="${i}">${e(dict.edu_book_switch)}</button>
        <button type="button" class="icon-btn icon-btn--sm" data-edu-drop="${i}" aria-label="${e(dict.edu_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></div>`).join('')}</section>` : ''}
      <form class="card mos-form" data-edu-book><div class="card-head"><h2>${e(dict.edu_book_add)}</h2></div>
        <label class="read-field"><span>${e(dict.read_book_title)}</span><input name="title" type="text" dir="auto" maxlength="120" autocomplete="off" required></label>
        <div class="tes-ayahs"><label class="read-field"><span>${e(dict.read_book_total)}</span><input name="total" type="number" inputmode="numeric" min="1" max="20000" required></label>
          <label class="read-field"><span>${e(dict.read_book_page)}</span><input name="page" type="number" inputmode="numeric" min="0" max="20000" value="0"></label></div>
        <button type="submit" class="btn btn-primary btn-block">${e(dict.edu_add)}</button></form>`;
  },

  notesView(s, dict) {
    const e = escapeHTML;
    const d = { topic: 'arabic', kind: 'day', text: '', ...this.draft };
    const ids = ['arabic', 'english', ...this.TOPICS, ...this.LATER];
    return `
      <form class="card mos-form" data-edu-note><div class="card-head"><h2>${e(d.id ? dict.edu_note_edit : dict.edu_note_new)}</h2></div>
        <div class="tes-ayahs"><label class="read-field"><span>${e(dict.edu_topic)}</span><select name="topic">${this.options(ids, d.topic)}</select></label>
          <label class="read-field"><span>${e(dict.edu_kind)}</span><select name="kind">${['day', 'chapter'].map(k => `<option value="${k}"${k === d.kind ? ' selected' : ''}>${e(dict[`edu_kind_${k}`])}</option>`).join('')}</select></label></div>
        <textarea name="text" class="edu-text" rows="5" maxlength="20000" dir="auto" required placeholder="${e(dict.edu_note_ph)}" aria-label="${e(dict.edu_note_new)}">${e(d.text)}</textarea>
        <div class="read-form-actions">${d.id ? `<button type="button" class="btn btn-secondary" data-edu-cancel>${e(dict.edu_cancel)}</button>` : ''}<button type="submit" class="btn btn-primary">${e(dict.edu_save)}</button></div></form>
      <section class="card mos-form"><div class="tes-ayahs">
        <label class="read-field"><span>${e(dict.edu_search)}</span><input type="search" data-edu-q dir="auto" value="${e(this.find.q)}"></label>
        <label class="read-field"><span>${e(dict.edu_topic)}</span><select data-edu-filter><option value="">${e(dict.edu_all)}</option>${this.options(ids, this.find.topic)}</select></label></div>
        <div id="edu-notes"></div></section>`;
  },
  noteHTML(n, dict, tools = true) {
    const e = escapeHTML;
    return `<article class="edu-note"><header><strong>${e(this.topicName(n.topic))}</strong><small>${e(`${this.date(n.date)} · ${dict[`edu_kind_${n.kind}`]}`)}</small>${tools ? `
      <button type="button" class="icon-btn icon-btn--sm" data-edu-edit="${e(n.id)}" aria-label="${e(dict.edu_note_edit)}"><svg class="icon"><use href="#i-edit"/></svg></button>
      <button type="button" class="icon-btn icon-btn--sm" data-edu-del="${e(n.id)}" aria-label="${e(dict.edu_delete)}"><svg class="icon"><use href="#i-close"/></svg></button>` : ''}</header>
      <p class="edu-text" dir="auto">${e(n.text)}</p></article>`;
  },
  renderNotes(s) {
    const list = this.search(s, this.find);
    document.getElementById('edu-notes').innerHTML = list.map(n => this.noteHTML(n, this.t())).join('')
      || `<p class="muted">${escapeHTML(s.notes.length ? this.t().edu_notes_none : this.t().edu_notes_empty)}</p>`;
  },

  settingsView(s, dict) {
    const e = escapeHTML;
    const time = k => `<label class="read-field"><span>${e(dict[`edu_at_${k}`])}</span><input type="time" data-edu-at="${k}" value="${e(s.at[k])}"></label>`;
    const min = k => `<label class="read-field"><span>${e(dict[`edu_set_${k}`])}</span><input type="number" inputmode="numeric" min="1" max="240" data-edu-min="${k}" value="${Number(s.min[k])}"></label>`;
    return `
      <section class="card mos-form"><div class="card-head"><h2>${e(dict.edu_set_plan)}</h2></div>
        <div class="tes-ayahs"><label class="read-field"><span>${e(dict.edu_start)}</span><input type="date" data-edu-startday value="${e(s.start)}"></label>
          <label class="read-field"><span>${e(dict.edu_set_pages)}</span><input type="number" inputmode="numeric" min="1" max="999" data-edu-target value="${Reading.read().targets.book}"></label>
          ${time('commute')}${time('study')}</div></section>
      <section class="card mos-form"><div class="card-head"><h2>${e(dict.edu_set_minutes)}</h2></div><div class="tes-ayahs">${['video', 'arabic', 'talk', 'topic', 'speak'].map(min).join('')}</div></section>
      <section class="card mos-form"><div class="card-head"><h2>${e(dict.edu_set_days)}</h2></div><p class="tes-tip">${e(dict.edu_set_days_note)}</p>
        <div class="tes-ayahs">${[1, 2, 3, 4, 5, 6, 0].map(wd => `<label class="read-field"><span>${e(Sport.weekdayName(wd))}</span><select data-edu-wd="${wd}">
          <optgroup label="${e(dict.edu_now)}">${this.options([...this.TOPICS, 'review'], s.days[wd])}</optgroup><optgroup label="${e(dict.edu_later)}">${this.options(this.LATER, s.days[wd])}</optgroup></select></label>`).join('')}</div></section>`;
  },

  setup() {
    const root = document.getElementById('edu-root');
    if (!root) return;
    const save = fn => { const s = this.read(); fn(s); this.write(s); };
    const int = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
    const target = n => { const r = Reading.read(); r.targets.book = n; Reading.write(r); Reading.render(); };

    root.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const d = btn.dataset;
      const go = view => { this.view = view; this.render(); window.scrollTo(0, 0); };
      if (d.eduView) go(d.eduView);
      else if (d.eduType) { this.pause(); this.change(this.key(), l => { l.type = d.eduType; }); this.render(); }
      else if (d.eduPlay) this.play(d.eduPlay);
      else if (d.eduPage) { Reading.set('book', d.eduPage); this.render(); }
      else if ('eduLighter' in d) { target(6); this.render(); }
      else if (d.eduWrite) {
        if (!this.draft.text) this.draft = { topic: d.eduWrite };
        go('notes');
        root.querySelector('[name="text"]').focus();
      }
      else if ('eduSheet' in d) Reading.open('book');
      else if (d.eduSwitch) { Reading.switchBook(Number(d.eduSwitch)); this.render(); }
      else if (d.eduDrop) { if (confirm(this.t().edu_book_delete)) { Reading.dropBook(Number(d.eduDrop)); this.render(); } }
      else if ('eduCancel' in d) { this.draft = {}; this.render(); }
      else if (d.eduEdit) { this.draft = { ...this.read().notes.find(n => n.id === d.eduEdit) }; go('notes'); }
      else if (d.eduDel && confirm(this.t().edu_note_delete)) {
        save(s => { s.notes = s.notes.filter(n => n.id !== d.eduDel); });
        if (this.draft.id === d.eduDel) this.draft = {};
        this.render();
      }
    });

    root.addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target.elements;
      if ('eduStart' in e.target.dataset) save(s => { s.start = f.start.value; });
      else if ('eduBook' in e.target.dataset) {
        const title = f.title.value.trim();
        if (!title) { f.title.focus(); return; }
        const total = int(f.total.value, 1, 20000);
        Reading.addBook({ title, total, read: int(f.page.value, 0, total - 1) });
      } else {
        const text = f.text.value.trim();
        if (!text) { f.text.focus(); return; }
        const note = { topic: f.topic.value, kind: f.kind.value, text };
        save(s => {
          const old = s.notes.find(n => n.id === this.draft.id);
          if (old) Object.assign(old, note); else s.notes.push({ id: Date.now().toString(36), date: this.key(), ...note });
        });
        this.draft = {};
      }
      this.render();
    });

    root.addEventListener('input', e => {
      if ('eduQ' in e.target.dataset) { this.find.q = e.target.value; this.renderNotes(this.read()); }
      else if (e.target.closest('[data-edu-note]')) this.draft[e.target.name] = e.target.value;
    });

    root.addEventListener('change', e => {
      const el = e.target;
      const d = el.dataset;
      if (d.eduTick) this.tick(d.eduTick, el.checked);
      else if (d.eduMade) { this.change(d.eduMade, l => { l.made = { ...l.made, [d.id]: el.checked }; }); this.render(); }
      else if ('eduPages' in d) { Reading.set('book', el.value); this.render(); }
      else if ('eduFilter' in d) { this.find.topic = el.value; this.renderNotes(this.read()); }
      else if ('eduStartday' in d) save(s => { s.start = el.value; });
      else if ('eduTarget' in d) { el.value = int(el.value, 1, 999); target(Number(el.value)); }
      else if (d.eduAt) { if (el.value) save(s => { s.at[d.eduAt] = el.value; }); else el.value = this.read().at[d.eduAt]; }
      else if (d.eduMin) { el.value = int(el.value, 1, 240); save(s => { s.min[d.eduMin] = Number(el.value); }); }
      else if (d.eduWd) save(s => { s.days = s.days.map((v, i) => (i === Number(d.eduWd) ? el.value : v)); });
    });

    root.addEventListener('toggle', e => { if (e.target.dataset.eduFold) this.folds[e.target.dataset.eduFold] = e.target.open; }, true);
    setInterval(() => this.beat(), 1000);
  }
};
