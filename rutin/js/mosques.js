// ================= MOSQUES =================
// Every new mosque prayed in: its Google Maps link, the prayer and the day. In the Android app a place can be
// sent straight from Google Maps with "Share"; elsewhere its link is pasted.
const Mosques = {
  KEY: 'hrt_mosques',
  // Used until the Diyanet times of the chosen district are there
  TIMES: { imsak: '05:30', ogle: '12:30', ikindi: '15:30', aksam: '18:00', yatsi: '19:30' },

  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    return Array.isArray(s) ? s : [];
  },
  write(list) {
    localStorage.setItem(this.KEY, JSON.stringify(list));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },
  toRecords() {
    return localStorage.getItem(this.KEY) === null ? {} : { mosques: this.read() };
  },
  fromRecords(values) {
    if (values && Array.isArray(values.mosques)) localStorage.setItem(this.KEY, JSON.stringify(values.mosques));
  },
  t() { return TRANSLATIONS[STATE.language] || TRANSLATIONS.en; },
  countText() {
    const n = this.read().length;
    return n ? this.t().mos_count.replace('{n}', n) : this.t().mod_mosques_desc;
  },

  // Google Maps shares "name, address, link" or the bare link; a long link carries the name itself
  parse(text) {
    const found = String(text || '').match(/https:\/\/\S+/);
    let url = null;
    try { url = new URL(found[0]); } catch (e) { return null; }
    const maps = ['maps.app.goo.gl', 'goo.gl', 'g.co'].includes(url.hostname) || /^(www\.|maps\.)?google\.[a-z.]{2,6}$/.test(url.hostname);
    if (!maps) return null;
    let name = text.replace(found[0], '').split('\n').map(l => l.trim()).filter(Boolean)[0] || '';
    if (!name) {
      const place = url.pathname.match(/\/maps\/place\/([^/@]+)/);
      const raw = place ? place[1].replace(/\+/g, ' ') : '';
      try { name = decodeURIComponent(raw); } catch (e) { name = raw; }
    }
    return { url: url.href, name: name.slice(0, 120) };
  },

  // The prayer whose time it is: the last one that has come in
  nowPrayer(now = new Date()) {
    const cached = Reminders.times();
    const t = (cached && cached.days && cached.days[formatDateKey(now)]) || this.TIMES;
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const past = PRAYER_SLOTS.filter(p => t[p.time] <= hhmm);
    return (past[past.length - 1] || PRAYER_SLOTS[4]).key;
  },

  add(place, name, prayer) {
    const list = this.read();
    list.unshift({ id: Date.now().toString(36), name: name.trim(), url: place.url, prayer, date: formatDateKey(new Date()) });
    this.write(list);
  },

  render(shared = '') {
    const root = document.getElementById('mosques-root');
    if (!root) return;
    const dict = this.t();
    const e = escapeHTML;
    const list = this.read();
    const prayerName = key => dict[(PRAYER_SLOTS.find(p => p.key === key) || PRAYER_SLOTS[0]).name];
    const now = this.nowPrayer();
    const day = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }); };
    root.innerHTML = `
      <form class="card mos-form" id="mos-form">
        <div class="card-head"><h2>${e(dict.mos_new)}</h2>
          <a class="link-btn" href="https://www.google.com/maps/search/?api=1&query=cami" target="_blank" rel="noopener">${e(dict.mos_open_maps)}</a></div>
        <label class="read-field"><span>${e(dict.mos_link)}</span><input name="link" autocomplete="off" placeholder="https://maps.app.goo.gl/…" dir="ltr" required></label>
        <label class="read-field"><span>${e(dict.mos_name)}</span><input name="name" autocomplete="off" maxlength="120" required></label>
        <fieldset class="mos-prayers"><legend>${e(dict.mos_prayer)}</legend>${PRAYER_SLOTS.map(p =>
          `<label class="rem-chip"><input type="radio" name="prayer" value="${p.key}"${p.key === now ? ' checked' : ''}><span>${e(dict[p.name])}</span></label>`).join('')}</fieldset>
        <p class="tes-tip" id="mos-msg" role="status"></p>
        <button type="submit" class="btn btn-primary btn-block">${e(dict.mos_save)}</button>
      </form>
      <section class="card">
        <div class="card-head"><h2>${e(dict.mos_list)}</h2>${list.length ? `<span class="section-count">${e(this.countText())}</span>` : ''}</div>
        ${list.map(m => `<div class="tes-row mos-row">
          <a href="${e(m.url)}" target="_blank" rel="noopener"><strong>${e(m.name)}</strong><small>${e(prayerName(m.prayer))} · ${e(day(m.date))}</small></a>
          <button type="button" class="icon-btn" data-mos-del="${e(m.id)}" aria-label="${e(dict.mos_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></div>`).join('')
          || `<p class="muted">${e(dict.mos_empty)}</p>`}
      </section>`;
    if (shared) {
      root.querySelector('[name="link"]').value = shared;
      this.readLink();
    }
  },

  // Fills the name from what was pasted or shared, leaving only the link in its box
  readLink() {
    const { link, name } = document.getElementById('mos-form').elements;
    const place = this.parse(link.value);
    document.getElementById('mos-msg').textContent = !link.value.trim() || (place && place.name) ? '' : place ? this.t().mos_need_name : this.t().mos_bad_link;
    if (!place) return;
    link.value = place.url;
    if (place.name) name.value = place.name;
  },

  // "Share" from Google Maps: Android keeps it until the app is unlocked
  async takeShared() {
    const OV = Reminders.overlay();
    if (!OV || !OV.takeShared) return;
    let text = '';
    try { text = (await OV.takeShared()).text; } catch (e) { return; /* older APK */ }
    if (!text) return;
    UIController.openModuleFrom(null, 'mosques');
    this.render(text);
  },

  setup() {
    const root = document.getElementById('mosques-root');
    if (!root) return;
    // A one-line box drops line breaks: keep them as the borders between name, address and link
    root.addEventListener('paste', e => {
      if (e.target.name !== 'link') return;
      const place = this.parse(e.clipboardData.getData('text'));
      if (!place) return;
      e.preventDefault();
      e.target.value = place.url;
      this.readLink();
      if (place.name) { document.getElementById('mos-form').elements.name.value = place.name; document.getElementById('mos-msg').textContent = ''; }
    });
    root.addEventListener('change', e => { if (e.target.name === 'link') this.readLink(); });
    root.addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target.elements;
      const place = this.parse(f.link.value);
      if (!place || !f.name.value.trim()) { document.getElementById('mos-msg').textContent = place ? this.t().mos_need_name : this.t().mos_bad_link; return; }
      this.add(place, f.name.value, f.prayer.value);
      this.render();
    });
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-mos-del]');
      if (!btn || !confirm(this.t().mos_delete_confirm)) return;
      this.write(this.read().filter(m => m.id !== btn.dataset.mosDel));
      this.render();
    });
    const OV = Reminders.overlay();
    if (OV && OV.addListener) Promise.resolve(OV.addListener('shared', () => { if (STATE.authenticated) this.takeShared(); })).catch(() => {});
  }
};
