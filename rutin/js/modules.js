// ================= SPORT MODULE =================
// The training program (editable), each session's sets and weights, the evening/morning checklists
// and body weight. Stored in hrt_sport and synced; machine photos stay on this device (hrt_sport_photos).
const SPORT_SEED_VERSION = 1;
function sportSeed() {
  const ex = (id, ex, name, tr, target, sets, reps, rest, search, suggested) => ({ id, ex, name, tr, target, sets, reps, rest, search, suggested: !!suggested });
  return {
    v: SPORT_SEED_VERSION,
    warmup: { name: 'Koşu bandı (Treadmill)', detail: '10 dk, 5.0–6.0 hızında tempolu yürüyüş' },
    days: [
      { id: 'tue', wd: 2, title: 'Üst Vücut', note: 'Göğüs, sırt ve omuzları uyararak haftalık güç döngüsünü başlatır.', items: [
        ex('tue1', 'chest_press', 'Chest Press', 'Düz Göğüs İtme Makinesi', 'Göğüs ve ön omuz', 3, '12', 90, 'Hoist chest press machine'),
        ex('tue2', 'front_pulldown', 'Hammer Strength Front Pulldown', 'Öne Kanat Çekiş Makinesi', 'Sırt (kanat) ve pazı', 3, '12', 90, 'Hammer Strength front pulldown machine'),
        ex('tue3', 'seated_row', 'Precor Seated Row', 'Oturarak Kürek Çekme Makinesi', 'Orta sırt, kürek kemikleri çevresi', 3, '12', 90, 'Precor seated row machine'),
        ex('tue4', 'shoulder_press', 'Hoist Shoulder Press', 'Omuz İtme Makinesi', 'Omuz (deltoid)', 3, '12', 90, 'Hoist shoulder press machine'),
        ex('tue5', 'rear_delt', 'Hoist Rear Delt / Pec Fly', 'Arka Omuz / Göğüs Açma Makinesi', 'Arka omuz ve göğüs', 3, '12', 60, 'Hoist rear delt pec fly machine'),
        ex('tue6', 'biceps_curl', 'Biceps Curl', 'Pazı Bükme (makine veya kablo)', 'Pazı (biceps)', 2, '12', 60, 'Hoist biceps curl machine', true),
        ex('tue7', 'triceps_pushdown', 'Triceps Pushdown', 'Kablo ile Arka Kol İtme', 'Arka kol (triceps)', 2, '12', 60, 'cable triceps pushdown', true)
      ] },
      { id: 'thu', wd: 4, title: 'Alt Vücut ve Karın', note: 'Tüm bacak kaslarını ve merkez bölgeyi çalıştırarak güç altyapısını artırır.', items: [
        ex('thu1', 'leg_press', 'Hoist Leg Press', 'Bacak İtme Makinesi', 'Ön bacak ve kalça', 3, '12', 90, 'Hoist leg press machine'),
        ex('thu2', 'leg_ext', 'Hoist Leg Extension', 'Ön Bacak Uzatma Makinesi', 'Ön bacak (quadriceps)', 3, '12', 60, 'Hoist leg extension machine'),
        ex('thu3', 'leg_curl', 'Hoist Prone Leg Curl', 'Yüzüstü Arka Bacak Bükme Makinesi', 'Arka bacak (hamstring)', 3, '12', 60, 'Hoist prone leg curl machine'),
        ex('thu4', 'calf_raise', 'Calf Raise', 'Leg press makinesinde baldır itme', 'Baldır', 3, '15', 60, 'leg press calf raise', true),
        ex('thu5', 'plank', 'Plank / Mekik', 'Mat üzerinde, vücut ağırlığı', 'Karın', 3, '30–45 sn / 15', 60, 'plank exercise')
      ] },
      { id: 'sat', wd: 6, title: 'Tüm Vücut Güç', note: 'Temel bileşik makinelerle haftalık kas uyarımı tamamlanır.', items: [
        ex('sat1', 'leg_press', 'Hoist Leg Press', 'Bacak İtme Makinesi', 'Tüm bacak', 3, '12', 90, 'Hoist leg press machine'),
        ex('sat2', 'chest_press', 'Chest Press', 'Göğüs İtme Makinesi', 'Göğüs', 3, '12', 90, 'Hoist chest press machine'),
        ex('sat3', 'front_pulldown', 'Hammer Strength Front Pulldown', 'Öne Kanat Çekiş Makinesi', 'Sırt (kanat)', 3, '12', 90, 'Hammer Strength front pulldown machine'),
        ex('sat4', 'shoulder_press', 'Hoist Shoulder Press', 'Omuz İtme Makinesi', 'Omuz', 3, '12', 90, 'Hoist shoulder press machine'),
        ex('sat5', 'seated_row', 'Precor Seated Row', 'Oturarak Kürek Çekme Makinesi', 'Sırt', 3, '12', 90, 'Precor seated row machine')
      ] }
    ],
    evening: [
      { id: 'e1', text: 'Spor çantası kapının yanında: ayakkabı, temiz çorap, havlu, su matarası' },
      { id: 'e2', text: 'Atıştırmalık tezgahta: 1 muz, 2–3 hurma, fıstık ezmesi veya ceviz' },
      { id: 'e3', text: 'En geç 23:00\'te yatakta' }
    ],
    morning: [
      { id: 'm1', text: '06:30 · 1 büyük bardak su, 1 muz + 2 hurma + biraz fıstık ezmesi (ağır yemek yok)' },
      { id: 'm2', text: '07:00 · Salonda: 10 dk ısınma + 35–40 dk makine antrenmanı' },
      { id: 'm3', text: '08:00 · 1 bardak su + bir tutam tuz + limon' },
      { id: 'm4', text: '08:30 · Proteinli kahvaltı: yumurta, peynir, ekmek/yulaf (yanına süt veya ayran)' }
    ]
  };
}

