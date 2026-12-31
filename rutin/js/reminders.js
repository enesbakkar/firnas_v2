// ================= REMINDERS =================
// Local notifications in the Android app: a daily check-in (default 21:45) and, from the Diyanet
// prayer times of the chosen district, a reminder after each prayer to mark it (Fajr 45 minutes
// after imsak, the others 15 minutes after the adhan). Times come from ezanvakti.emushaf.net, which
// serves the Diyanet monthly calendar; a month is cached and refreshed before it runs out.
const PRAYER_SLOTS = [
  { slot: 1, key: 'fajr_fard', time: 'imsak', name: 'prayer_fajr', fajr: true, ar: 'صَلَاةُ الفَجْر',
    chips: [{ key: 'fajr_sunnah', n: 2, t: 's' }, { key: 'fajr_fard', n: 2, t: 'f' }, { key: 'fajr_tasbih', t: 't' }] },
  { slot: 2, key: 'dhuhr_fard', time: 'ogle', name: 'prayer_dhuhr', ar: 'صَلَاةُ الظُّهْر',
    chips: [{ key: 'dhuhr_sunnah1', n: 4, t: 's' }, { key: 'dhuhr_fard', n: 4, t: 'f' }, { key: 'dhuhr_sunnah2', n: 2, t: 's' }, { key: 'dhuhr_tasbih', t: 't' }] },
  { slot: 3, key: 'asr_fard', time: 'ikindi', name: 'prayer_asr', ar: 'صَلَاةُ العَصْر',
    chips: [{ key: 'asr_sunnah', n: 4, t: 's' }, { key: 'asr_fard', n: 4, t: 'f' }, { key: 'asr_tasbih', t: 't' }] },
  { slot: 4, key: 'maghrib_fard', time: 'aksam', name: 'prayer_maghrib', ar: 'صَلَاةُ المَغْرِب',
    chips: [{ key: 'maghrib_fard', n: 3, t: 'f' }, { key: 'maghrib_sunnah', n: 2, t: 's' }, { key: 'maghrib_tasbih', t: 't' }] },
  { slot: 5, key: 'isha_fard', time: 'yatsi', name: 'prayer_isha', ar: 'صَلَاةُ العِشَاء',
    chips: [{ key: 'isha_sunnah1', n: 4, t: 's' }, { key: 'isha_fard', n: 4, t: 'f' }, { key: 'isha_sunnah2', n: 2, t: 's' }, { key: 'isha_tasbih', t: 't' }] }
];

