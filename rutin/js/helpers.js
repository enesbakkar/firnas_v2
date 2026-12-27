const APP_LOCALES = { en: 'en-US', tr: 'tr-TR', ar: 'ar-u-nu-latn' };
function appLocale() {
  return APP_LOCALES[STATE.language] || 'en-US';
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function formatMoney(amount, fractionDigits = 2, currency = 'TRY') {
  const c = CURRENCIES[currency] || CURRENCIES.TRY;
  const n = Math.abs(amount).toLocaleString(appLocale(), { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
  return `${amount < 0 ? '-' : ''}${c.prefix}${n}${c.suffix}`;
}

function scoreClass(pct) {
  if (pct === 100) return 'score-100';
  if (pct >= 50) return 'score-med';
  return pct > 0 ? 'score-low' : 'score-0';
}

// Earliest day that has at least one completed routine, or null.
function getEarliestActiveDate() {
  let earliest = null;
  Object.keys(STATE.db).forEach(key => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    const day = STATE.db[key];
    if (!day || !Object.values(day).some(v => v === true)) return;
    if (earliest === null || key < earliest) earliest = key;
  });
  return earliest ? parseDateKey(earliest) : null;
}

// Setup virtual keypad handler with desktop physical keyboard filtering
function setupKeypad(inputEl, keypadEl, onOkCallback) {
  if (!inputEl || !keypadEl) return;

  const buttons = keypadEl.querySelectorAll('.key-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const val = btn.getAttribute('data-val');
      let currentVal = inputEl.value;

      if (val === 'clear') {
        inputEl.value = '';
      } else if (val === 'backspace') {
        inputEl.value = currentVal.slice(0, -1);
      } else if (val === '00') {
        if (currentVal !== '' && currentVal !== '-') {
          inputEl.value = currentVal + '00';
        }
      } else if (val === '.') {
        if (currentVal === '' || currentVal === '-') {
          inputEl.value = currentVal + '0.';
        } else if (!currentVal.includes('.')) {
          inputEl.value = currentVal + '.';
        }
      } else if (val === '-') {
        if (currentVal.startsWith('-')) {
          inputEl.value = currentVal.slice(1);
        } else {
          inputEl.value = '-' + currentVal;
        }
      } else if (val === 'ok') {
        if (onOkCallback) onOkCallback();
      } else {
        if (currentVal === '0') {
          inputEl.value = val;
        } else if (currentVal === '-0') {
          inputEl.value = '-' + val;
        } else {
          inputEl.value = currentVal + val;
        }
      }
      
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.focus();
    });
  });

  inputEl.addEventListener('keydown', (e) => {
    const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Escape', 'Enter'];
    if (allowedKeys.includes(e.key) || e.ctrlKey || e.metaKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (onOkCallback) onOkCallback();
      }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      return;
    }

    if (e.key === '-') {
      e.preventDefault();
      let currentVal = inputEl.value;
      if (currentVal.startsWith('-')) {
        inputEl.value = currentVal.slice(1);
      } else {
        inputEl.value = '-' + currentVal;
      }
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (e.key === '.') {
      if (inputEl.value.includes('.')) {
        e.preventDefault();
      }
      return;
    }

    e.preventDefault();
  });
}

