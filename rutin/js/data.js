// ================= STORAGE ADAPTER =================
const StorageManager = {
  loadDatabase() {
    const data = localStorage.getItem('hrt_db');
    STATE.db = data ? JSON.parse(data) : {};
  },

  saveDatabase() {
    localStorage.setItem('hrt_db', JSON.stringify(STATE.db));
    SyncEngine.markChanged();
  },

  loadJournal() {
    const data = localStorage.getItem('hrt_journal');
    STATE.journal = data ? JSON.parse(data) : {};
  },

  saveJournal() {
    localStorage.setItem('hrt_journal', JSON.stringify(STATE.journal));
    SyncEngine.markChanged();
  },

  loadFinance() {
    const data = localStorage.getItem('hrt_finance');
    if (data) {
      STATE.finance = JSON.parse(data);
      // Migrate old hardcoded Turkish default names → English defaults
      const legacyMap = {
        cash:     { old: "Nakit C\u00fczdan", newName: "Cash Wallet"   },
        bank:     { old: "Banka Hesab\u0131", newName: "Bank Account"  },
        credit:   { old: "Kredi Kart\u0131",  newName: "Credit Card"   },
        business: { old: "\u015eirket Kart\u0131", newName: "Business Card" }
      };
      let migrated = false;
      Object.keys(legacyMap).forEach(k => {
        const acc = STATE.finance.accounts && STATE.finance.accounts[k];
        if (acc && acc.name === legacyMap[k].old) {
          acc.name = legacyMap[k].newName;
          migrated = true;
        }
      });
      if (migrated) this.saveFinance();
    } else {
      STATE.finance = {
        accounts: {
          cash: { name: "Cash Wallet", balance: 0 },
          bank: { name: "Bank Account", balance: 0 }
        },
        transactions: []
      };
      this.saveFinance();
    }
    this.migrateAccounts();
    this.fixAccountCurrencies();
    this.migrateCategories();
  },

  // Categories v2: transactions move from the old general categories to the new ones.
  migrateCategories() {
    if (localStorage.getItem('hrt_fin_categories_v2') === '1') return;
    let changed = false;
    (STATE.finance.transactions || []).forEach(tx => {
      const next = recategorize(tx);
      if (next && next !== tx.category) {
        tx.category = next;
        changed = true;
      }
    });
    localStorage.setItem('hrt_fin_categories_v2', '1');
    if (changed) this.saveFinance();
  },

  saveFinance() {
    localStorage.setItem('hrt_finance', JSON.stringify(STATE.finance));
    SyncEngine.markChanged();
  },

  // Accounts v2: every account has a bank and a currency, and the user's bank accounts are added once.
  // Untouched first-run accounts (zero or demo balance, never used) are dropped; everything else is kept.
  migrateAccounts() {
    if (localStorage.getItem('hrt_fin_accounts_v2') === '1') return;
    const accounts = STATE.finance.accounts || (STATE.finance.accounts = {});
    const used = new Set();
    (STATE.finance.transactions || []).forEach(tx => {
      used.add(tx.account);
      if (tx.targetAccount) used.add(tx.targetAccount);
    });
    Object.keys(accounts).forEach(k => {
      const acc = accounts[k];
      const balance = Number(acc.balance) || 0;
      if (!acc.icon && !acc.bank && !used.has(k) && (balance === 0 || DEMO_ACCOUNT_BALANCES.includes(balance))) {
        delete accounts[k];
        return;
      }
      if (!acc.bank) acc.bank = guessBank(k, acc.name);
      if (!acc.currency) acc.currency = 'TRY';
      delete acc.icon;
    });
    const present = new Set(Object.values(accounts).map(a => a.bank));
    Object.keys(ACCOUNT_SEED).forEach(k => {
      const [bank, name, currency] = ACCOUNT_SEED[k];
      if (accounts[k] || present.has(bank)) return;
      accounts[k] = { name, balance: 0, bank, currency, seed: true };
    });
    localStorage.setItem('hrt_fin_accounts_v2', '1');
    this.saveFinance();
  },

  // Accounts v3: accounts named for a foreign currency ("Albaraka USD") were tagged TL by v2.
  // They hold that currency, and so do all their transactions.
  fixAccountCurrencies() {
    if (localStorage.getItem('hrt_fin_accounts_v3') === '1') return;
    const patterns = [['USD', /\b(usd|dolar|dollar)\b|\$/i], ['SAR', /\b(sar|riyal)\b/i], ['SYP', /\b(syp|suriye)\b/i]];
    let changed = false;
    Object.keys(STATE.finance.accounts || {}).forEach(k => {
      const acc = STATE.finance.accounts[k];
      if (acc.seed || (acc.currency && acc.currency !== 'TRY')) return;
      const hit = patterns.find(([, re]) => re.test(acc.name || ''));
      if (!hit) return;
      acc.currency = hit[0];
      STATE.finance.transactions.forEach(tx => {
        if (tx.account === k && (!tx.currency || tx.currency === 'TRY')) tx.currency = hit[0];
      });
      changed = true;
    });
    localStorage.setItem('hrt_fin_accounts_v3', '1');
    if (changed) this.saveFinance();
  },

  loadCalendar() {
    const data = localStorage.getItem('hrt_calendar');
    if (data) {
      try {
        let events = JSON.parse(data);
        if (Array.isArray(events)) {
          // Filter out any legacy events that lack a 'date' property
          const filtered = events.filter(evt => evt && evt.date);
          if (filtered.length !== events.length) {
            STATE.calendar = filtered;
            this.saveCalendar();
          } else {
            STATE.calendar = events;
          }
        } else {
          STATE.calendar = [];
        }
      } catch (e) {
        STATE.calendar = [];
      }
    } else {
      STATE.calendar = [];
    }
  },

  saveCalendar() {
    localStorage.setItem('hrt_calendar', JSON.stringify(STATE.calendar));
    SyncEngine.markChanged();
  },

  getDayState(dateKey) {
    if (!STATE.db[dateKey]) {
      STATE.db[dateKey] = {
        fajr_sunnah: false,
        fajr_fard: false,
        morning_dhikr: false,
        quran_devotion: false,
        intellectual_growth: false,
        physical_training: false,
        nutritional_fuel: false,
        horizon_sync: false,
        duha_prayer: false,
        dhuhr_sunnah1: false,
        dhuhr_fard: false,
        dhuhr_sunnah2: false,
        asr_sunnah: false,
        asr_fard: false,
        evening_dhikr: false,
        maghrib_fard: false,
        maghrib_sunnah: false,
        isha_sunnah1: false,
        isha_fard: false,
        isha_sunnah2: false,
        witr_prayer: false,
        mind_log: false,
        fin_flow: false
      };
    }
    
    // Safety check: ensure all 23 properties exist in loaded object
    const dayData = STATE.db[dateKey];
    ROUTINE_KEYS.forEach(key => {
      if (KEY_SINCE[key] && dateKey < KEY_SINCE[key]) return;
      if (RETIRED_KEYS[key] && dateKey >= RETIRED_KEYS[key]) {
        if (dayData[key] === false) delete dayData[key];
        return;
      }
      if (dayData[key] === undefined) {
        dayData[key] = false;
      }
    });
    
    return dayData;
  },

  saveDayState(dateKey, dayData) {
    STATE.db[dateKey] = dayData;
    this.saveDatabase();
    Reminders.answered(dateKey, dayData);
  },

  getPersonalBest() {
    return parseInt(localStorage.getItem('hrt_best_streak') || '0', 10);
  },

  savePersonalBest(val) {
    localStorage.setItem('hrt_best_streak', val.toString());
  }
};