const Sport = {
  KEY: 'hrt_sport',
  PHOTO_KEY: 'hrt_sport_photos',
  selectedWd: null,
  editing: false,
  _timer: null,

  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    if (!s.program || !Array.isArray(s.program.days)) s.program = sportSeed();
    if (!s.log || typeof s.log !== 'object') s.log = {};
    if (!s.body || typeof s.body !== 'object') s.body = {};
    return s;
  },

  write(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },

  photos() {
    try { return JSON.parse(localStorage.getItem(this.PHOTO_KEY)) || {}; } catch (e) { return {}; }
  },

  dict() { return TRANSLATIONS[STATE.language] || TRANSLATIONS.en; },
  todayKey() { return formatDateKey(new Date()); },
  dayFor(program, wd) { return program.days.find(d => d.wd === wd) || null; },
  weekdayName(wd, style = 'long') {
    const ref = new Date(2024, 0, 7 + wd); // 7 Jan 2024 was a Sunday
    return ref.toLocaleDateString(appLocale(), { weekday: style });
  },
  newId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },

  nextTraining(program, fromWd) {
    for (let i = 1; i <= 7; i++) {
      const wd = (fromWd + i) % 7;
      const d = this.dayFor(program, wd);
      if (d) return { day: d, inDays: i };
    }
    return null;
  },

  // Weight used last time on this machine, before today
  lastKg(s, ex) {
    const today = this.todayKey();
    const dates = Object.keys(s.log).filter(d => d < today).sort().reverse();
    for (const d of dates) {
      const kg = s.log[d] && s.log[d].kg && s.log[d].kg[ex];
      if (kg) return { kg, date: d };
    }
    return null;
  },

  todayProgress(s) {
    const day = this.dayFor(s.program, new Date().getDay());
    if (!day) return null;
    const log = s.log[this.todayKey()] || {};
    const done = day.items.filter(it => {
      const sets = (log.sets || {})[it.id] || [];
      return sets.filter(Boolean).length >= Number(it.sets || 0) && Number(it.sets || 0) > 0;
    }).length;
    return { day, done, total: day.items.length };
  },

  // Line on the Modules card
  peek() {
    const s = this.read();
    const dict = this.dict();
    const p = this.todayProgress(s);
    if (p) return dict.sport_peek_today.replace('{t}', p.day.title).replace('{n}', p.done).replace('{m}', p.total);
    const next = this.nextTraining(s.program, new Date().getDay());
    return next ? dict.sport_peek_rest.replace('{d}', this.weekdayName(next.day.wd)).replace('{t}', next.day.title) : dict.sport_rest_day;
  },

  render() {
    const root = document.getElementById('sport-root');
    if (!root) return;
    if (!this._bound) this.bind(root);
    const s = this.read();
    const dict = this.dict();
    const todayWd = new Date().getDay();
    if (this.selectedWd === null) this.selectedWd = todayWd;
    const wd = this.selectedWd;
    const day = this.dayFor(s.program, wd);
    const isToday = wd === todayWd;
    const log = s.log[this.todayKey()] || {};
    const photos = this.photos();
    const e = escapeHTML;

    // Week strip, Monday first
    const order = [1, 2, 3, 4, 5, 6, 0];
    const strip = order.map(w => {
      const d = this.dayFor(s.program, w);
      const cls = ['sport-wd', d ? 'has-workout' : '', w === wd ? 'is-selected' : '', w === todayWd ? 'is-today' : ''].join(' ');
      return `<button type="button" class="${cls}" data-act="pick-day" data-wd="${w}" aria-pressed="${w === wd}">
        <span>${e(this.weekdayName(w, 'short'))}</span><i aria-hidden="true"></i></button>`;
    }).join('');

    let body = '';
    if (!day) {
      const next = this.nextTraining(s.program, wd);
      body = `<div class="card sport-rest">
        <h2>${e(isToday ? dict.sport_rest_day : dict.sport_rest_of.replace('{d}', this.weekdayName(wd)))}</h2>
        ${next ? `<p>${e(dict.sport_next.replace('{d}', this.weekdayName(next.day.wd)).replace('{t}', next.day.title))}</p>` : ''}
        ${this.editing ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-day">${e(dict.sport_add_day)}</button>` : ''}
      </div>`;
    } else {
      body = this.editing ? this.editDayHTML(s, day, dict) : this.dayHTML(s, day, dict, isToday, log, photos);
    }

    // Checklists, ticked for today
    const chk = log.chk || {};
    const list = (kind, title) => `<div class="sport-check">
      <h3>${e(title)}</h3>
      <ul>${s.program[kind].map(it => this.editing
        ? `<li class="sport-check-edit"><input type="text" value="${e(it.text)}" data-edit="check-text" data-kind="${kind}" data-id="${it.id}" aria-label="${e(title)}">
           <button type="button" class="icon-btn" data-act="del-check" data-kind="${kind}" data-id="${it.id}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></li>`
        : `<li><label><input type="checkbox" data-act="tick" data-id="${it.id}" ${chk[it.id] ? 'checked' : ''}><span>${e(it.text)}</span></label></li>`).join('')}</ul>
      ${this.editing ? `<button type="button" class="link-btn" data-act="add-check" data-kind="${kind}">+ ${e(dict.sport_add_item)}</button>` : ''}
    </div>`;
    const tomorrowTraining = !!this.dayFor(s.program, (todayWd + 1) % 7);
    const todayTraining = !!this.dayFor(s.program, todayWd);
    const checklists = `<section class="card sport-block">
      <h2>${e(dict.sport_checklist)}</h2>
      <p class="country-muted">${e(todayTraining ? dict.sport_check_hint_today : tomorrowTraining ? dict.sport_check_hint_eve : dict.sport_check_hint)}</p>
      ${list('evening', dict.sport_evening)}${list('morning', dict.sport_morning)}
    </section>`;

    root.innerHTML = `
      <div class="sport-top">
        <div class="sport-week" role="group" aria-label="${e(dict.sport_week)}">${strip}</div>
        <button type="button" class="btn ${this.editing ? 'btn-primary' : 'btn-secondary'} btn-sm sport-edit-btn" data-act="toggle-edit">
          <svg class="icon"><use href="#${this.editing ? 'i-check-mark' : 'i-edit'}"/></svg><span>${e(this.editing ? dict.sport_done_edit : dict.sport_edit)}</span></button>
      </div>
      ${body}
      ${checklists}
      ${this.bodyHTML(s, dict)}
      ${this.tipsHTML(dict)}
      ${this.editing ? `<button type="button" class="link-btn sport-reset" data-act="reset">${e(dict.sport_reset)}</button>` : ''}
      <input type="file" accept="image/*" id="sport-photo-input" hidden>`;
  },

  dayHTML(s, day, dict, isToday, log, photos) {
    const e = escapeHTML;
    const sets = log.sets || {};
    const kg = log.kg || {};
    const minutes = 10 + day.items.reduce((m, it) => m + Number(it.sets || 0) * (0.75 + Number(it.rest || 60) / 60), 0);
    const progress = isToday ? this.todayProgress(s) : null;
    const items = day.items.map((it, i) => {
      const photo = photos[it.ex];
      const done = (sets[it.id] || []);
      const n = Number(it.sets || 0);
      const last = this.lastKg(s, it.ex);
      const complete = isToday && n > 0 && done.filter(Boolean).length >= n;
      const bubbles = isToday ? Array.from({ length: n }, (_, k) =>
        `<button type="button" class="sport-set ${done[k] ? 'is-done' : ''}" data-act="set" data-id="${it.id}" data-k="${k}" data-rest="${Number(it.rest || 60)}" aria-pressed="${!!done[k]}" aria-label="${e(dict.sport_set_n.replace('{n}', k + 1))}">${k + 1}</button>`).join('') : '';
      return `<article class="card sport-ex ${complete ? 'is-complete' : ''}">
        <div class="sport-ex-media">
          ${photo ? `<img src="${photo}" alt="${e(it.name)}">` : `<span class="sport-ex-num" aria-hidden="true">${i + 1}</span>`}
        </div>
        <div class="sport-ex-main">
          <div class="sport-ex-head">
            <h3>${e(it.name)}${it.suggested ? ` <em class="sport-badge">${e(dict.sport_suggested)}</em>` : ''}</h3>
            ${it.tr ? `<p>${e(it.tr)}</p>` : ''}
          </div>
          <div class="sport-ex-meta">
            <span class="sport-chip sport-chip--strong" dir="ltr">${e(`${it.sets} × ${it.reps}`)}</span>
            <span class="sport-chip">${e(dict.sport_rest_s.replace('{n}', it.rest))}</span>
            ${it.target ? `<span class="sport-chip">${e(it.target)}</span>` : ''}
          </div>
          ${isToday ? `<div class="sport-log">
            <div class="sport-sets">${bubbles}</div>
            <label class="sport-kg"><input type="number" inputmode="decimal" min="0" step="0.5" value="${kg[it.ex] || ''}" placeholder="${last ? last.kg : '–'}" data-edit="kg" data-ex="${it.ex}" aria-label="${e(dict.sport_weight_aria.replace('{name}', it.name))}"><span>kg</span></label>
          </div>` : ''}
          <div class="sport-ex-foot">
            ${last ? `<small>${e(dict.sport_last.replace('{kg}', last.kg))}</small>` : '<small></small>'}
            <span class="sport-ex-links">
              <a href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(it.search || it.name)}" target="_blank" rel="noopener">${e(dict.sport_find_images)}</a>
              <button type="button" class="link-btn" data-act="photo" data-ex="${it.ex}">${e(photo ? dict.sport_change_photo : dict.sport_add_photo)}</button>
            </span>
          </div>
        </div>
      </article>`;
    }).join('');
    const warmDone = !!log.warm;
    return `<section class="sport-day">
      <div class="card sport-day-head">
        <div>
          <small>${e(this.weekdayName(day.wd))}${isToday ? ` · ${e(dict.sport_today)}` : ''}</small>
          <h2>${e(day.title)}</h2>
          ${day.note ? `<p>${e(day.note)}</p>` : ''}
        </div>
        <div class="sport-day-stats">
          <span><b>${day.items.length}</b> ${e(dict.sport_moves)}</span>
          <span><b>~${Math.round(minutes / 5) * 5}</b> ${e(dict.sport_min)}</span>
          ${progress ? `<span><b>${progress.done}/${progress.total}</b> ${e(dict.sport_done_word)}</span>` : ''}
        </div>
        ${progress && progress.done === progress.total && progress.total ? `<p class="sport-cheer">${e(dict.sport_all_done)}</p>` : ''}
        ${!isToday ? `<p class="country-muted">${e(dict.sport_view_only)}</p>` : ''}
      </div>
      <div class="card sport-warm ${isToday && warmDone ? 'is-complete' : ''}">
        ${isToday ? `<label><input type="checkbox" data-act="warm" ${warmDone ? 'checked' : ''}>` : '<div>'}
          <span><b>${e(dict.sport_warmup)}:</b> ${e(s.program.warmup.name)} · ${e(s.program.warmup.detail)}</span>
        ${isToday ? '</label>' : '</div>'}
      </div>
      <div class="sport-ex-list">${items}</div>
    </section>`;
  },

  editDayHTML(s, day, dict) {
    const e = escapeHTML;
    const options = [1, 2, 3, 4, 5, 6, 0].map(w => {
      const taken = w !== day.wd && this.dayFor(s.program, w);
      return `<option value="${w}" ${w === day.wd ? 'selected' : ''} ${taken ? 'disabled' : ''}>${e(this.weekdayName(w))}</option>`;
    }).join('');
    const f = (label, attr, value, type = 'text', extra = '') =>
      `<label class="sport-field"><span>${e(label)}</span><input type="${type}" value="${e(String(value ?? ''))}" ${attr} ${extra}></label>`;
    const items = day.items.map((it, i) => `<div class="card sport-ex-edit">
      <div class="sport-ex-edit-head">
        <b>${i + 1}.</b>
        <span class="sport-ex-edit-tools">
          <button type="button" class="icon-btn" data-act="move" data-dir="-1" data-id="${it.id}" ${i === 0 ? 'disabled' : ''} aria-label="${e(dict.sport_up)}"><svg class="icon sport-up"><use href="#i-chevron-down"/></svg></button>
          <button type="button" class="icon-btn" data-act="move" data-dir="1" data-id="${it.id}" ${i === day.items.length - 1 ? 'disabled' : ''} aria-label="${e(dict.sport_down)}"><svg class="icon"><use href="#i-chevron-down"/></svg></button>
          <button type="button" class="icon-btn" data-act="del-ex" data-id="${it.id}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button>
        </span>
      </div>
      <div class="sport-fields">
        ${f(dict.sport_f_name, `data-edit="ex" data-field="name" data-id="${it.id}"`, it.name)}
        ${f(dict.sport_f_tr, `data-edit="ex" data-field="tr" data-id="${it.id}"`, it.tr)}
        ${f(dict.sport_f_target, `data-edit="ex" data-field="target" data-id="${it.id}"`, it.target)}
        <div class="sport-fields-row">
          ${f(dict.sport_f_sets, `data-edit="ex" data-field="sets" data-id="${it.id}"`, it.sets, 'number', 'min="1" max="10" inputmode="numeric"')}
          ${f(dict.sport_f_reps, `data-edit="ex" data-field="reps" data-id="${it.id}"`, it.reps)}
          ${f(dict.sport_f_rest, `data-edit="ex" data-field="rest" data-id="${it.id}"`, it.rest, 'number', 'min="0" max="600" step="15" inputmode="numeric"')}
        </div>
      </div>
    </div>`).join('');
    return `<section class="sport-day">
      <div class="card sport-day-edit">
        ${f(dict.sport_day_title, 'data-edit="day" data-field="title"', day.title)}
        ${f(dict.sport_day_note, 'data-edit="day" data-field="note"', day.note)}
        <label class="sport-field"><span>${e(dict.sport_move_day)}</span><select data-edit="day" data-field="wd">${options}</select></label>
        ${f(dict.sport_warmup, 'data-edit="warm" data-field="name"', s.program.warmup.name)}
        ${f(dict.sport_warm_detail, 'data-edit="warm" data-field="detail"', s.program.warmup.detail)}
      </div>
      <div class="sport-ex-list">${items}</div>
      <div class="sport-edit-actions">
        <button type="button" class="btn btn-primary btn-sm" data-act="add-ex"><svg class="icon"><use href="#i-plus"/></svg><span>${e(dict.sport_add_ex)}</span></button>
        <button type="button" class="btn btn-secondary btn-sm sport-danger" data-act="del-day">${e(dict.sport_del_day)}</button>
      </div>
    </section>`;
  },

  bodyHTML(s, dict) {
    const e = escapeHTML;
    const entries = Object.entries(s.body).filter(([, kg]) => kg > 0).sort(([a], [b]) => a.localeCompare(b));
    const loc = appLocale();
    const fmt = (n) => Number(n).toLocaleString(loc, { maximumFractionDigits: 1 });
    let stats = `<p class="country-muted">${e(dict.sport_body_none)}</p>`;
    let chart = '';
    if (entries.length) {
      const first = entries[0][1];
      const last = entries[entries.length - 1][1];
      const diff = Math.round((last - first) * 10) / 10;
      stats = `<div class="sport-body-stats">
        <span><small>${e(dict.sport_body_start)}</small><b dir="ltr">${fmt(first)} kg</b></span>
        <span><small>${e(dict.sport_body_now)}</small><b dir="ltr">${fmt(last)} kg</b></span>
        <span><small>${e(dict.sport_body_change)}</small><b dir="ltr" class="${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}">${diff > 0 ? '+' : ''}${fmt(diff)} kg</b></span>
      </div>`;
      if (entries.length > 1) {
        const pts = entries.slice(-16);
        const ys = pts.map(p => p[1]);
        const min = Math.min(...ys) - 0.5, max = Math.max(...ys) + 0.5;
        const xy = pts.map((p, i) => [(i / (pts.length - 1)) * 300, 70 - ((p[1] - min) / (max - min)) * 60]);
        chart = `<svg class="sport-body-chart" viewBox="-6 0 312 80" preserveAspectRatio="none" aria-hidden="true">
          <polyline points="${xy.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" />
          ${xy.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" />`).join('')}</svg>`;
      }
    }
    const today = s.body[this.todayKey()];
    const recent = entries.slice(-4).reverse().map(([d, kg]) =>
      `<li><span>${e(new Date(d + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'short' }))}</span><b dir="ltr">${fmt(kg)} kg</b>
       <button type="button" class="icon-btn" data-act="del-body" data-date="${d}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></li>`).join('');
    return `<section class="card sport-block">
      <h2>${e(dict.sport_body)}</h2>
      ${stats}${chart}
      <form class="sport-body-form" data-form="body">
        <input type="number" inputmode="decimal" min="25" max="250" step="0.1" name="kg" value="${today || ''}" placeholder="${e(dict.sport_body_ph)}" aria-label="${e(dict.sport_body_ph)}">
        <button type="submit" class="btn btn-primary btn-sm">${e(dict.sport_body_save)}</button>
      </form>
      ${recent ? `<ul class="sport-body-list">${recent}</ul>` : ''}
    </section>`;
  },

  tipsHTML(dict) {
    const tips = [1, 2, 3, 4, 5, 6, 7, 8].map(n => dict[`sport_tip_${n}`]).filter(Boolean);
    return `<details class="card sport-block sport-tips">
      <summary><h2>${escapeHTML(dict.sport_tips)}</h2></summary>
      <ol>${tips.map(t => `<li>${escapeHTML(t)}</li>`).join('')}</ol>
      <p class="country-muted">${escapeHTML(dict.sport_tips_note)}</p>
    </details>`;
  },

  // ---------- Interaction ----------
  bind(root) {
    this._bound = true;
    root.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn || !root.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === 'tick' || act === 'warm') return; // handled on change
      const s = this.read();
      const day = this.dayFor(s.program, this.selectedWd);
      const dict = this.dict();
      if (act === 'pick-day') { this.selectedWd = Number(btn.dataset.wd); return this.render(); }
      if (act === 'toggle-edit') { this.editing = !this.editing; return this.render(); }
      if (act === 'set') {
        const key = this.todayKey();
        const log = (s.log[key] = s.log[key] || {});
        log.sets = log.sets || {};
        const arr = (log.sets[btn.dataset.id] = log.sets[btn.dataset.id] || []);
        const k = Number(btn.dataset.k);
        arr[k] = !arr[k];
        this.write(s);
        if (arr[k]) this.startTimer(Number(btn.dataset.rest) || 60);
        return this.render();
      }
      if (act === 'photo') { this._photoEx = btn.dataset.ex; return document.getElementById('sport-photo-input').click(); }
      if (act === 'add-day') {
        s.program.days.push({ id: this.newId('d'), wd: this.selectedWd, title: dict.sport_new_day, note: '', items: [] });
      } else if (act === 'del-day' && day) {
        if (!confirm(dict.sport_del_day_confirm)) return;
        s.program.days = s.program.days.filter(d => d !== day);
      } else if (act === 'add-ex' && day) {
        day.items.push({ id: this.newId('x'), ex: this.newId('c'), name: dict.sport_new_ex, tr: '', target: '', sets: 3, reps: '12', rest: 60, search: '', suggested: false });
      } else if (act === 'del-ex' && day) {
        day.items = day.items.filter(it => it.id !== btn.dataset.id);
      } else if (act === 'move' && day) {
        const i = day.items.findIndex(it => it.id === btn.dataset.id);
        const j = i + Number(btn.dataset.dir);
        if (i < 0 || j < 0 || j >= day.items.length) return;
        [day.items[i], day.items[j]] = [day.items[j], day.items[i]];
      } else if (act === 'add-check') {
        s.program[btn.dataset.kind].push({ id: this.newId('k'), text: '' });
      } else if (act === 'del-check') {
        s.program[btn.dataset.kind] = s.program[btn.dataset.kind].filter(it => it.id !== btn.dataset.id);
      } else if (act === 'del-body') {
        delete s.body[btn.dataset.date];
      } else if (act === 'reset') {
        if (!confirm(dict.sport_reset_confirm)) return;
        s.program = sportSeed();
      } else return;
      this.write(s);
      this.render();
    });

    root.addEventListener('change', (ev) => {
      const t = ev.target;
      const s = this.read();
      const key = this.todayKey();
      if (t.dataset.act === 'tick' || t.dataset.act === 'warm') {
        const log = (s.log[key] = s.log[key] || {});
        if (t.dataset.act === 'warm') log.warm = t.checked;
        else { log.chk = log.chk || {}; log.chk[t.dataset.id] = t.checked; }
        this.write(s);
        return this.render();
      }
      if (t.id === 'sport-photo-input') return this.savePhoto(t);
      const edit = t.dataset.edit;
      if (!edit) return;
      const day = this.dayFor(s.program, this.selectedWd);
      if (edit === 'kg') {
        const log = (s.log[key] = s.log[key] || {});
        log.kg = log.kg || {};
        const v = parseFloat(String(t.value).replace(',', '.'));
        if (v > 0) log.kg[t.dataset.ex] = Math.round(v * 2) / 2; else delete log.kg[t.dataset.ex];
        this.write(s);
        return;
      }
      if (edit === 'ex' && day) {
        const it = day.items.find(x => x.id === t.dataset.id);
        if (!it) return;
        const f = t.dataset.field;
        it[f] = f === 'sets' ? Math.min(Math.max(parseInt(t.value, 10) || 1, 1), 10)
          : f === 'rest' ? Math.min(Math.max(parseInt(t.value, 10) || 0, 0), 600) : t.value.trim();
        if (f === 'name' && !it.search) it.search = it.name;
        it.suggested = false;
      } else if (edit === 'day' && day) {
        if (t.dataset.field === 'wd') { day.wd = Number(t.value); this.selectedWd = day.wd; } else day[t.dataset.field] = t.value.trim();
      } else if (edit === 'warm') {
        s.program.warmup[t.dataset.field] = t.value.trim();
      } else if (edit === 'check-text') {
        const it = s.program[t.dataset.kind].find(x => x.id === t.dataset.id);
        if (it) it.text = t.value.trim();
      } else return;
      this.write(s);
      if (t.dataset.field === 'wd') this.render();
    });

    root.addEventListener('submit', (ev) => {
      if (ev.target.dataset.form !== 'body') return;
      ev.preventDefault();
      const v = parseFloat(String(ev.target.elements.kg.value).replace(',', '.'));
      if (!(v >= 25 && v <= 250)) return;
      const s = this.read();
      s.body[this.todayKey()] = Math.round(v * 10) / 10;
      this.write(s);
      this.render();
    });
  },

  // Photos of the machines, shrunk to a small JPEG and kept on this device only
  savePhoto(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !this._photoEx) return;
    const ex = this._photoEx;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const photos = this.photos();
      photos[ex] = canvas.toDataURL('image/jpeg', 0.72);
      try { localStorage.setItem(this.PHOTO_KEY, JSON.stringify(photos)); } catch (e) { alert(this.dict().sport_photo_full); }
      this.render();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  },

  // Rest countdown after a set is ticked; tap to stop
  startTimer(seconds) {
    const dict = this.dict();
    let pill = document.getElementById('sport-timer');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'sport-timer';
      pill.className = 'sport-timer';
      pill.addEventListener('click', () => this.stopTimer());
      document.body.appendChild(pill);
    }
    clearInterval(this._timer);
    const end = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      pill.textContent = left
        ? `${dict.sport_timer} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
        : dict.sport_timer_done;
      pill.classList.toggle('is-done', !left);
      if (!left) {
        clearInterval(this._timer);
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        setTimeout(() => this.stopTimer(), 4000);
      }
    };
    pill.hidden = false;
    tick();
    this._timer = setInterval(tick, 500);
  },

  stopTimer() {
    clearInterval(this._timer);
    const pill = document.getElementById('sport-timer');
    if (pill) pill.hidden = true;
  },

  // Sync: the program is one record, each day's log and weigh-in one record each
  toRecords() {
    if (localStorage.getItem(this.KEY) === null) return {}; // never opened: nothing to sync yet
    const s = this.read();
    const out = { program: s.program };
    Object.entries(s.log).forEach(([d, v]) => { out[`log:${d}`] = v; });
    Object.entries(s.body).forEach(([d, v]) => { out[`body:${d}`] = v; });
    return out;
  },

  fromRecords(values) {
    const s = { program: null, log: {}, body: {} };
    Object.entries(values || {}).forEach(([k, v]) => {
      if (k === 'program') s.program = v;
      else if (k.startsWith('log:')) s.log[k.slice(4)] = v;
      else if (k.startsWith('body:')) s.body[k.slice(5)] = v;
    });
    if (!s.program) {
      // Nothing synced yet: keep this device's program
      try { s.program = (JSON.parse(localStorage.getItem(this.KEY)) || {}).program || null; } catch (e) { s.program = null; }
    }
    if (!s.program) delete s.program;
    localStorage.setItem(this.KEY, JSON.stringify(s));
  }
};

// Self-rewards for milestones: halal, useful for growth, and something to look forward to. Each
// reward is earned once its condition has been reached at any time; the user marks it as taken.
// The texts are suggestions the user can rewrite; claims and edits stay on this device (and backups).
const STRONG_DAY = 80;
const REWARD_LADDER = [
  { id: 'r1', kind: 'perfect', n: 1 },
  { id: 'r2', kind: 'strong', n: 3 },
  { id: 'r3', kind: 'meals', n: 7 },
  { id: 'r4', kind: 'strong', n: 7 },
  { id: 'r5', kind: 'perfect', n: 7 },
  { id: 'r6', kind: 'strong', n: 14 },
  { id: 'r7', kind: 'strong', n: 30 },
  { id: 'r8', kind: 'strong', n: 40 }
];

const Rewards = {
  KEY: 'hrt_rewards',

  read() {
    try {
      const v = JSON.parse(localStorage.getItem(this.KEY));
      if (v && typeof v === 'object') return { claimed: v.claimed || {}, custom: v.custom || {} };
    } catch (e) { /* fall through */ }
    return { claimed: {}, custom: {} };
  },

  write(v) {
    localStorage.setItem(this.KEY, JSON.stringify(v));
  },

  // Totals and runs over every recorded day. Today never breaks a run: it is still in progress.
  progress() {
    const todayKey = formatDateKey(STATE.todayDate);
    const start = getEarliestActiveDate() || STATE.todayDate;
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const p = { perfect: 0, strong: 0, strongBest: 0, meals: 0, mealsBest: 0 };
    while (formatDateKey(d) <= todayKey) {
      const key = formatDateKey(d);
      const data = STATE.db[key] || {};
      const pct = StreakEngine.calculateDailyPercentage(data);
      const open = key === todayKey;
      if (pct === 100) p.perfect++;
      if (pct >= STRONG_DAY) p.strongBest = Math.max(p.strongBest, ++p.strong);
      else if (!open) p.strong = 0;
      if (MEAL_KEYS.every(k => data[k] === true)) p.mealsBest = Math.max(p.mealsBest, ++p.meals);
      else if (!open) p.meals = 0;
      d.setDate(d.getDate() + 1);
    }
    return p;
  },

  status(p) {
    return REWARD_LADDER.map(r => {
      const best = r.kind === 'perfect' ? p.perfect : r.kind === 'strong' ? p.strongBest : p.mealsBest;
      const now = r.kind === 'perfect' ? p.perfect : r.kind === 'strong' ? p.strong : p.meals;
      return { ...r, earned: best >= r.n, now: Math.min(now, r.n) };
    });
  },

  text(r, dict, store) {
    return store.custom[r.id] || dict[`reward_${r.id}`] || '';
  },

  render() {
    const list = document.getElementById('rewards-list');
    const banner = document.getElementById('reward-banner');
    if (!list && !banner) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const store = this.read();
    const items = this.status(this.progress());

    const ready = items.find(r => r.earned && !store.claimed[r.id]);
    // Compact by default: rewards to take now and the next two goals; the rest behind a toggle
    const open = items.filter(r => r.earned && !store.claimed[r.id]);
    const next = items.filter(r => !r.earned).slice(0, 2);
    const shown = this.expanded ? items : [...open, ...next];
    if (banner) {
      banner.hidden = !ready;
      if (ready) document.getElementById('reward-banner-text').textContent = this.text(ready, dict, store);
    }
    if (!list) return;

    const cond = r => dict[`reward_cond_${r.kind}`].replace('{n}', r.n);
    list.innerHTML = shown.map(r => {
      const claimedAt = store.claimed[r.id];
      const state = claimedAt ? 'is-claimed' : r.earned ? 'is-earned' : 'is-locked';
      let action = '';
      let done = '';
      if (claimedAt) {
        const date = new Date(claimedAt).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' });
        done = `<span class="reward-done">✓ ${escapeHTML(dict.reward_claimed.replace('{date}', date))}</span>`;
      } else if (r.earned) {
        action = `<button type="button" class="btn btn-gold btn-sm" data-claim="${r.id}">${escapeHTML(dict.reward_claim)}</button>`;
      }
      const pct = Math.round((r.now / r.n) * 100);
      return `<li class="reward ${state}">
        <span class="reward-icon" aria-hidden="true"><svg class="icon"><use href="#i-cat-gift"/></svg></span>
        <div class="reward-body">
          <span class="reward-cond">${escapeHTML(cond(r))}</span>
          <strong class="reward-text" data-text="${r.id}">${escapeHTML(this.text(r, dict, store))}</strong>
          ${done}
          ${r.earned ? '' : `<div class="reward-progress"><span class="reward-bar"><i style="width:${pct}%"></i></span><small dir="ltr">${r.now} / ${r.n}</small></div>`}
        </div>
        <div class="reward-actions">
          ${action}
          <button type="button" class="icon-btn icon-btn--sm" data-edit="${r.id}" aria-label="${escapeHTML(dict.reward_edit)}"><svg class="icon"><use href="#i-edit"/></svg></button>
        </div>
      </li>`;
    }).join('');

    const toggle = document.getElementById('rewards-toggle');
    if (toggle) {
      toggle.hidden = shown.length === items.length && !this.expanded;
      toggle.textContent = this.expanded ? dict.rewards_show_less : dict.rewards_show_all.replace('{n}', items.length);
      toggle.onclick = () => {
        this.expanded = !this.expanded;
        this.render();
      };
    }

    list.querySelectorAll('[data-claim]').forEach(btn => btn.addEventListener('click', () => {
      const s = this.read();
      s.claimed[btn.dataset.claim] = Date.now();
      this.write(s);
      AudioFeedback.playSuccess();
      this.render();
    }));
    list.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => this.edit(btn.dataset.edit)));
  },

  // Inline edit of a reward text; an empty text brings back the suggestion.
  edit(id) {
    const strong = document.querySelector(`#rewards-list [data-text="${id}"]`);
    if (!strong) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'reward-input';
    input.value = strong.textContent;
    input.maxLength = 120;
    strong.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const save = (keep) => {
      if (done) return;
      done = true;
      const s = this.read();
      const value = input.value.trim();
      if (keep) {
        if (value) s.custom[id] = value;
        else delete s.custom[id];
        this.write(s);
      }
      this.render();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save(true);
      if (e.key === 'Escape') save(false);
    });
    input.addEventListener('blur', () => save(true));
  }
};

function catIcon(cat) {
  return `<svg class="icon"><use href="#i-cat-${cat.icon || 'other'}"/></svg>`;
}

function guessBank(key, name) {
  const s = `${key} ${name || ''}`.toLocaleLowerCase('tr');
  if (s.includes('ziraat')) return 'ziraat';
  if (s.includes('albaraka') || s.includes('al baraka')) return 'albaraka';
  if (s.includes('kuveyt')) return 'kuveyt';
  if (s.includes('papara')) return 'papara';
  if (key === 'cash' || /nakit|cash|cüzdan|wallet/.test(s)) return 'cash';
  return 'other';
}