// Categories follow how the money is actually spent (student life: dorm, university, meals out vs.
// groceries). `val` is what a transaction stores, so it never changes; labels come from `id`.
const FINANCE_CATEGORIES = {
  expense: [
    { id: "cat_meal", val: "Yemek", icon: "food", color: "#f59e0b" },
    { id: "cat_grocery", val: "Market", icon: "grocery", color: "#16a34a" },
    { id: "cat_cafe", val: "Kafe", icon: "cafe", color: "#b45309" },
    { id: "cat_dorm", val: "Yurt", icon: "housing", color: "#0d9488" },
    { id: "cat_school", val: "Okul", icon: "school", color: "#2563eb" },
    { id: "cat_care", val: "Kişisel bakım", icon: "care", color: "#db2777" },
    { id: "cat_sport", val: "Spor", icon: "sport", color: "#ea580c" },
    { id: "cat_books", val: "Kitap & kurs", icon: "edu", color: "#7c3aed" },
    { id: "cat_clothes", val: "Giyim", icon: "clothes", color: "#9333ea" },
    { id: "cat_transport", val: "Ulaşım", icon: "transport", color: "#3b82f6" },
    { id: "cat_business", val: "İş", icon: "salary", color: "#475569" },
    { id: "cat_trust", val: "Emanet", icon: "trust", color: "#0f766e" },
    { id: "cat_debt", val: "Borç", icon: "transfer", color: "#a16207" },
    { id: "cat_family", val: "Aile", icon: "family", color: "#be185d" },
    { id: "cat_travel", val: "Seyahat", icon: "travel", color: "#0284c7" },
    { id: "cat_fees", val: "Banka ücreti", icon: "bank", color: "#64748b" },
    { id: "cat_health", val: "Sağlık", icon: "health", color: "#06b6d4" },
    { id: "cat_tech", val: "Teknoloji", icon: "tech", color: "#0891b2" },
    { id: "cat_gift_out", val: "Hediye & davet", icon: "gift", color: "#e11d48" },
    { id: "cat_charity", val: "Sadaka & bağış", icon: "charity", color: "#15803d" },
    { id: "cat_other", val: "Diğer", icon: "other", color: "#6b7280" }
  ],
  income: [
    { id: "cat_allowance", val: "Harçlık", icon: "income", color: "#10b981" },
    { id: "cat_scholarship", val: "Burs", icon: "school", color: "#2563eb" },
    { id: "cat_salary", val: "Maaş", icon: "salary", color: "#059669" },
    { id: "cat_exchange", val: "Döviz bozdurma", icon: "transfer", color: "#0e7490" },
    { id: "cat_gift", val: "Hediye", icon: "gift", color: "#ec4899" },
    { id: "cat_trust", val: "Emanet", icon: "trust", color: "#0f766e" },
    { id: "cat_debt", val: "Borç", icon: "transfer", color: "#a16207" },
    { id: "cat_other", val: "Diğer", icon: "income", color: "#6b7280" }
  ]
};

// One-time move of transactions from the old categories, by what their notes say.
const CATEGORY_RULES = [
  ['Sadaka & bağış', /sadaka|zekat|zekât|bağış|infak|fitre/],
  ['Hediye & davet', /takı|nikah|nikâh|düğün|hediye|doğum günü/],
  ['Okul', /fotokopi|çıktı|harç|iaü|aydın|okul|kırtasiye|ders kitabı/],
  ['Yurt', /çamaşır|kirli sepet|galoş|yurt|kira/],
  ['Spor', /spor|gym|fitness|salon üyelik/],
  ['Kişisel bakım', /şampuan|diş macun|diş fırç|tıraş|sabun|deodorant|berber|kuaför|krem|parfüm/],
  ['Yemek', /tost|pide|yemek|döner|kebap|lokanta|restoran|burger|pizza|çorba|lahmacun|dürüm/],
  ['Market', /(^|[\s,+])su($|[\s,+])|mandalina|şok|bim|a101|migros|market|groceries|çikolata|kuruyemiş|yoğurt|ekmek|meyve|beypazarı|içecek|süt|peynir/]
];
const LEGACY_CATEGORY = { 'Gıda': 'Market', 'Konut': 'Yurt', 'Eğitim': 'Kitap & kurs', 'Alışveriş': 'Diğer', 'Gelir': 'Diğer' };