// ================= DUAL CALENDAR ENGINE =================
const CalendarEngine = {
  getGregorianString(date) {
    const options = { weekday: 'long', month: 'long', day: 'numeric' };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
    return date.toLocaleDateString(appLocale(), options);
  },

  hijriMonths: {
    en: [
      "Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani",
      "Jumada al-Awwal", "Jumada al-Thani", "Rajab", "Sha'ban",
      "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"
    ],
    tr: [
      "Muharrem", "Safer", "Rebiülevvel", "Rebiülahir",
      "Cemaziyelevvel", "Cemaziyelahir", "Recep", "Şaban",
      "Ramazan", "Şevval", "Zilkade", "Zilhicce"
    ],
    ar: [
      "محرم", "صفر", "ربيع الأول", "ربيع الآخر",
      "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان",
      "رمضان", "شوال", "ذو القعدة", "ذو الحجة"
    ]
  },

  getHijriParts(date) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric'
      });
      const parts = formatter.formatToParts(date);
      const day = parseInt(parts.find(p => p.type === 'day').value, 10);
      const month = parseInt(parts.find(p => p.type === 'month').value, 10);
      const year = parseInt(parts.find(p => p.type === 'year').value, 10);
      return { day, month, year };
    } catch (e) {
      return null;
    }
  },

  getHijriString(date) {
    const parts = this.getHijriParts(date);
    if (!parts) return '';
    
    const lang = STATE.language || 'en';
    const monthList = this.hijriMonths[lang] || this.hijriMonths.en;
    const monthName = monthList[parts.month - 1] || monthList[0];
    
    if (lang === 'en') {
      return `${monthName} ${parts.day}, ${parts.year} AH`;
    } else if (lang === 'tr') {
      return `${parts.day} ${monthName} ${parts.year} H`;
    } else if (lang === 'ar') {
      return `${parts.day} ${monthName} ${parts.year} هـ`;
    }
    return `${monthName} ${parts.day}, ${parts.year} AH`;
  },

  getHijriStringShort(date) {
    const parts = this.getHijriParts(date);
    if (!parts) return '';
    
    const lang = STATE.language || 'en';
    const monthList = this.hijriMonths[lang] || this.hijriMonths.en;
    const monthName = monthList[parts.month - 1] || monthList[0];
    
    return `${parts.day} ${monthName}`;
  },

  getDaysInMonth(year, month) {
    const dates = [];
    const date = new Date(year, month, 1);
    while (date.getMonth() === month) {
      dates.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return dates;
  }
};