// Dhikr sent at random moments of the day; `n` is how many times to repeat it
const DHIKR_CATS = ['salavat', 'tevhid', 'tesbih', 'istigfar', 'tawakkul', 'dua'];
const DHIKRS = [
  { cat: 'salavat', ar: 'صَلُّوا عَلَى النَّبِيِّ ﷺ', tl: "Sallû ale'n-Nebî", tr: "Peygamberimize salavat getir.", en: "Send blessings upon the Prophet ﷺ.", n: 10 },
  { cat: 'salavat', ar: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ', tl: "Allâhümme salli alâ seyyidinâ Muhammedin ve alâ âli seyyidinâ Muhammed", tr: "Allah'ım, efendimiz Muhammed'e ve ailesine salât eyle.", en: "O Allah, bless our master Muhammad and his family.", n: 10 },
  { cat: 'salavat', ar: 'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ', tl: "Sallallâhu aleyhi ve sellem", tr: "Allah'ın salât ve selamı onun üzerine olsun.", en: "May Allah bless him and grant him peace.", n: 10 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', tl: "Lâ ilâhe illallah", tr: "Allah'tan başka ilah yoktur.", en: "There is no god but Allah.", n: 33 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ', tl: "Lâ ilâhe illallah Muhammedün Resûlullah", tr: "Allah'tan başka ilah yoktur, Muhammed O'nun elçisidir.", en: "There is no god but Allah, Muhammad is His Messenger.", n: 10 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ', tl: "Lâ ilâhe illallâhu vahdehû lâ şerîke leh, lehü'l-mülkü ve lehü'l-hamdü ve hüve alâ külli şey'in kadîr", tr: "Allah'tan başka ilah yoktur, O tektir, ortağı yoktur. Mülk de hamd de O'nundur, O her şeye kadirdir.", en: "None is worthy of worship but Allah alone, without partner; His is the dominion and the praise, and He has power over all things.", n: 10 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ', tl: "Sübhânallah", tr: "Allah her türlü eksiklikten uzaktır.", en: "Glory be to Allah.", n: 33 },
  { cat: 'tesbih', ar: 'الْحَمْدُ لِلَّهِ', tl: "Elhamdülillah", tr: "Hamd Allah'a mahsustur.", en: "All praise is for Allah.", n: 33 },
  { cat: 'tesbih', ar: 'اللَّهُ أَكْبَرُ', tl: "Allâhu ekber", tr: "Allah en büyüktür.", en: "Allah is the Greatest.", n: 33 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', tl: "Sübhânallâhi ve bi-hamdihî, sübhânallâhi'l-azîm", tr: "Allah'ı hamd ile tesbih ederim; yüce Allah'ı tesbih ederim.", en: "Glory and praise be to Allah; glory be to Allah, the Almighty.", n: 10 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَٰهَ إِلَّا اللَّهُ وَاللَّهُ أَكْبَرُ', tl: "Sübhânallâhi ve'l-hamdü lillâhi ve lâ ilâhe illallâhu vallâhu ekber", tr: "Allah'ı tesbih ederim, hamd Allah'adır, Allah'tan başka ilah yoktur, Allah en büyüktür.", en: "Glory be to Allah, praise be to Allah, there is no god but Allah, and Allah is the Greatest.", n: 10 },
  { cat: 'istigfar', ar: 'أَسْتَغْفِرُ اللَّهَ', tl: "Estağfirullah", tr: "Allah'tan bağışlanma dilerim.", en: "I seek Allah's forgiveness.", n: 33 },
  { cat: 'istigfar', ar: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ', tl: "Estağfirullâhe'l-azîm ellezî lâ ilâhe illâ hüve'l-hayye'l-kayyûme ve etûbü ileyh", tr: "Kendisinden başka ilah olmayan, Hayy ve Kayyûm olan yüce Allah'tan bağışlanma diler, O'na tövbe ederim.", en: "I seek forgiveness from Allah the Almighty, besides whom there is no god, the Ever-Living, the Sustainer, and I repent to Him.", n: 3 },
  { cat: 'istigfar', ar: 'رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ', tl: "Rabbiğfir lî ve tüb aleyye inneke ente't-tevvâbü'r-rahîm", tr: "Rabbim, beni bağışla, tövbemi kabul et; Sen tövbeleri çok kabul eden, çok merhametli olansın.", en: "My Lord, forgive me and accept my repentance; You are the Accepter of repentance, the Merciful.", n: 10 },
  { cat: 'istigfar', ar: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ', tl: "Lâ ilâhe illâ ente sübhâneke innî küntü mine'z-zâlimîn", tr: "Senden başka ilah yoktur, Seni tesbih ederim; ben gerçekten zalimlerden oldum.", en: "There is no god but You, glory be to You; I have been among the wrongdoers.", n: 3 },
  { cat: 'tawakkul', ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', tl: "Lâ havle ve lâ kuvvete illâ billâh", tr: "Güç ve kuvvet ancak Allah'ın yardımıyladır.", en: "There is no might nor power except with Allah.", n: 10 },
  { cat: 'tawakkul', ar: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', tl: "Hasbünallâhu ve ni'me'l-vekîl", tr: "Allah bize yeter, O ne güzel vekildir.", en: "Allah is sufficient for us, and He is the best Disposer of affairs.", n: 7 },
  { cat: 'tawakkul', ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', tl: "Yâ Hayyu yâ Kayyûm, bi-rahmetike esteğîs", tr: "Ey Hayy, ey Kayyûm! Rahmetinle yardım dilerim.", en: "O Ever-Living, O Sustainer, by Your mercy I seek help.", n: 3 },
  { cat: 'dua', ar: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', tl: "Rabbenâ âtinâ fi'd-dünyâ haseneten ve fi'l-âhirati haseneten ve kınâ azâbe'n-nâr", tr: "Rabbimiz, bize dünyada da ahirette de iyilik ver, bizi ateş azabından koru.", en: "Our Lord, give us good in this world and in the Hereafter, and protect us from the punishment of the Fire.", n: 3 },
  { cat: 'dua', ar: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَىٰ دِينِكَ', tl: "Yâ mukallibe'l-kulûb, sebbit kalbî alâ dînik", tr: "Ey kalpleri evirip çeviren, kalbimi dinin üzere sabit kıl.", en: "O Turner of hearts, keep my heart firm upon Your religion.", n: 3 },
  { cat: 'dua', ar: 'رَبِّ زِدْنِي عِلْمًا', tl: "Rabbi zidnî ilmâ", tr: "Rabbim, ilmimi artır.", en: "My Lord, increase me in knowledge.", n: 3 },
  { cat: 'dua', ar: 'اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', tl: "Allâhümme e'innî alâ zikrike ve şükrike ve husni ibâdetik", tr: "Allah'ım, Seni anmak, Sana şükretmek ve Sana güzelce ibadet etmek için bana yardım et.", en: "O Allah, help me to remember You, to thank You and to worship You well.", n: 3 }
];

const Reminders = {
  KEY: 'hrt_reminders',
  TIMES_KEY: 'hrt_prayer_times',
  API: 'https://ezanvakti.emushaf.net',
  ID_BASE: 700000,
  DHIKR_CHANNEL: 'istikamet-dhikr-pop',
  DAYS_AHEAD: 7,
  REVIEW_TIME: '10:00', // Friday: the weekly review on the overview is ready

  // The APK's own pop-up over other apps (newer APKs only)
  overlay() {
    const P = window.Capacitor && Capacitor.Plugins;
    if (!this.plugin() || !P || !P.DhikrOverlay) return null;
    if (Capacitor.isPluginAvailable && !Capacitor.isPluginAvailable('DhikrOverlay')) return null;
    return P.DhikrOverlay;
  },

  overlayLabels(dict) {
    return { tap: dict.rem_dhikr_tap, done: dict.rem_dhikr_done, later: dict.rem_dhikr_later, of: dict.rem_dhikr_of, channel: dict.rem_dhikr,
      yes: dict.rem_action_yes, prayerChannel: dict.rem_title, save: dict.journal_save, abbrS: dict.abbr_sunnah, abbrF: dict.abbr_fard,
      jamaat: dict.chip_legend_jamaat, tekbir: dict.chip_legend_tekbir, fardHint: `${dict.chip_legend_jamaat} · ${dict.chip_legend_tekbir}`,
      lang: STATE.language, page: new URL('dhikr-popup.html', location.href).href };
  },

  overlayItem(idx, dict, id, at, extra) {
    const d = DHIKRS[idx];
    const lang = STATE.language;
    const text = this.dhikrText(idx, dict);
    return Object.assign({
      id, at, idx, ar: d.ar, n: d.n, cat: dict['rem_cat_' + d.cat],
      tl: lang === 'ar' ? '' : d.tl, mean: lang === 'ar' ? '' : (lang === 'tr' ? d.tr : d.en),
      title: text.title, body: text.body
    }, extra || {});
  },

  // A prayer reminder for the pop-up: "did you pray {p} at the mosque?"
  prayerItem(extra, dict, id, at) {
    const p = PRAYER_SLOTS.find(x => x.key === extra.key) || PRAYER_SLOTS[1];
    const name = dict[p.name];
    return { id, at, kind: 'prayer', date: extra.date || '', key: extra.key || '', ar: p.ar,
      tl: dict.rem_prayer_title.replace('{p}', name), mean: dict.rem_prayer_q.replace('{p}', name), cat: dict.rem_prayer_cat,
      adhan: extra.adhan ? dict.rem_adhan_at.replace('{t}', extra.adhan) : '',
      chips: p.chips.map(c => Object.assign({ label: dict[`habit_${c.key}_title`] || c.key }, c)),
      title: dict.rem_prayer_title.replace('{p}', name), body: dict.rem_prayer_body.replace('{p}', name) };
  },

  // Marks what the pop-up or the notification said was prayed: only a prayer's own boxes, only ever on
  markKeys(date, keys) {
    const allowed = new Set(PRAYER_SLOTS.flatMap(p => p.chips.map(c => c.key).concat(`${p.key}_tekbir`)));
    keys = (Array.isArray(keys) ? keys : []).filter(k => allowed.has(k));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !keys.length) return false;
    StorageManager.loadDatabase(); // the app may still be locked: never save over unloaded data
    const dayData = StorageManager.getDayState(date);
    keys.forEach(k => { dayData[k] = true; });
    StorageManager.saveDayState(date, dayData);
    if (STATE.authenticated && formatDateKey(STATE.activeDate) === date) UIController.loadDateData();
    return true;
  },

  // A prayer marked in the app: Android drops its waiting pop-up and notification
  answered(date, dayData) {
    const OV = this.overlay();
    const keys = PRAYER_SLOTS.map(p => p.key).filter(k => dayData[k]);
    if (OV && OV.answered && keys.length) Promise.resolve(OV.answered({ date, keys })).catch(() => { /* older APK */ });
  },

  // Marks made on the pop-up over other apps, kept by Android until the app opens
  async applyMarks() {
    const OV = this.overlay();
    if (!OV || !OV.takeMarks) return;
    try {
      const { marks = [] } = await OV.takeMarks();
      marks.forEach(m => this.markKeys(m.date, m.keys || [m.key]));
    } catch (e) { /* older APK */ }
  },

  async takeOpened() {
    const OV = this.overlay();
    if (!OV) return;
    try {
      const { item } = await OV.takeOpened();
      if (item && item.kind === 'prayer') {
        const day = item.date && StorageManager.getDayState(item.date);
        if (item.key && !(day && day[item.key])) this.showPopup({ item, labels: this.overlayLabels(TRANSLATIONS[STATE.language] || TRANSLATIONS.en) });
      } else if (item && Number.isInteger(item.idx) && DHIKRS[item.idx]) this.showDhikr(item.idx);
    } catch (e) { /* older APK */ }
  },

  plugin() {
    return window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications
      ? Capacitor.Plugins.LocalNotifications : null;
  },

  settings() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    s = Object.assign({ daily: true, dailyTime: '21:45', journal: true, journalTime: '22:30', prayers: true, fajrAfter: 45, otherAfter: 20, maghribAfter: 15, cityId: '', cityName: '', districtId: '', districtName: '',
      dhikr: true, dhikrFrom: '06:00', dhikrTo: '22:00', dhikrCats: DHIKR_CATS.slice() }, s || {});
    // v2 offsets: the old shared 15 min becomes 20 for dhuhr/asr/isha, maghrib keeps its own 15
    if (!s.offV2) { if (Number(s.otherAfter) === 15) s.otherAfter = 20; s.offV2 = true; }
    return s;
  },

  // Minutes after the prayer's time: fajr after imsak, maghrib its own, the rest after the adhan
  offset(p, s) {
    const v = Number(p.fajr ? s.fajrAfter : p.key === 'maghrib_fard' ? s.maghribAfter : s.otherAfter);
    return Number.isFinite(v) ? v : 20;
  },

  // Seeded per device and day, so rescheduling during the day keeps the same moments
  rng(seedText) {
    let h = 1779033703 ^ seedText.length;
    for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  },

  deviceSeed() {
    let seed = localStorage.getItem('hrt_rem_seed');
    if (!seed) { seed = Math.random().toString(36).slice(2); try { localStorage.setItem('hrt_rem_seed', seed); } catch (e) { /* full */ } }
    return seed;
  },

  // A day's dhikr moments: some days light, some busy, never on a fixed beat
  dhikrMoments(s, key, avoid) {
    const toMin = (t, d) => { const m = String(t || d).match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : toMin(d, d); };
    const from = toMin(s.dhikrFrom, '06:00');
    const to = toMin(s.dhikrTo, '22:00');
    if (to - from < 30) return [];
    const rand = this.rng(this.deviceSeed() + '|' + key);
    const r = rand();
    const range = r < 0.25 ? [1, 2] : r < 0.75 ? [3, 4] : [5, 6];
    const count = Math.min(range[0] + Math.floor(rand() * (range[1] - range[0] + 1)), Math.max(1, Math.floor((to - from) / 60)));
    const picked = [];
    for (let tries = 0; picked.length < count && tries < 400; tries++) {
      const m = from + Math.floor(rand() * (to - from));
      if (picked.some(p => Math.abs(p - m) < 60)) continue;
      if (avoid.some(a => Math.abs(a - m) < 10)) continue;
      picked.push(m);
    }
    picked.sort((a, b) => a - b);
    const cats = (s.dhikrCats || []).filter(c => DHIKR_CATS.includes(c));
    const pool = DHIKRS.map((d, i) => i).filter(i => cats.includes(DHIKRS[i].cat));
    if (!pool.length) return [];
    let prev = -1;
    return picked.map(m => {
      let idx = pool[Math.floor(rand() * pool.length)];
      if (idx === prev && pool.length > 1) idx = pool[(pool.indexOf(idx) + 1) % pool.length];
      prev = idx;
      return { minute: m, dhikr: idx };
    });
  },

  dhikrText(idx, dict) {
    const d = DHIKRS[idx];
    const lang = STATE.language;
    const count = dict.rem_dhikr_count.replace('{n}', d.n);
    if (lang === 'ar') return { title: d.ar, body: `${dict['rem_cat_' + d.cat]} · ${count}` };
    return { title: d.ar, body: `${d.tl} — ${lang === 'tr' ? d.tr : d.en} (${count})` };
  },

  save(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },

  // Sync: the settings (district, times, offsets) follow the account to every device
  toRecords() {
    const raw = localStorage.getItem(this.KEY);
    if (raw === null) return {};
    try { return { reminders: JSON.parse(raw) }; } catch (e) { return {}; }
  },

  fromRecords(values) {
    if (!values || !values.reminders) return;
    const before = localStorage.getItem(this.KEY);
    const next = JSON.stringify(values.reminders);
    if (before === next) return;
    localStorage.setItem(this.KEY, next);
    this._ranAt = 0;
    setTimeout(() => { this.reschedule(false).then(r => this.afterSchedule(r)).catch(() => {}); }, 0);
  },

  // What the last scheduling did, kept so the app can say why prayer reminders are missing
  afterSchedule(r) {
    if (r && r.native) {
      try { localStorage.setItem('hrt_rem_last', JSON.stringify({ at: Date.now(), permission: r.permission !== false, daily: r.daily || 0, prayers: r.prayers || 0, problem: r.problem || null })); } catch (e) { /* full */ }
    }
    this.renderNotice();
    return r;
  },

  // Home: a short notice when prayer reminders are on but can't be set
  renderNotice() {
    const box = document.getElementById('rem-banner');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const s = this.settings();
    let last = null;
    try { last = JSON.parse(localStorage.getItem('hrt_rem_last')); } catch (e) { last = null; }
    let text = '';
    if (this.plugin()) {
      if (last && last.permission === false) text = dict.rem_no_permission;
      else if (s.prayers && !s.districtId) text = dict.rem_need_place;
      else if (s.prayers && last && last.problem === 'times') text = dict.rem_offline;
    }
    box.hidden = !text;
    if (text) document.getElementById('rem-banner-text').textContent = text;
  },

  times() {
    try { return JSON.parse(localStorage.getItem(this.TIMES_KEY)) || null; } catch (e) { return null; }
  },

  async fetchJSON(path) {
    const res = await fetch(this.API + path, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  // Keep at least DAYS_AHEAD days of Diyanet times for the chosen district
  async ensureTimes() {
    const s = this.settings();
    if (!s.districtId) return null;
    const cached = this.times();
    const lastNeeded = new Date();
    lastNeeded.setDate(lastNeeded.getDate() + this.DAYS_AHEAD);
    if (cached && cached.districtId === s.districtId && cached.days && cached.days[formatDateKey(lastNeeded)]) return cached;
    const rows = await this.fetchJSON(`/vakitler/${encodeURIComponent(s.districtId)}`);
    const days = {};
    (rows || []).forEach(r => {
      const m = String(r.MiladiTarihKisa || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      if (!m) return;
      const key = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      days[key] = { imsak: r.Imsak, gunes: r.Gunes, ogle: r.Ogle, ikindi: r.Ikindi, aksam: r.Aksam, yatsi: r.Yatsi };
    });
    if (!Object.keys(days).length) throw new Error('no times');
    const data = { districtId: s.districtId, fetchedAt: Date.now(), days };
    localStorage.setItem(this.TIMES_KEY, JSON.stringify(data));
    return data;
  },

  at(dateKey, hhmm, plusMinutes) {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    const [y, mo, d] = dateKey.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m + (plusMinutes || 0), 0, 0);
  },

  // Everything to schedule for the coming days, soonest first
  plan(s, times) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const now = Date.now();
    const out = [];
    for (let i = 0; i <= this.DAYS_AHEAD; i++) {
      const day = new Date();
      day.setDate(day.getDate() + i);
      const key = formatDateKey(day);
      if (s.daily) {
        const at = this.at(key, s.dailyTime || '21:45', 0);
        if (at && at.getTime() > now + 5000) {
          out.push({ id: this.ID_BASE + i * 10, at, title: dict.rem_daily_title, body: dict.rem_daily_body, extra: { kind: 'daily', date: key } });
        }
      }
      // The journal: not on a day that is already written
      if (s.journal && !STATE.journal[key]) {
        const at = this.at(key, s.journalTime, 0);
        if (at && at.getTime() > now + 5000) {
          out.push({ id: this.ID_BASE + i * 10 + 7, at, title: dict.rem_journal_title, body: dict.rem_journal_body, extra: { kind: 'journal', date: key } });
        }
      }
      // Comes with the daily check-in: one note on Friday that last week's review is ready
      if (s.daily && WeeklyReview.isDue(day)) {
        const at = this.at(key, this.REVIEW_TIME, 0);
        if (at && at.getTime() > now + 5000) {
          out.push({ id: this.ID_BASE + i * 10 + 6, at, title: dict.rem_review_title, body: dict.rem_review_body, extra: { kind: 'review', date: key } });
        }
      }
      const t = s.prayers && times && times.days ? times.days[key] : null;
      if (s.dhikr) {
        const avoid = [];
        if (t) PRAYER_SLOTS.forEach(p => {
          const at = this.at(key, t[p.time], this.offset(p, s));
          if (at) avoid.push(at.getHours() * 60 + at.getMinutes());
        });
        if (s.daily) { const at = this.at(key, s.dailyTime || '21:45', 0); if (at) avoid.push(at.getHours() * 60 + at.getMinutes()); }
        if (s.journal) { const at = this.at(key, s.journalTime, 0); if (at) avoid.push(at.getHours() * 60 + at.getMinutes()); }
        if (s.daily && WeeklyReview.isDue(day)) { const at = this.at(key, this.REVIEW_TIME, 0); avoid.push(at.getHours() * 60 + at.getMinutes()); }
        this.dhikrMoments(s, key, avoid).forEach((z, n) => {
          const at = this.at(key, '00:00', z.minute);
          if (!at || at.getTime() <= now + 5000) return;
          const text = this.dhikrText(z.dhikr, dict);
          out.push({ id: this.ID_BASE + 100 + i * 20 + n, at, title: text.title, body: text.body, channelId: this.DHIKR_CHANNEL, extra: { kind: 'dhikr', date: key, idx: z.dhikr } });
        });
      }
      if (!t) continue;
      PRAYER_SLOTS.forEach(p => {
        const at = this.at(key, t[p.time], this.offset(p, s));
        if (!at || at.getTime() <= now + 5000) return;
        const name = dict[p.name];
        out.push({
          id: this.ID_BASE + i * 10 + p.slot, at,
          title: dict.rem_prayer_title.replace('{p}', name),
          body: dict.rem_prayer_body.replace('{p}', name),
          actionTypeId: 'istikamet-prayer',
          extra: { kind: 'prayer', date: key, key: p.key, adhan: t[p.time] }
        });
      });
    }
    return out.sort((a, b) => a.at - b.at);
  },

  async ensurePermission(LN, ask) {
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted' && ask) perm = await LN.requestPermissions();
    return perm.display === 'granted';
  },

  // Replace every pending reminder of ours with a fresh plan
  async reschedule(ask = false) {
    const LN = this.plugin();
    if (!LN) return { native: false };
    const s = this.settings();
    if (!(await this.ensurePermission(LN, ask))) return this.afterSchedule({ native: true, permission: false });
    await this.setupNative(LN);
    let times = null;
    let timesError = false;
    if (s.prayers && s.districtId) {
      try { times = await this.ensureTimes(); } catch (e) { times = this.times(); timesError = true; }
    }
    const pending = await LN.getPending();
    const ours = (pending.notifications || []).filter(n => n.id >= this.ID_BASE && n.id < this.ID_BASE + 1000);
    if (ours.length) await LN.cancel({ notifications: ours.map(n => ({ id: n.id })) });
    const all = this.plan(s, times);
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    // With the pop-up plugin, dhikr go through it: over other apps when the phone is in use, a notification otherwise
    // and so do prayers on APKs that can mark them (status.prayer)
    const OV = this.overlay();
    let st = null;
    if (OV) { try { st = await OV.status(); } catch (e) { st = null; } }
    const popKinds = !st ? [] : st.prayer ? ['dhikr', 'prayer'] : ['dhikr'];
    const list = all.filter(n => !popKinds.includes(n.extra.kind));
    let overlay = null;
    if (st) {
      try {
        await OV.schedule({
          items: all.filter(n => popKinds.includes(n.extra.kind)).map(n => n.extra.kind === 'prayer'
            ? this.prayerItem(n.extra, dict, n.id, n.at.getTime())
            : this.overlayItem(n.extra.idx, dict, n.id, n.at.getTime())),
          labels: this.overlayLabels(dict)
        });
        overlay = !!st.overlay;
      } catch (e) { overlay = null; }
    }
    if (list.length) {
      await LN.schedule({
        notifications: list.map(n => ({
          id: n.id, title: n.title, body: n.body, extra: n.extra,
          actionTypeId: n.actionTypeId, channelId: n.channelId || 'istikamet-reminders',
          smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
          schedule: { at: n.at, allowWhileIdle: true }
        }))
      });
    }
    let exact = true;
    try { if (LN.checkExactNotificationSetting) exact = (await LN.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (e) { /* older Android */ }
    const kinds = k => all.filter(n => n.extra.kind === k).length;
    const prayers = kinds('prayer');
    const problem = !s.prayers ? null : !s.districtId ? 'no_place' : !prayers ? 'times' : null;
    this._last = { native: true, permission: true, count: all.length, daily: kinds('daily'), dhikr: kinds('dhikr'), prayers, problem, next: all[0] || null, timesError, exact, overlay };
    this.afterSchedule(this._last);
    return this._last;
  },

  async setupNative(LN) {
    if (this._native) return;
    this._native = true;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    try {
      await LN.createChannel({ id: 'istikamet-reminders', name: dict.rem_title, importance: 4, visibility: 1, vibration: true });
      // Importance 5 makes Android pop the notification over the screen. A channel's importance
      // can't change after creation, so the old quiet channel is replaced by a new id.
      await LN.createChannel({ id: this.DHIKR_CHANNEL, name: dict.rem_dhikr, importance: 5, visibility: 1, vibration: true });
      if (LN.deleteChannel) await LN.deleteChannel({ id: 'istikamet-dhikr' }).catch(() => {});
    } catch (e) { /* channels need Android 8+ */ }
    await LN.registerActionTypes({ types: [{ id: 'istikamet-prayer', actions: [
      { id: 'mosque', title: dict.rem_action_yes },
      { id: 'open', title: dict.rem_action_open }
    ] }] });
  },

  // Tapping a reminder opens the day; "Prayed with the congregation" marks the fard right away
  // ---------- Dhikr pop-up: big text and a tap counter ----------
  dhikrIndex(notification) {
    const extra = (notification && notification.extra) || {};
    if (Number.isInteger(extra.idx) && DHIKRS[extra.idx]) return extra.idx;
    const byTitle = DHIKRS.findIndex(d => d.ar === (notification && notification.title));
    return byTitle >= 0 ? byTitle : null;
  },

  // Payload for dhikr-popup.html (same page in the app and over other apps on Android)
  popupPayload(idx, dict) {
    const item = this.overlayItem(idx, dict, 0, 0);
    return { item: { ar: item.ar, tl: item.tl, mean: item.mean, cat: item.cat, n: item.n, idx }, labels: this.overlayLabels(dict) };
  },

  showDhikr(idx) {
    if (!DHIKRS[idx]) return;
    this.showPopup(this.popupPayload(idx, TRANSLATIONS[STATE.language] || TRANSLATIONS.en));
  },

  showPopup(payload) {
    const host = document.getElementById('dhikr-modal');
    if (!host) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    payload.scheme = getComputedStyle(document.documentElement).colorScheme || 'normal';
    const frame = document.createElement('iframe');
    frame.title = dict.rem_dhikr;
    frame.src = 'dhikr-popup.html#' + encodeURIComponent(JSON.stringify(payload));
    host.replaceChildren(frame);
    host.hidden = false;
    frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* not ready */ } });
  },

  closeDhikr() {
    const host = document.getElementById('dhikr-modal');
    if (!host) return;
    host.hidden = true;
    host.replaceChildren();
  },

  setupDhikrModal() {
    if (this._dhikrSetup) return;
    this._dhikrSetup = true;
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'istikamet-dhikr-close') this.closeDhikr();
      if (e.data.type === 'istikamet-prayer-mark') this.markKeys(e.data.date, e.data.keys);
    });
  },

  // Opening the app: a dhikr that arrived while it was closed and wasn't tapped is shown big
  async showMissedDhikr() {
    const LN = this.plugin();
    if (!LN || !LN.getDeliveredNotifications) return;
    try {
      const { notifications = [] } = await LN.getDeliveredNotifications();
      const dhikrs = notifications.filter(n => this.dhikrIndex(n) !== null);
      if (!dhikrs.length) return;
      const latest = dhikrs.reduce((a, b) => (b.id > a.id ? b : a));
      this.showDhikr(this.dhikrIndex(latest));
      if (LN.removeDeliveredNotifications) await LN.removeDeliveredNotifications({ notifications: dhikrs });
    } catch (e) { /* not supported on this device */ }
  },

  listen() {
    this.setupDhikrModal();
    const LN = this.plugin();
    if (!LN || this._listening) return;
    this._listening = true;
    const OV = this.overlay();
    if (OV && OV.addListener) Promise.resolve(OV.addListener('marked', () => this.applyMarks())).catch(() => {});
    // Arrives while the app is open: show it right away
    LN.addListener('localNotificationReceived', notification => {
      const idx = this.dhikrIndex(notification);
      if (idx !== null && (notification.extra || {}).kind !== 'prayer') this.showDhikr(idx);
    });
    LN.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      const extra = (notification && notification.extra) || {};
      if (extra.kind === 'dhikr' || extra.kind === 'dhikr-test') {
        const idx = this.dhikrIndex(notification);
        if (idx !== null) this.showDhikr(idx);
        return;
      }
      if (!extra.date) return;
      if (actionId === 'mosque' && extra.key) this.markKeys(extra.date, [extra.key]);
      const [y, m, d] = extra.date.split('-').map(Number);
      STATE.activeDate = new Date(y, m - 1, d);
      if (STATE.authenticated) {
        UIController.loadDateData();
        UIController.showTab(({ review: 'overview-tab', journal: 'journal-tab' })[extra.kind] || 'today-tab');
        if (extra.kind === 'review') { const box = document.getElementById('review-section'); if (box) box.scrollIntoView({ block: 'start' }); }
      }
    });
  },

  // ---------- Settings card ----------
  async renderSettings() {
    const box = document.getElementById('reminder-section');
    if (!box) return;
    const s = this.settings();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('rem-daily-on').checked = s.daily;
    document.getElementById('rem-daily-time').value = s.dailyTime;
    document.getElementById('rem-journal-on').checked = s.journal;
    document.getElementById('rem-journal-time').value = s.journalTime;
    document.getElementById('rem-prayer-on').checked = s.prayers;
    document.getElementById('rem-fajr-off').value = s.fajrAfter;
    document.getElementById('rem-other-off').value = s.otherAfter;
    document.getElementById('rem-maghrib-off').value = s.maghribAfter;
    document.getElementById('rem-dhikr-on').checked = s.dhikr;
    document.getElementById('rem-dhikr-from').value = s.dhikrFrom;
    document.getElementById('rem-dhikr-to').value = s.dhikrTo;
    document.getElementById('rem-dhikr-cats').innerHTML = DHIKR_CATS.map(c => `<label class="rem-chip"><input type="checkbox" value="${c}"${(s.dhikrCats || []).includes(c) ? ' checked' : ''}><span>${escapeHTML(dict['rem_cat_' + c])}</span></label>`).join('');
    const todayKey = formatDateKey(new Date());
    const moments = s.dhikr ? this.dhikrMoments(s, todayKey, []) : [];
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    document.getElementById('rem-dhikr-today').textContent = s.dhikr
      ? dict.rem_dhikr_today.replace('{n}', moments.length).replace('{left}', moments.filter(z => z.minute > nowMin).length) : '';
    this.renderOverlayRow();
    document.getElementById('rem-web-note').hidden = !!this.plugin();
    await this.fillCities(s);
    this.renderToday();
    if (this._last && this._last.native) this.showStatus(this._last, dict);
  },

  async fillCities(s) {
    const city = document.getElementById('rem-city');
    const district = document.getElementById('rem-district');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const opt = (v, t, sel) => `<option value="${escapeHTML(v)}"${sel ? ' selected' : ''}>${escapeHTML(t)}</option>`;
    try {
      if (!this._cities) this._cities = await this.fetchJSON('/sehirler/2');
      city.innerHTML = opt('', dict.rem_pick_city, !s.cityId) + this._cities.map(c => opt(c.SehirID, c.SehirAdi, c.SehirID === s.cityId)).join('');
      if (s.cityId) {
        this._districts = this._districts || {};
        if (!this._districts[s.cityId]) this._districts[s.cityId] = await this.fetchJSON(`/ilceler/${encodeURIComponent(s.cityId)}`);
        district.innerHTML = opt('', dict.rem_pick_district, !s.districtId) + this._districts[s.cityId].map(d => opt(d.IlceID, d.IlceAdi, d.IlceID === s.districtId)).join('');
        district.disabled = false;
      } else {
        district.innerHTML = opt('', dict.rem_pick_district, true);
        district.disabled = true;
      }
    } catch (e) {
      document.getElementById('rem-status').textContent = dict.rem_offline;
    }
  },

  // Today's Diyanet times next to when each reminder goes off
  async renderToday() {
    const box = document.getElementById('rem-today');
    const s = this.settings();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    if (!s.districtId) { box.innerHTML = `<p class="muted">${escapeHTML(dict.rem_need_place)}</p>`; return; }
    let times = this.times();
    try { times = await this.ensureTimes(); } catch (e) { /* use the cache */ }
    const t = times && times.days && times.days[formatDateKey(new Date())];
    if (!t) { box.innerHTML = `<p class="muted">${escapeHTML(dict.rem_offline)}</p>`; return; }
    const fmt = (d) => d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '–';
    const key = formatDateKey(new Date());
    box.innerHTML = `<table class="rem-table">
      <thead><tr><th>${escapeHTML(dict.rem_col_prayer)}</th><th>${escapeHTML(dict.rem_col_time)}</th><th>${escapeHTML(dict.rem_col_alert)}</th></tr></thead>
      <tbody>${PRAYER_SLOTS.map(p => {
        const after = this.offset(p, s);
        return `<tr><td>${escapeHTML(dict[p.name])}${p.fajr ? ` <small>(${escapeHTML(dict.rem_imsak)})</small>` : ''}</td>
          <td dir="ltr">${escapeHTML(t[p.time] || '–')}</td><td dir="ltr">${s.prayers ? fmt(this.at(key, t[p.time], after)) : '–'}</td></tr>`;
      }).join('')}</tbody></table>
      <p class="muted rem-source">${escapeHTML(dict.rem_source.replace('{place}', `${s.districtName}, ${s.cityName}`))}</p>`;
  },

  // Settings: the "display over other apps" permission the pop-up needs
  async renderOverlayRow() {
    const OV = this.overlay();
    const row = document.getElementById('rem-overlay-row');
    const note = document.getElementById('rem-dhikr-popup-note');
    if (!row) return;
    row.hidden = !OV;
    if (note) note.hidden = !!OV;
    if (!OV) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    let granted = false;
    try { granted = !!(await OV.status()).overlay; } catch (e) { granted = false; }
    document.getElementById('rem-overlay-text').textContent = granted ? dict.rem_overlay_on : dict.rem_overlay_off;
    document.getElementById('rem-overlay-btn').hidden = granted;
    row.classList.toggle('is-on', granted);
  },

  showStatus(r, dict) {
    const el = document.getElementById('rem-status');
    if (!r.native) { el.textContent = ''; return; }
    if (!r.permission) { el.textContent = dict.rem_no_permission; return; }
    let text = dict.rem_scheduled_split.replace('{p}', r.prayers || 0).replace('{d}', r.daily || 0).replace('{z}', r.dhikr || 0);
    if (r.problem === 'no_place') text += ' ' + dict.rem_need_place;
    else if (r.problem === 'times') text += ' ' + dict.rem_offline;
    if (r.next) text += ' ' + dict.rem_next.replace('{t}', r.next.at.toLocaleString(appLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }));
    if (r.timesError && r.problem !== 'times') text += ' ' + dict.rem_offline;
    if (!r.exact) text += ' ' + dict.rem_not_exact;
    el.textContent = text;
    document.getElementById('rem-exact-btn').hidden = r.exact !== false;
  },

  async apply(ask) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    try {
      const r = await this.reschedule(ask);
      this.showStatus(r, dict);
    } catch (e) {
      document.getElementById('rem-status').textContent = dict.rem_error;
    }
    this.renderToday();
  },

  setupSettings() {
    const box = document.getElementById('reminder-section');
    if (!box || this._setup) return;
    this._setup = true;
    const update = (patch, ask) => { this.save(Object.assign(this.settings(), patch)); this.apply(ask); };
    document.getElementById('rem-daily-on').addEventListener('change', e => update({ daily: e.target.checked }, true));
    document.getElementById('rem-daily-time').addEventListener('change', e => { if (/^\d{2}:\d{2}$/.test(e.target.value)) update({ dailyTime: e.target.value }); });
    document.getElementById('rem-journal-on').addEventListener('change', e => update({ journal: e.target.checked }, true));
    document.getElementById('rem-journal-time').addEventListener('change', e => { if (/^\d{2}:\d{2}$/.test(e.target.value)) update({ journalTime: e.target.value }); });
    document.getElementById('rem-prayer-on').addEventListener('change', e => update({ prayers: e.target.checked }, true));
    const minutes = (v) => Math.min(Math.max(parseInt(v, 10) || 0, 0), 180);
    document.getElementById('rem-fajr-off').addEventListener('change', e => update({ fajrAfter: minutes(e.target.value) }));
    document.getElementById('rem-other-off').addEventListener('change', e => update({ otherAfter: minutes(e.target.value) }));
    document.getElementById('rem-maghrib-off').addEventListener('change', e => update({ maghribAfter: minutes(e.target.value) }));
    document.getElementById('rem-dhikr-on').addEventListener('change', e => { update({ dhikr: e.target.checked }, true); this.renderSettings(); });
    const hhmm = v => /^\d{2}:\d{2}$/.test(v);
    document.getElementById('rem-dhikr-from').addEventListener('change', e => { if (hhmm(e.target.value)) { update({ dhikrFrom: e.target.value }); this.renderSettings(); } });
    document.getElementById('rem-dhikr-to').addEventListener('change', e => { if (hhmm(e.target.value)) { update({ dhikrTo: e.target.value }); this.renderSettings(); } });
    document.getElementById('rem-dhikr-cats').addEventListener('change', () => {
      const cats = [...document.querySelectorAll('#rem-dhikr-cats input:checked')].map(i => i.value);
      update({ dhikrCats: cats });
      this.renderSettings();
    });
    document.getElementById('rem-city').addEventListener('change', async e => {
      const c = (this._cities || []).find(x => x.SehirID === e.target.value);
      this.save(Object.assign(this.settings(), { cityId: c ? c.SehirID : '', cityName: c ? c.SehirAdi : '', districtId: '', districtName: '' }));
      await this.fillCities(this.settings());
      this.renderToday();
    });
    document.getElementById('rem-district').addEventListener('change', e => {
      const s = this.settings();
      const d = ((this._districts || {})[s.cityId] || []).find(x => x.IlceID === e.target.value);
      localStorage.removeItem(this.TIMES_KEY);
      update({ districtId: d ? d.IlceID : '', districtName: d ? d.IlceAdi : '' }, true);
    });
    document.getElementById('rem-test').addEventListener('click', async () => {
      const LN = this.plugin();
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      const status = document.getElementById('rem-status');
      if (!LN) { status.textContent = dict.rem_web_only; return; }
      if (!(await this.ensurePermission(LN, true))) { status.textContent = dict.rem_no_permission; return; }
      await this.setupNative(LN);
      const p = PRAYER_SLOTS[1];
      const OV = this.overlay();
      try {
        const st = OV ? await OV.status() : null;
        if (st && st.prayer) {
          // no date: trying it out never marks a real prayer
          const item = this.prayerItem({ key: p.key, adhan: '12:00' }, dict, this.ID_BASE + 999, Date.now() + 5000);
          item.date = '';
          await OV.test({ item, labels: this.overlayLabels(dict), delayMs: 5000 });
          status.textContent = st.overlay ? dict.rem_dhikr_test_pop : dict.rem_test_sent;
          return;
        }
      } catch (e) { /* fall back to a plain notification */ }
      await LN.schedule({ notifications: [{
        id: this.ID_BASE + 999, title: dict.rem_prayer_title.replace('{p}', dict[p.name]), body: dict.rem_prayer_body.replace('{p}', dict[p.name]),
        actionTypeId: 'istikamet-prayer', channelId: 'istikamet-reminders', smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
        extra: { kind: 'test', date: formatDateKey(new Date()) }, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }
      }] });
      status.textContent = dict.rem_test_sent;
    });
    document.getElementById('rem-overlay-btn').addEventListener('click', async () => {
      const OV = this.overlay();
      if (!OV) return;
      try { await OV.openOverlaySettings(); } catch (e) { /* settings screen missing */ }
      this._ranAt = 0; // reschedule when the user comes back
    });
    document.getElementById('rem-dhikr-test').addEventListener('click', async () => {
      const LN = this.plugin();
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      const status = document.getElementById('rem-status');
      const idx = Math.floor(Math.random() * DHIKRS.length);
      if (!LN) { this.showDhikr(idx); return; }
      const OV = this.overlay();
      if (OV) {
        try {
          await OV.test({ item: this.overlayItem(idx, dict, 700998, Date.now() + 5000, { kind: 'dhikr-test' }), labels: this.overlayLabels(dict), delayMs: 5000 });
          const granted = !!(await OV.status()).overlay;
          status.textContent = granted ? dict.rem_dhikr_test_pop : dict.rem_dhikr_test_sent;
          return;
        } catch (e) { /* fall back to a plain notification */ }
      }
      if (!(await this.ensurePermission(LN, true))) { status.textContent = dict.rem_no_permission; return; }
      await this.setupNative(LN);
      const text = this.dhikrText(idx, dict);
      await LN.schedule({ notifications: [{
        id: this.ID_BASE + 998, title: text.title, body: text.body, channelId: this.DHIKR_CHANNEL,
        smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
        extra: { kind: 'dhikr-test', idx }, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }
      }] });
      status.textContent = dict.rem_dhikr_test_sent;
    });
    document.getElementById('rem-exact-btn').addEventListener('click', async () => {
      const LN = this.plugin();
      try { if (LN && LN.changeExactNotificationSetting) await LN.changeExactNotificationSetting(); } catch (e) { /* not available */ }
      this.apply(false);
    });
  },

  // On start and whenever the app comes back to the front (at most every few hours)
  start() {
    this.listen();
    this.setupSettings();
    const run = () => {
      if (!this.plugin()) return;
      if (this._ranAt && Date.now() - this._ranAt < 3 * 3600 * 1000) return;
      this._ranAt = Date.now();
      // The first run in the app asks for notification permission once
      const ask = !localStorage.getItem('hrt_rem_asked');
      if (ask) localStorage.setItem('hrt_rem_asked', '1');
      this.reschedule(ask).catch(() => {});
    };
    this.renderNotice();
    const banner = document.getElementById('rem-banner-go');
    if (banner) banner.addEventListener('click', () => setTimeout(() => {
      const card = document.getElementById('reminder-section');
      if (card) card.scrollIntoView({ block: 'start' });
    }, 300));
    run();
    this.applyMarks();
    this.takeOpened();
    this.showMissedDhikr();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      run();
      this.applyMarks();
      this.takeOpened();
      this.showMissedDhikr();
      if (document.getElementById('settings-tab') && document.getElementById('settings-tab').classList.contains('active')) this.renderOverlayRow();
    });
  }
};