function recategorize(tx) {
  if (tx.type === 'transfer') return tx.category;
  const text = `${tx.description || ''} ${(tx.items || []).map(i => i.name).join(' ')}`.toLocaleLowerCase('tr');
  if (tx.type === 'income') {
    if (/usd|dolar|döviz|euro|bozdur/.test(text)) return 'Döviz bozdurma';
    if (/burs/.test(text)) return 'Burs';
    if (/harçlık|babam|annem|aile/.test(text)) return 'Harçlık';
    return LEGACY_CATEGORY[tx.category] || tx.category;
  }
  const rule = CATEGORY_RULES.find(([, re]) => re.test(text));
  if (rule) return rule[0];
  return LEGACY_CATEGORY[tx.category] || tx.category;
}

// Other people's money kept here (Emanet) and loans are neither earned nor spent: totals leave them out.
const isOwnMoney = tx => tx.category !== 'Emanet' && tx.category !== 'Borç';

// What is still held for others, per currency (negative: paid from own pocket for them).
function trustBalance(transactions) {
  const held = {};
  transactions.filter(t => t.category === 'Emanet').forEach(t => {
    const c = txCurrency(t);
    held[c] = Math.round(((held[c] || 0) + (t.type === 'income' ? t.amount : -t.amount)) * 100) / 100;
  });
  return held;
}

// A transaction saved without a note got its category's name, in the language of that day: show today's.
function txTitle(tx) {
  const { id } = catInfo(tx.category, tx.type);
  const d = tx.description || '';
  const auto = !d || d === tx.category || (id && Object.values(TRANSLATIONS).some(t => t[id] === d));
  return auto ? (TRANSLATIONS[STATE.language] || TRANSLATIONS.en)[id] || tx.category : d;
}

// Most used first, so the usual ones are at the top of the picker; unused ones keep the list's order, "other" stays last.
function categoriesByUse(type, transactions) {
  const uses = {};
  transactions.forEach(t => { if (t.type === type) uses[t.category] = (uses[t.category] || 0) + 1; });
  const rank = c => (c.id === 'cat_other' ? -1 : uses[c.val] || 0);
  return [...(FINANCE_CATEGORIES[type] || [])].sort((a, b) => rank(b) - rank(a));
}

const catInfo = (category, type) => {
  const list = FINANCE_CATEGORIES[type === 'income' ? 'income' : 'expense'] || [];
  const found = list.find(c => c.val === category);
  if (found) return found;
  const fallback = [...FINANCE_CATEGORIES.expense, ...FINANCE_CATEGORIES.income].find(c => c.val === category);
  return fallback || { val: category, icon: category === 'Transfer' ? 'transfer' : 'other', color: category === 'Transfer' ? '#0e7490' : '#6b7280' };
};

// Currencies an account can hold. Amounts are never converted: totals are kept per currency.
const CURRENCIES = {
  TRY: { label: 'TL', prefix: '', suffix: ' TL', short: '₺' },
  USD: { label: 'USD', prefix: '$', suffix: '', short: '$' },
  SAR: { label: 'SAR', prefix: '', suffix: ' SAR', short: 'SR' },
  SYP: { label: 'SYP', prefix: '', suffix: ' SYP', short: 'LS' }
};
const CURRENCY_ORDER = ['TRY', 'USD', 'SAR', 'SYP'];

// Banks show their own logo (rutin/banks, taken from each bank's website; `zoom` trims the
// logo's built-in margin); cash and other banks use a line icon.
const BANKS = {
  ziraat:   { name: 'Ziraat Bankası', mark: 'Z', color: '#e30613', logo: 'banks/ziraat.jpg', zoom: 1.45 },
  albaraka: { name: 'Albaraka Türk', mark: 'AT', color: '#008d5b', logo: 'banks/albaraka.svg', zoom: 1.05 },
  kuveyt:   { name: 'Kuveyt Türk', mark: 'KT', color: '#0b4d3a', ink: '#f2c94c', logo: 'banks/kuveyt.png', zoom: 1.28 },
  papara:   { name: 'Papara', mark: 'P', color: '#16161d', logo: 'banks/papara.png', zoom: 1.35 },
  cash:     { icon: 'wallet', color: '#0b2236' },
  other:    { icon: 'bank', color: '#5b7489' }
};
const BANK_ORDER = ['ziraat', 'albaraka', 'kuveyt', 'papara', 'cash', 'other'];