// ================= STREAK & COMPLETION ENGINE =================
// The 40-day goal: every fard of the day with the congregation, catching the opening takbir.
// A day counts when all five are at level 2; today only adds once it is complete, it never breaks the run.
// Reading: pages a day go into the day's record (quran_pages, hifz_count, book_pages), so they sync with
// the routines. Quran and memorization are logged by Tesbit; where the book stands is worked out here.
const Reading = {
  KEY: 'hrt_reading',
  DAY_FIELDS: { quran: 'quran_pages', hifz: 'hifz_count', book: 'book_pages' },
  ROUTINE: { quran: 'quran_devotion', hifz: 'daily_hifz', book: 'intellectual_growth' },

  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    s.targets = { quran: 40, hifz: 1, book: 10, ...(s.targets || {}) };
    s.books = Array.isArray(s.books) ? s.books : [];
    s.waiting = Array.isArray(s.waiting) ? s.waiting : []; // started or planned, {title, total, read, note}
    return s;
  },
  write(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },
  toRecords() {
    const raw = localStorage.getItem(this.KEY);
    if (raw === null) return {};
    try { return { reading: JSON.parse(raw) }; } catch (e) { return {}; }
  },
  fromRecords(values) {
    if (values && values.reading) this.write(values.reading);
  },

  // Pages logged in [fromKey, toKey], both "YYYY-MM-DD"
  sum(field, fromKey, toKey) {
    return Object.keys(STATE.db).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= fromKey && k <= toKey)
      .reduce((n, k) => n + (Number(STATE.db[k][field]) || 0), 0);
  },
  // Pages a day over the last 14 days that had any reading
  pace(field, todayKey) {
    const from = new Date(todayKey + 'T12:00:00');
    from.setDate(from.getDate() - 13);
    const days = Object.keys(STATE.db).filter(k => k >= formatDateKey(from) && k <= todayKey && Number(STATE.db[k][field]) > 0);
    return days.length ? this.sum(field, formatDateKey(from), todayKey) / days.length : 0;
  },
  book(s, todayKey) {
    if (!s.book) return null;
    const read = Math.max(0, Math.min(s.book.total, s.book.offset + this.sum('book_pages', s.book.date, todayKey)));
    return { ...s.book, read };
  },

  // Change a day's count, then tick or untick the routine through its own checkbox (sounds, streak, sync)
  set(kind, value) {
    const key = formatDateKey(STATE.activeDate);
    const day = StorageManager.getDayState(key);
    const n = Math.max(0, Math.min(999, Math.round(Number(value) || 0)));
    if (n) day[this.DAY_FIELDS[kind]] = n; else delete day[this.DAY_FIELDS[kind]];
    StorageManager.saveDayState(key, day);
    const s = this.read();
    if (kind === 'book') this.finishBook(s, key);
    const cb = document.querySelector(`#today-tab .task-checkbox[data-key="${this.ROUTINE[kind]}"]`);
    if (cb && (n >= s.targets[kind]) !== cb.checked) cb.click();
    else UIController.updateProgressRing(day);
  },

  // A book read to its last page moves to the finished list
  finishBook(s, key) {
    const b = this.book(s, key);
    if (!b || b.read < b.total) return;
    s.books.push({ title: b.title, total: b.total, done: key, ...(b.note ? { note: b.note } : {}) });
    delete s.book;
    this.write(s);
  },

  // Other books wait with the page they were left at; one is current at a time
  makeCurrent(s, { title, total, read, note }) {
    const key = formatDateKey(STATE.todayDate);
    const b = this.book(s, key);
    if (b) s.waiting.push({ title: b.title, total: b.total, read: b.read, ...(b.note ? { note: b.note } : {}) });
    s.book = { title, total, date: key, offset: read - (Number((STATE.db[key] || {}).book_pages) || 0), ...(note ? { note } : {}) };
  },
  addBook(book) {
    const s = this.read();
    if (s.book) s.waiting.push(book); else this.makeCurrent(s, book);
    this.write(s);
    this.render();
  },
  switchBook(i) {
    const s = this.read();
    const [book] = s.waiting.splice(i, 1);
    if (!book) return;
    this.makeCurrent(s, book);
    this.write(s);
    this.render();
  },
  dropBook(i) {
    const s = this.read();
    s.waiting.splice(i, 1);
    this.write(s);
  },

  KINDS: { intellectual_growth: 'book' },

  open(kind) {
    const modal = document.getElementById('read-modal');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    modal.querySelectorAll('[data-read-block]').forEach(el => { el.hidden = el.dataset.readBlock !== kind; });
    modal.querySelectorAll('.read-form').forEach(f => { f.hidden = true; });
    document.getElementById('read-modal-title').textContent = dict[`habit_${this.ROUTINE[kind]}_title`];
    this.render();
    modal.classList.add('active');
    this._back = document.activeElement;
    const s = this.read();
    if (kind === 'book' && !this.book(s, formatDateKey(STATE.activeDate))) this.openForm('book');
  },
  close() {
    document.getElementById('read-modal').classList.remove('active');
    if (this._back && this._back.focus) this._back.focus();
    Edu.refresh();
  },

  render() {
    const panel = document.getElementById('read-book');
    if (!panel) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const day = STATE.db[key] || {};
    const input = document.getElementById('read-book-n');
    const today = Number(day.book_pages) || 0;
    if (document.activeElement !== input) input.value = today;
    document.getElementById('read-book-of').textContent = dict.read_of_book.replace('{n}', s.targets.book);
    document.getElementById('read-book-bar').style.width = Math.min(100, (today / s.targets.book) * 100) + '%';

    Object.entries(this.ROUTINE).forEach(([kind, routine]) => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      let sum = row.querySelector('.read-sum');
      if (!sum) { sum = document.createElement('span'); sum.className = 'read-sum'; row.appendChild(sum); }
      const n = Number(day[this.DAY_FIELDS[kind]]) || 0;
      sum.textContent = `${n}/${s.targets[kind]}`;
      sum.classList.toggle('is-done', n >= s.targets[kind]);
    });

    const b = this.book(s, key);
    document.getElementById('read-book-on').hidden = !b;
    document.getElementById('read-book-none').hidden = !!b;
    if (b) {
      document.getElementById('read-book-title').textContent = b.title;
      const pace = this.pace('book_pages', key);
      let text = dict.read_book_pages.replace('{p}', b.read).replace('{t}', b.total);
      if (pace > 0) text += ' · ' + dict.read_eta.replace('{d}', Math.ceil((b.total - b.read) / pace));
      document.getElementById('read-book-meta').textContent = text;
      document.getElementById('read-book-total').style.width = (b.read / b.total) * 100 + '%';
      const note = document.getElementById('read-book-note');
      if (document.activeElement !== note) note.value = b.note || '';
    }
    const year = key.slice(0, 4);
    const done = s.books.filter(x => (x.done || '').startsWith(year));
    const shelf = document.getElementById('read-shelf');
    shelf.textContent = done.length ? dict.read_shelf.replace('{n}', done.length) : '';
    this.renderShelf(s, dict);
  },

  // Every finished book, newest first, each opening to its notes
  renderShelf(s, dict) {
    const list = document.getElementById('read-shelf-list');
    if (!list || list.contains(document.activeElement)) return;
    const open = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.i));
    list.innerHTML = s.books.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => `
      <details class="shelf-book" data-i="${i}"${open.has(String(i)) ? ' open' : ''}>
        <summary><span>${escapeHTML(x.title)}</span><small>${x.done ? parseDateKey(x.done).toLocaleDateString(appLocale(), { month: 'short', year: 'numeric' }) : ''}</small></summary>
        <textarea rows="4" maxlength="20000" data-shelf-note="${i}" placeholder="${escapeHTML(dict.read_note_ph)}" aria-label="${escapeHTML(dict.read_note)}">${escapeHTML(x.note || '')}</textarea>
      </details>`).join('');
  },

  // Notes save a moment after typing stops
  saveNote(i, text) {
    const s = this.read();
    const target = i === null ? s.book : s.books[i];
    if (!target) return;
    if (text.trim()) target.note = text; else delete target.note;
    this.write(s);
  },

  openForm(kind) {
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const form = document.getElementById(`read-${kind}-form`);
    form.hidden = !form.hidden;
    if (kind === 'book') document.getElementById('read-book-none').hidden = !form.hidden || !!this.book(s, key);
    if (form.hidden) return;
    const b = this.book(s, key);
    form.elements.title.value = b ? b.title : '';
    form.elements.total.value = b ? b.total : '';
    form.elements.page.value = b ? b.read : '';
    form.elements.target.value = s.targets.book;
    form.elements[0].focus();
  },

  saveForm(kind, form) {
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const int = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
    const title = form.elements.title.value.trim().slice(0, 120);
    const total = int(form.elements.total.value, 1, 20000);
    if (!title) { form.elements.title.focus(); return; }
    const page = int(form.elements.page.value, 0, total);
    const note = s.book && s.book.note;
    s.book = { title, total, date: key, offset: page - (Number((STATE.db[key] || {}).book_pages) || 0), ...(note ? { note } : {}) };
    s.targets.book = int(form.elements.target.value, 1, 999);
    this.write(s);
    form.hidden = true;
    if (kind === 'book') this.finishBook(this.read(), key);
    this.render();
  },

  setup() {
    // A tap on these routines opens the sheet; the check box itself still ticks it by hand
    Object.entries(this.KINDS).forEach(([routine, kind]) => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      row.classList.add('has-sheet');
      row.addEventListener('click', e => {
        if (e.target.closest('input, .check')) return;
        e.preventDefault();
        this.open(kind);
      });
    });
    const modal = document.getElementById('read-modal');
    modal.querySelector('[data-read-close]').addEventListener('click', () => this.close());
    modal.addEventListener('click', e => { if (e.target === modal) this.close(); });
    modal.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
    ['book'].forEach(kind => {
      const input = document.getElementById(`read-${kind}-n`);
      if (!input) return;
      input.addEventListener('change', () => this.set(kind, input.value));
      document.querySelectorAll(`[data-read-step="${kind}"]`).forEach(btn => btn.addEventListener('click', () => {
        this.set(kind, (Number(input.value) || 0) + Number(btn.dataset.step));
      }));
    });
    const noteTimers = {}; // one per note, so typing in one never drops another's pending save
    const noteInput = (i, el) => { clearTimeout(noteTimers[i]); noteTimers[i] = setTimeout(() => this.saveNote(i, el.value), 600); };
    const noteFlush = (i, el) => { clearTimeout(noteTimers[i]); this.saveNote(i, el.value); };
    const bookNote = document.getElementById('read-book-note');
    bookNote.addEventListener('input', () => noteInput(null, bookNote));
    bookNote.addEventListener('blur', () => noteFlush(null, bookNote));
    const shelfList = document.getElementById('read-shelf-list');
    shelfList.addEventListener('input', e => { if (e.target.dataset.shelfNote) noteInput(Number(e.target.dataset.shelfNote), e.target); });
    shelfList.addEventListener('focusout', e => { if (e.target.dataset.shelfNote) noteFlush(Number(e.target.dataset.shelfNote), e.target); });
    ['book'].forEach(kind => {
      document.querySelectorAll(`[data-read-edit="${kind}"]`).forEach(btn => btn.addEventListener('click', () => this.openForm(kind)));
      const form = document.getElementById(`read-${kind}-form`);
      form.addEventListener('submit', e => { e.preventDefault(); this.saveForm(kind, form); });
      form.querySelector('[data-read-cancel]').addEventListener('click', () => { form.hidden = true; this.render(); });
    });
  }
};