// The user's accounts, added once by StorageManager.migrateAccounts (balance 0 until edited).
const ACCOUNT_SEED = {
  ziraat_fatih: ['ziraat', 'Fatih', 'TRY'],
  ziraat_mine: ['ziraat', 'Mine', 'TRY'],
  ziraat_cumhuriyet: ['ziraat', 'Cumhuriyet', 'TRY'],
  ziraat_other: ['ziraat', 'Diğer', 'TRY'],
  albaraka_try: ['albaraka', 'TL hesabı', 'TRY'],
  albaraka_usd: ['albaraka', 'Dolar hesabı', 'USD'],
  kuveyt_main: ['kuveyt', 'Ana hesap', 'TRY'],
  papara_main: ['papara', 'Ana hesap', 'TRY'],
  cash: ['cash', 'Nakit', 'TRY']
};

function bankName(id) {
  if (BANKS[id] && BANKS[id].name) return BANKS[id].name;
  const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
  return id === 'cash' ? dict.bank_cash : dict.bank_other;
}

function bankMark(id, extraClass = '') {
  const b = BANKS[id] || BANKS.other;
  if (b.logo) {
    return `<span class="bank-mark bank-mark--logo ${extraClass}" aria-hidden="true"><img src="${b.logo}?v=3" alt="" decoding="async" style="--zoom:${b.zoom || 1}"></span>`;
  }
  const inner = b.icon ? `<svg class="icon"><use href="#i-${b.icon}"/></svg>` : escapeHTML(b.mark);
  return `<span class="bank-mark ${extraClass}" style="--bank:${b.color};--bank-ink:${b.ink || '#fff'}" aria-hidden="true">${inner}</span>`;
}

function accountBank(key) {
  const acc = STATE.finance.accounts[key];
  return acc && BANKS[acc.bank] ? acc.bank : 'other';
}

function accCurrency(key) {
  const acc = STATE.finance.accounts[key];
  return acc && CURRENCIES[acc.currency] ? acc.currency : 'TRY';
}

function txCurrency(tx) {
  return CURRENCIES[tx.currency] ? tx.currency : accCurrency(tx.account);
}

// "Ziraat Bankası · Fatih"; a bank with a single account is shown by its name alone.
function accountLabel(key) {
  const acc = STATE.finance.accounts[key];
  if (!acc) return key;
  const bank = accountBank(key);
  if (bank === 'cash' || bank === 'other') return acc.name;
  const siblings = Object.keys(STATE.finance.accounts).filter(k => accountBank(k) === bank).length;
  return siblings > 1 ? `${bankName(bank)} · ${acc.name}` : bankName(bank);
}

function sumByCurrency(txs) {
  const totals = {};
  txs.forEach(tx => {
    const c = txCurrency(tx);
    totals[c] = (totals[c] || 0) + tx.amount;
  });
  return totals;
}

function formatTotals(totals, fractionDigits = 2) {
  const keys = CURRENCY_ORDER.filter(c => totals[c]);
  return keys.length ? keys.map(c => formatMoney(totals[c], fractionDigits, c)).join(' · ') : formatMoney(0, fractionDigits);
}

// One line per currency, for the totals boxes.
function moneyLinesHTML(totals, fractionDigits = 2) {
  const keys = CURRENCY_ORDER.filter(c => totals[c]);
  if (!keys.length) return `<span class="money-line" dir="ltr">${formatMoney(0, fractionDigits)}</span>`;
  return keys.map(c => `<span class="money-line${totals[c] < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(totals[c], fractionDigits, c)}</span>`).join('');
}