const TakbirGoal = {
  TARGET: 40,
  full(day) { return PRAYER_SLOTS.every(p => jamaatLevel(day, p.key) === 2); },
  run(endDate) {
    let n = 0;
    const d = new Date(endDate);
    while (STATE.db[formatDateKey(d)] && this.full(STATE.db[formatDateKey(d)])) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  best() {
    let best = 0;
    let cur = 0;
    let prev = null;
    Object.keys(STATE.db).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().forEach(k => {
      if (!this.full(STATE.db[k])) { cur = 0; prev = null; return; }
      const [y, m, d] = k.split('-').map(Number);
      const t = Date.UTC(y, m - 1, d);
      cur = prev !== null && t - prev === 86400000 ? cur + 1 : 1;
      prev = t;
      if (cur > best) best = cur;
    });
    return best;
  },
  render() {
    const box = document.getElementById('ov-goal');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const today = new Date(STATE.todayDate);
    const todayData = STATE.db[formatDateKey(today)] || {};
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const doneToday = this.full(todayData);
    const days = doneToday ? this.run(today) : this.run(yesterday);
    const best = Math.max(this.best(), days);
    document.getElementById('goal-days').textContent = days;
    document.getElementById('goal-of').textContent = dict.goal_of.replace('{t}', this.TARGET);
    document.getElementById('goal-fill').style.width = `${Math.min(100, (days / this.TARGET) * 100)}%`;
    document.getElementById('goal-best').textContent = best ? dict.goal_best.replace('{n}', best) : '';
    box.classList.toggle('is-reached', days >= this.TARGET);
    const row = document.getElementById('goal-today');
    row.replaceChildren(...PRAYER_SLOTS.map(p => {
      const lv = jamaatLevel(todayData, p.key);
      const el = document.createElement('span');
      el.className = `goal-pr goal-pr--${lv}`;
      el.textContent = dict[p.name];
      el.title = `${dict[p.name]} · ${lv === 2 ? dict.fard_state_tekbir : lv === 1 ? dict.fard_state_jamaat : dict.fard_state_none}`;
      return el;
    }));
    const tekbirs = PRAYER_SLOTS.filter(p => jamaatLevel(todayData, p.key) === 2).length;
    document.getElementById('goal-note').textContent = days >= this.TARGET ? dict.goal_reached
      : doneToday ? dict.goal_today_done : dict.goal_today.replace('{n}', tekbirs);
    this.renderCalendar(today, dict);
  },

  // The last 40 days, one square each (darker = more prayers with the takbir), and the prayer missed most
  renderCalendar(today, dict) {
    const cal = document.getElementById('goal-cal');
    const weak = document.getElementById('goal-weak');
    if (!cal || !weak) return;
    const misses = PRAYER_SLOTS.map(() => 0);
    let tracked = 0;
    for (let i = this.TARGET; i >= 1; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const day = STATE.db[formatDateKey(d)];
      // today is still open, and a day with no fard marked is unknown, not missed
      if (day && PRAYER_SLOTS.some(p => jamaatLevel(day, p.key) > 0)) { tracked++; PRAYER_SLOTS.forEach((p, k) => { if (jamaatLevel(day, p.key) !== 2) misses[k]++; }); }
    }
    const days = Number(document.getElementById('goal-days').textContent) || 0;
    const doneToday = this.full(STATE.db[formatDateKey(today)] || {});
    cal.replaceChildren(...Array.from({ length: this.TARGET }, (_, i) => {
      const el = document.createElement('span');
      el.className = 'goal-cell' + (i < days ? ' is-done' : '') + (i === days - (doneToday ? 1 : 0) ? ' is-today' : '');
      el.title = String(i + 1);
      return el;
    }));
    cal.setAttribute('aria-label', dict.goal_cal_label);
    const worst = misses.indexOf(Math.max(...misses));
    weak.textContent = tracked && misses[worst] > 0
      ? dict.goal_weak.replace('{p}', dict[PRAYER_SLOTS[worst].name]).replace('{n}', misses[worst]).replace('{d}', tracked)
      : '';
  }
};

const StreakEngine = {
  calculateDailyPercentage(dayData) {
    const keys = trackedKeys(dayData);
    const checkedCount = keys.filter(key => dayData[key] === true).length;
    return Math.round((checkedCount / keys.length) * 100);
  },

  isPerfectDay(dayData) {
    return this.calculateDailyPercentage(dayData) === 100;
  },

  computeStreaks() {
    StorageManager.loadDatabase();
    
    const today = new Date(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth(), STATE.todayDate.getDate());
    const startCycle = getEarliestActiveDate() || today;
    
    let tempDate = new Date(startCycle);
    const dayScores = {};
    
    while (tempDate <= today) {
      const key = formatDateKey(tempDate);
      const dayData = STATE.db[key];
      dayScores[key] = dayData ? this.isPerfectDay(dayData) : false;
      tempDate.setDate(tempDate.getDate() + 1);
    }

    // 1. Calculate All-time Personal Best
    let maxStreak = 0;
    let currentRun = 0;
    
    tempDate = new Date(startCycle);
    while (tempDate <= today) {
      const key = formatDateKey(tempDate);
      if (dayScores[key] === true) {
        currentRun++;
        if (currentRun > maxStreak) {
          maxStreak = currentRun;
        }
      } else {
        currentRun = 0;
      }
      tempDate.setDate(tempDate.getDate() + 1);
    }
    
    const savedBest = StorageManager.getPersonalBest();
    if (maxStreak > savedBest) {
      StorageManager.savePersonalBest(maxStreak);
    } else {
      maxStreak = savedBest;
    }

    // 2. Calculate Current Streak
    let currentStreak = 0;
    let checkDate = new Date(today);
    const todayKey = formatDateKey(today);
    
    if (dayScores[todayKey] === true) {
      currentStreak = 0;
      while (checkDate >= startCycle) {
        const key = formatDateKey(checkDate);
        if (dayScores[key] === true) {
          currentStreak++;
        } else {
          break;
        }
        checkDate.setDate(checkDate.getDate() - 1);
      }
    } else {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayKey = formatDateKey(yesterday);
      
      if (dayScores[yesterdayKey] === true) {
        currentStreak = 0;
        checkDate = yesterday;
        while (checkDate >= startCycle) {
          const key = formatDateKey(checkDate);
          if (dayScores[key] === true) {
            currentStreak++;
          } else {
            break;
          }
          checkDate.setDate(checkDate.getDate() - 1);
        }
      } else {
        currentStreak = 0;
      }
    }

    return {
      current: currentStreak,
      best: maxStreak
    };
  }
};

// The streak made visible: a flame that fills with today's routines, the next milestone, and the single
// routines that are on a run of their own. The rule stays: only a 100% day keeps the streak.
const Flame = {
  MILESTONES: [3, 7, 14, 21, 30, 40, 60, 90, 120, 180, 270, 365],

  next(n) { return this.MILESTONES.find(m => m > n) || (Math.floor(n / 365) + 1) * 365; },

  // Days in a row a set of routines was all done. Today never breaks a run: it is still in progress.
  run(keys) {
    const done = date => { const day = STATE.db[formatDateKey(date)]; return !!day && keys.every(k => day[k] === true); };
    const d = new Date(STATE.todayDate);
    const today = done(d);
    let n = today ? 1 : 0;
    for (d.setDate(d.getDate() - 1); done(d); d.setDate(d.getDate() - 1)) n++;
    return { n, today };
  },

  // The longest runs right now; the five fard prayers count as one, their sunnahs and tasbihs stay out
  runs() {
    const single = ROUTINE_KEYS.filter(k => !RETIRED_KEYS[k] && !/_(fard|sunnah\d?|tasbih)$/.test(k)).map(k => ({ id: k, keys: [k] }));
    return [{ id: 'fard', keys: PRAYER_SLOTS.map(p => p.key) }, ...single]
      .map(r => ({ ...r, ...this.run(r.keys) })).filter(r => r.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3);
  },

  render(streaks) {
    const box = document.getElementById('flame-card');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const day = StorageManager.getDayState(formatDateKey(STATE.todayDate));
    const keys = trackedKeys(day);
    const left = keys.filter(k => day[k] !== true).length;
    const n = streaks.current;
    const state = !left ? 'lit' : n ? 'risk' : 'out';
    box.dataset.state = state;
    document.querySelectorAll('[data-flame]').forEach(el => { el.dataset.flame = state; });
    const h = 21 * (keys.length - left) / keys.length;
    const level = document.getElementById('flame-level');
    level.setAttribute('y', 22.5 - h);
    level.setAttribute('height', h);
    const goal = this.next(n);
    const from = this.MILESTONES.filter(m => m <= n).pop() || 0;
    document.getElementById('flame-note').textContent = dict[`flame_${state}`].replace('{left}', left);
    document.getElementById('flame-fill').style.width = `${((n - from) / (goal - from)) * 100}%`;
    document.getElementById('flame-next').textContent = dict.flame_next.replace('{t}', goal).replace('{n}', goal - n);
    const runs = this.runs();
    document.getElementById('flame-runs-box').hidden = !runs.length;
    document.getElementById('flame-runs').innerHTML = runs.map(r => `<li class="${r.today ? 'is-done' : ''}">
      <svg class="icon" aria-hidden="true"><use href="#${r.id === 'fard' ? 'i-h-mosque' : HABIT_ICONS[r.id]}"/></svg>
      <span>${escapeHTML(r.id === 'fard' ? dict.sum_group_fard : dict[`habit_${r.id}_title`])}</span>
      <b><svg class="icon" aria-hidden="true"><use href="#i-flame"/></svg>${r.n}</b></li>`).join('');
  },

  // Today just reached 100%: the flame over the screen for a moment
  celebrate() {
    const box = document.getElementById('flame-party');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const n = StreakEngine.computeStreaks().current;
    document.getElementById('flame-party-title').textContent = (n === 1 ? dict.flame_party_first
      : this.MILESTONES.includes(n) ? dict.flame_party_mile : dict.flame_party).replace('{n}', n);
    box.hidden = false;
    clearTimeout(this._party);
    this._party = setTimeout(() => { box.hidden = true; }, 3500);
    box.onclick = () => { box.hidden = true; };
    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
  }
};

// Friday review of the 7 days that end on Thursday, against the 7 days before them
const WeeklyReview = {
  isDue(date) { return date.getDay() === 5; },
  // The 7 day keys that end `offset` days before todayKey
  range(todayKey, offset) {
    const d = parseDateKey(todayKey);
    d.setDate(d.getDate() - offset - 6);
    return Array.from({ length: 7 }, () => { const k = formatDateKey(d); d.setDate(d.getDate() + 1); return k; });
  },
  stats(keys) {
    const done = {};
    const seen = {};
    const s = { avg: 0, tekbir: 0, quran: 0, book: 0, pct: {} };
    keys.forEach(k => {
      const day = STATE.db[k] || {};
      s.avg += StreakEngine.calculateDailyPercentage(day) / keys.length;
      s.tekbir += PRAYER_SLOTS.filter(p => jamaatLevel(day, p.key) === 2).length;
      s.quran += Number(day.quran_pages) || 0;
      s.book += Number(day.book_pages) || 0;
      trackedKeys(day).filter(r => !RETIRED_KEYS[r]).forEach(r => {
        seen[r] = (seen[r] || 0) + 1;
        if (day[r] === true) done[r] = (done[r] || 0) + 1;
      });
    });
    s.avg = Math.round(s.avg);
    Object.keys(seen).forEach(r => { s.pct[r] = Math.round(((done[r] || 0) / seen[r]) * 100); });
    return s;
  },
  summary(todayKey) {
    const keys = this.range(todayKey, 1);
    const week = this.stats(keys);
    const prev = this.stats(this.range(todayKey, 8));
    const order = Object.keys(week.pct);
    const pick = better => order.reduce((a, r) => (better(week.pct[r], week.pct[a]) ? r : a), order[0]);
    const drops = order.filter(r => r in prev.pct).map(r => ({ r, d: prev.pct[r] - week.pct[r] })).sort((a, b) => b.d - a.d);
    return {
      from: keys[0], to: keys[6], week, prev,
      best: pick((x, y) => x > y),
      focus: pick((x, y) => x < y),
      drop: drops[0] && drops[0].d > 0 ? drops[0].r : null
    };
  }
};