// Account dropdown for the transaction form: bank marks, balances and keyboard support. The native
// <select> stays in the form as the value, so the rest of the form logic is unchanged.
const AccountPicker = {
  pickers: [],

  enhance(select) {
    if (!select || select.dataset.enhanced) return;
    select.dataset.enhanced = '1';
    select.classList.add('sr-only');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `${select.id}-btn`;
    btn.className = 'acc-picker-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    const label = document.querySelector(`label[for="${select.id}"]`);
    if (label) label.setAttribute('for', btn.id);
    select.insertAdjacentElement('afterend', btn);
    const picker = { select, btn, panel: null };
    btn.addEventListener('click', () => (picker.panel ? this.close(picker) : this.open(picker)));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.open(picker);
      }
    });
    select.addEventListener('change', () => this.render(picker));
    this.pickers.push(picker);
    this.render(picker);
  },

  refresh() {
    this.pickers.forEach(p => this.render(p));
  },

  closeAll() {
    this.pickers.forEach(p => this.close(p));
  },

  balanceHTML(key) {
    const acc = STATE.finance.accounts[key];
    const balance = Number(acc.balance) || 0;
    return `<span class="acc-picker-bal${balance < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(balance, 2, accCurrency(key))}</span>`;
  },

  render(p) {
    const key = p.select.value;
    const acc = STATE.finance.accounts[key];
    if (!acc) {
      p.btn.innerHTML = '<span class="acc-picker-text"><b>–</b></span>';
      return;
    }
    const bank = accountBank(key);
    p.btn.innerHTML = `${bankMark(bank, 'bank-mark--sm')}
      <span class="acc-picker-text"><b>${escapeHTML(acc.name)}</b><small>${escapeHTML(bankName(bank))}</small></span>
      ${this.balanceHTML(key)}
      <svg class="icon acc-picker-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>`;
  },

  open(p) {
    this.pickers.forEach(o => { if (o !== p) this.close(o); });
    const keys = [...p.select.options].map(o => o.value).filter(k => STATE.finance.accounts[k]);
    const panel = document.createElement('div');
    panel.className = 'acc-picker-panel';
    panel.setAttribute('role', 'listbox');
    const label = document.querySelector(`label[for="${p.btn.id}"]`);
    if (label) panel.setAttribute('aria-label', label.textContent);
    panel.innerHTML = BANK_ORDER.map(b => {
      const inBank = keys.filter(k => accountBank(k) === b);
      if (!inBank.length) return '';
      const options = inBank.map(k => {
        const selected = k === p.select.value;
        return `<button type="button" class="acc-picker-opt${selected ? ' is-selected' : ''}" role="option" aria-selected="${selected}" data-value="${escapeHTML(k)}">
          <span class="acc-picker-opt-name">${escapeHTML(STATE.finance.accounts[k].name)}</span>
          ${this.balanceHTML(k)}
          <svg class="icon acc-picker-check" aria-hidden="true"><use href="#i-check-mark"/></svg>
        </button>`;
      }).join('');
      return `<div class="acc-picker-group" role="group" aria-label="${escapeHTML(bankName(b))}">
        <div class="acc-picker-group-head">${bankMark(b, 'bank-mark--xs')}<span>${escapeHTML(bankName(b))}</span></div>
        ${options}
      </div>`;
    }).join('');
    document.body.appendChild(panel);
    p.panel = panel;
    p.btn.setAttribute('aria-expanded', 'true');
    this.position(p);
    panel.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-value]');
      if (opt) this.choose(p, opt.dataset.value);
    });
    panel.addEventListener('keydown', (e) => this.onKey(p, e));
    const current = panel.querySelector('.is-selected') || panel.querySelector('[data-value]');
    if (current) {
      current.focus({ preventScroll: true });
      current.scrollIntoView({ block: 'nearest' });
    }
    p.onOutside = (e) => {
      if (!panel.contains(e.target) && !p.btn.contains(e.target)) this.close(p);
    };
    p.onMove = (e) => {
      if (e && e.target && panel.contains(e.target)) return;
      this.position(p);
    };
    document.addEventListener('pointerdown', p.onOutside, true);
    window.addEventListener('resize', p.onMove);
    document.addEventListener('scroll', p.onMove, true);
  },

  // Fixed to the viewport so the modal never clips it; opens upwards when there is more room above.
  position(p) {
    const panel = p.panel;
    if (!panel) return;
    const r = p.btn.getBoundingClientRect();
    const gap = 6;
    const edge = 8;
    const width = Math.min(Math.max(r.width, 280), innerWidth - edge * 2);
    const below = innerHeight - r.bottom - edge - gap;
    const above = r.top - edge - gap;
    const natural = Math.min(panel.scrollHeight, 380);
    const up = below < natural && above > below;
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${Math.max(160, Math.min(380, up ? above : below))}px`;
    const start = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
    panel.style.left = `${Math.max(edge, Math.min(start, innerWidth - width - edge))}px`;
    panel.style.top = up ? '' : `${r.bottom + gap}px`;
    panel.style.bottom = up ? `${innerHeight - r.top + gap}px` : '';
    panel.classList.toggle('is-up', up);
  },

  close(p) {
    if (!p.panel) return;
    p.panel.remove();
    p.panel = null;
    p.btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', p.onOutside, true);
    window.removeEventListener('resize', p.onMove);
    document.removeEventListener('scroll', p.onMove, true);
  },

  choose(p, value) {
    p.select.value = value;
    p.select.dispatchEvent(new Event('change'));
    this.close(p);
    p.btn.focus();
  },

  onKey(p, e) {
    const opts = [...p.panel.querySelectorAll('[data-value]')];
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      (opts[i + 1] || opts[0]).focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      (opts[i - 1] || opts[opts.length - 1]).focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      opts[e.key === 'Home' ? 0 : opts.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.close(p);
      p.btn.focus();
    } else if (e.key === 'Tab') {
      this.close(p);
    }
  }
};

// Live market rates on the overview. Dollar/TL and gold come from Binance (USDT/TRY and PAXG, one
// troy ounce of gold each) every 30 seconds while the overview is on screen; the daily open rates
// give the 24-hour change. The Syrian pound has no live market feed: the official rate is read from
// ExchangeRate-API a few times a day. The last values are kept on this device for offline use.
const MarketRates = {
  CACHE_KEY: 'hrt_market_cache',
  LIVE_MS: 30000,
  STALE_MS: 5 * 60 * 1000,
  SYP_MS: 6 * 60 * 60 * 1000,
  OUNCE_G: 31.1034768,
  data: null,
  _timer: null,
  _busy: false,

  start() {
    if (!this.data) {
      try { this.data = JSON.parse(localStorage.getItem(this.CACHE_KEY)) || null; } catch (e) { this.data = null; }
    }
    this.render();
    if (!this.data || !this.data.at || Date.now() - this.data.at > this.LIVE_MS) this.refresh();
    if (!this._timer) {
      this._timer = setInterval(() => this.refreshIfDue(), this.LIVE_MS);
      document.addEventListener('visibilitychange', () => this.refreshIfDue());
    }
  },

  isVisible() {
    const pane = document.getElementById('overview-tab');
    return document.visibilityState === 'visible' && !!pane && pane.classList.contains('active-pane');
  },

  refreshIfDue() {
    if (!this.isVisible()) return;
    if (this.data && this.data.at && Date.now() - this.data.at < this.LIVE_MS - 2000) return;
    this.refresh();
  },

  async fetchJSON(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  },

  async refresh() {
    if (this._busy) return;
    this._busy = true;
    const d = Object.assign({}, this.data);
    let got = false;
    try {
      const list = await this.fetchJSON('https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22USDTTRY%22,%22PAXGUSDT%22%5D');
      const by = Object.fromEntries(list.map(x => [x.symbol, x]));
      const usd = Number(by.USDTTRY.lastPrice);
      const oz = Number(by.PAXGUSDT.lastPrice);
      if (!(usd > 0 && oz > 0)) throw new Error('bad price');
      Object.assign(d, {
        usdTry: usd, usdTry0: Number(by.USDTTRY.openPrice) || null,
        goldUsd: oz / this.OUNCE_G, goldUsd0: (Number(by.PAXGUSDT.openPrice) || 0) / this.OUNCE_G || null,
        live: true
      });
      got = true;
    } catch (e) {
      // Fallback: daily reference rates, without a change figure
      try {
        const j = await this.fetchJSON('https://latest.currency-api.pages.dev/v1/currencies/usd.min.json');
        if (j.usd && j.usd.try > 0 && j.usd.xau > 0) {
          Object.assign(d, { usdTry: j.usd.try, usdTry0: null, goldUsd: 1 / j.usd.xau / this.OUNCE_G, goldUsd0: null, live: false });
          got = true;
        }
      } catch (e2) { /* keep the cached values */ }
    }
    if (!d.sypAt || Date.now() - d.sypAt > this.SYP_MS) {
      try {
        const j = await this.fetchJSON('https://open.er-api.com/v6/latest/USD');
        if (j.rates && j.rates.SYP > 0) Object.assign(d, { usdSyp: j.rates.SYP, sypAt: Date.now() });
      } catch (e) { /* keep the cached value */ }
    }
    if (got) d.at = Date.now();
    this._busy = false;
    if (got || d.sypAt) {
      this.data = d;
      try { localStorage.setItem(this.CACHE_KEY, JSON.stringify(d)); } catch (e) {}
    }
    this.render();
  },

  render() {
    const status = document.getElementById('market-status');
    if (!status) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const d = this.data || {};
    const tile = (id, value, now, open, sub) => {
      const el = document.getElementById(id);
      el.querySelector('.market-value').textContent = value;
      const change = el.querySelector('.market-change');
      change.className = 'market-change';
      if (sub) {
        change.textContent = sub;
      } else if (now && open) {
        const pct = ((now - open) / open) * 100;
        const flat = Math.abs(pct) < 0.005;
        change.classList.add(flat ? 'is-flat' : pct > 0 ? 'is-up' : 'is-down');
        const pctText = Math.abs(pct).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        change.textContent = `${flat ? '•' : pct > 0 ? '▲' : '▼'} ${STATE.language === 'tr' ? `%${pctText}` : `${pctText}%`}`;
      } else {
        change.textContent = '';
      }
    };
    const money = (n, cur, digits = 2) => (n > 0 ? formatMoney(n, digits, cur) : '–');
    const goldTry = d.goldUsd && d.usdTry ? d.goldUsd * d.usdTry : 0;
    const goldTry0 = d.goldUsd0 && d.usdTry0 ? d.goldUsd0 * d.usdTry0 : 0;
    tile('market-usd-try', money(d.usdTry, 'TRY', 4), d.usdTry, d.usdTry0);
    tile('market-usd-syp', money(d.usdSyp, 'SYP'), 0, 0, d.usdSyp ? dict.market_official : '');
    tile('market-gold-try', money(goldTry, 'TRY'), goldTry, goldTry0);
    tile('market-gold-usd', money(d.goldUsd, 'USD'), d.goldUsd, d.goldUsd0);

    const fresh = d.at && d.live && Date.now() - d.at < this.STALE_MS;
    status.classList.toggle('is-live', !!fresh);
    const time = d.at ? new Date(d.at).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' }) : '';
    document.getElementById('market-updated').textContent = !d.at ? dict.market_loading
      : fresh ? `${dict.market_live} · ${time}` : dict.market_last.replace('{time}', time);
  }
};
