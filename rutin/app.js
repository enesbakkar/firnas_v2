// Entry point: UI and start-up. Loaded last; the other parts live in js/ and load before it in
// index.html order (core, i18n, helpers, reminders, modules, data, sync), sharing one global scope.

// ================= WEB AUDIO API SYNTHESIS =================
const AudioFeedback = {
  ctx: null,
  
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(e => console.warn("Failed to resume AudioContext:", e));
    }
  },

  playClick(isCheck = true) {
    try {
      this.init();
      if (!this.ctx) return;

      const play = () => {
        const now = this.ctx.currentTime;
        const baseFreq = isCheck ? 1700 : 1300; // 1700Hz for checks, 1300Hz for unchecks
        const stepFreq = isCheck ? 2100 : 1600;

        // Spark Note 1
        const osc1 = this.ctx.createOscillator();
        const gain1 = this.ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(baseFreq, now);
        gain1.gain.setValueAtTime(0.04, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        osc1.connect(gain1);
        gain1.connect(this.ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.02);

        // Spark Note 2 (spaced by 15ms for a crisp physical double-switch tick)
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(stepFreq, now + 0.015);
        gain2.gain.setValueAtTime(0.03, now + 0.015);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc2.connect(gain2);
        gain2.connect(this.ctx.destination);
        osc2.start(now + 0.015);
        osc2.stop(now + 0.035);
      };

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(play);
      } else {
        play();
      }
    } catch (e) {
      console.warn("Audio synthesis failed:", e);
    }
  },

  playSuccess() {
    try {
      this.init();
      if (!this.ctx) return;

      // Uplifting arpeggio glissando chime
      const now = this.ctx.currentTime;
      const chords = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
      
      chords.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2000, now + idx * 0.07);
        
        gain.gain.setValueAtTime(0, now + idx * 0.07);
        // Louder chords: volume increased to 0.22
        gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.07 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);
        
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.4);
      });
    } catch (e) {
      console.warn("Audio synthesis failed:", e);
    }
  }
};



// ================= UI CONTROLLER =================
const UIController = {
  dom: {
    authPortal: document.getElementById('auth-portal'),
    authForm: document.getElementById('auth-form'),
    passcode: document.getElementById('passcode'),
    togglePassword: document.getElementById('toggle-password'),
    authError: document.getElementById('auth-error'),
    appContainer: document.getElementById('app-container'),
    
    prevDayBtn: document.getElementById('prev-day-btn'),
    nextDayBtn: document.getElementById('next-day-btn'),
    todayBtn: document.getElementById('today-btn'),
    gregorianDate: document.getElementById('gregorian-date-display'),
    hijriDate: document.getElementById('hijri-date-display'),
    
    progressBar: document.getElementById('progress-bar'),
    progressPercent: document.getElementById('progress-percent-text'),
    
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabPanes: document.querySelectorAll('.tab-pane'),
    
    taskCheckboxes: document.querySelectorAll('.task-checkbox'),
    
    notionTableBody: document.getElementById('notion-table-body'),
    
    // Performance Analytics DOM nodes
    kpiAvgScore: document.getElementById('kpi-avg-score'),
    kpiPerfectDays: document.getElementById('kpi-perfect-days'),
    kpiTopHabit: document.getElementById('kpi-top-habit'),
    kpiFocusHabit: document.getElementById('kpi-focus-habit'),
    trendChartContainer: document.getElementById('trend-chart-container'),
    analyticsHabitList: document.getElementById('analytics-habit-list'),


    // Journal DOM elements
    journalForm: document.getElementById('journal-form'),
    journalDateInput: document.getElementById('journal-date-input'),
    journalContentInput: document.getElementById('journal-content-input'),
    journalHistoryList: document.getElementById('journal-history-list'),
    journalDeleteBtn: document.getElementById('journal-delete-btn'),
    journalNewBtn: document.getElementById('journal-new-btn'),
    journalStatus: document.getElementById('journal-status'),

    // Finance DOM elements
    financeForm: document.getElementById('finance-transaction-form'),
    finAmountInput: document.getElementById('fin-amount-input'),
    finCategorySelect: document.getElementById('fin-modal-category-grid'),
    finAccountSelect: document.getElementById('fin-account-select'),
    finTargetAccountSelect: document.getElementById('fin-target-account-select'),
    finTransactionsList: document.getElementById('fin-daily-grouped-list'),
    finCategoryBreakdown: document.getElementById('fin-summary-category-list'),
    finTotalBalance: document.getElementById('fin-accounts-total-balance'),
    finMonthlyIncome: document.getElementById('fin-daily-summary-income'),
    finMonthlyExpense: document.getElementById('fin-daily-summary-expense'),

    // Calendar DOM elements
    calendarEventForm: document.getElementById('calendar-event-form'),
    eventTitle: document.getElementById('event-title'),
    eventStartTime: document.getElementById('event-start-time'),
    eventEndTime: document.getElementById('event-end-time'),
    eventDesc: document.getElementById('event-desc'),
    calendarTimelineEvents: document.getElementById('calendar-timeline-events')
  },



  triggerProgressCelebration() {
    const card = document.getElementById('day-card');
    if (!card) return;
    card.classList.add('perfect-pulse');
    setTimeout(() => card.classList.remove('perfect-pulse'), 2600);
  },

  setupLanguage() {
    // First launch follows the phone's language
    const deviceLang = () => {
      const found = (navigator.languages || [navigator.language || 'en']).map(l => String(l).slice(0, 2).toLowerCase()).find(l => ['tr', 'ar', 'en'].includes(l));
      return found || 'en';
    };
    const cachedLang = localStorage.getItem('hrt_lang') || deviceLang();
    STATE.language = cachedLang;
    const langSelect = document.getElementById('language-select');
    if (langSelect) {
      langSelect.value = cachedLang;
      langSelect.addEventListener('change', () => {
        this.setLanguage(langSelect.value);
      });
    }
    this.setLanguage(cachedLang);
  },

  setLanguage(lang) {
    STATE.language = lang;
    localStorage.setItem('hrt_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = (lang === 'ar') ? 'rtl' : 'ltr';
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    document.title = dict.brand_name;

    const apply = (attr, fn) => {
      document.querySelectorAll(`[${attr}]`).forEach(el => {
        const value = dict[el.getAttribute(attr)];
        if (value) fn(el, value);
      });
    };
    apply('data-i18n', (el, v) => { el.textContent = v; });
    apply('data-i18n-placeholder', (el, v) => el.setAttribute('placeholder', v));
    apply('data-i18n-aria', (el, v) => el.setAttribute('aria-label', v));
    apply('data-i18n-title', (el, v) => el.setAttribute('title', v));
    this.refreshGoogleButton();
    Reading.render();

    if (STATE.authenticated) {
      this.setupMonthSelector();
      this.updateStreakDisplay();
      this.loadDateData();
      this.renderNotionGrid();
      this.renderAnalytics();
      this.renderHeatmap();
      this.renderJournal();
      this.renderFinance();
      if (document.getElementById('modules-tab').classList.contains('active-pane')) this.renderModule();
      this.renderCalendar();
    }
  },

  init() {
    this.setupTheme();
    this.setupLanguage();

    // Sync: baseline for change tracking, re-render when another device's changes arrive,
    // and pull again whenever the app comes back into view.
    SyncEngine.migrateLegacyKeys();
    SyncEngine.primeSnapshot();
    SyncEngine.onApplied = () => this.refreshAfterSync();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') SyncEngine.syncOnReturn();
    });
    window.addEventListener('focus', () => SyncEngine.syncOnReturn());

    this.setupAuthentication();
    this.setupNavigation();
    this.setupDateNavigator();
    this.setupChecklist();
    Reading.setup();
    Tesbit.setup();
    Mosques.setup();
    Edu.setup();
    Azkar.setup();
    this.setupMonthSelector();
    this.setupPasscodeSettings();
    this.setupBackupSettings();
    this.setupGoogleSettings();
    this.setupSyncSettings();
    this.setupJournalTab();
    this.setupFinanceTab();
    this.setupCalendarTab();
    this.setupProgressTabs();
    this.setupModules();
    Reminders.start();

    // Unlock Web Audio API on first user gesture (required on iOS / WebKit)
    const unlockAudio = () => {
      AudioFeedback.init();
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);

    setInterval(() => {
      const now = new Date();
      if (formatDateKey(now) !== formatDateKey(STATE.todayDate)) {
        const wasViewingToday = formatDateKey(STATE.activeDate) === formatDateKey(STATE.todayDate);
        const wasViewingThisMonth = STATE.selectedMonth === formatDateKey(STATE.todayDate).slice(0, 7);
        STATE.todayDate = now;
        if (wasViewingToday) STATE.activeDate = new Date(now);
        if (wasViewingThisMonth) STATE.selectedMonth = formatDateKey(now).slice(0, 7);
        this.setupMonthSelector();
        this.loadDateData();
        this.updateStreakDisplay();
        this.renderNotionGrid();
        this.renderAnalytics();
        this.renderHeatmap();
      }
    }, 60000);
  },

  setupTheme() {
    const select = document.getElementById('theme-select');
    const apply = (theme) => {
      document.documentElement.dataset.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = theme === 'night' ? '#071015' : '#0d2830';
    };
    const saved = localStorage.getItem('hrt_theme') === 'night' ? 'night' : 'light';
    apply(saved);
    if (!select) return;
    select.value = saved;
    select.addEventListener('change', () => {
      localStorage.setItem('hrt_theme', select.value);
      apply(select.value);
      SyncEngine.markChanged();
    });
  },

  async setupAuthentication() {
    sessionStorage.removeItem('hrt_session_hash'); // legacy session marker
    const confirmField = document.getElementById('passcode-setup-field');
    const confirmInput = document.getElementById('passcode-setup-confirm');
    const label = document.querySelector('label[for="passcode"]');
    const submit = this.dom.authForm.querySelector('button[type="submit"]');
    const hint = document.getElementById('auth-setup-hint');
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    // No stored passcode on this device: the lock screen becomes "create a passcode".
    const renderMode = () => {
      const setup = !PasscodeManager.hasPasscode();
      confirmField.hidden = !setup;
      confirmInput.required = setup;
      hint.hidden = !setup;
      label.setAttribute('data-i18n', setup ? 'auth_setup_label' : 'auth_label');
      submit.setAttribute('data-i18n', setup ? 'auth_setup_btn' : 'auth_unlock');
      label.textContent = dict()[label.getAttribute('data-i18n')];
      submit.textContent = dict()[submit.getAttribute('data-i18n')];
      this.dom.passcode.setAttribute('autocomplete', setup ? 'new-password' : 'current-password');
    };

    const unlock = () => {
      STATE.authenticated = true;
      this.dom.authError.textContent = "";
      this.dom.authPortal.classList.add('hidden');
      this.dom.appContainer.classList.remove('hidden');
      this.loadDashboard();
      Mosques.takeShared();
    };

    // The passcode is optional. Without one the app opens directly; on a device's very first launch
    // it greets with "Sign in with Google" so the data comes down at once.
    const welcome = document.getElementById('auth-welcome');
    const firstLaunch = !PasscodeManager.hasPasscode() && !localStorage.getItem('hrt_welcomed') && !SyncEngine.isEnabled();
    const enter = () => {
      localStorage.setItem('hrt_welcomed', '1');
      sessionStorage.setItem('hrt_session', 'unlocked');
      welcome.hidden = true;
      this.dom.authForm.hidden = false;
      unlock();
      this.refreshLockUI();
    };
    document.getElementById('welcome-google').addEventListener('click', async () => {
      enter();
      try {
        await this.connectGoogleCalendar();
      } catch (err) {
        SyncEngine.setState('error', err.message);
        this.showTab('settings-tab');
      }
    });
    document.getElementById('welcome-skip').addEventListener('click', enter);

    renderMode();
    this.refreshLockUI();
    if (sessionStorage.getItem('hrt_session') === 'unlocked' || (!PasscodeManager.hasPasscode() && !firstLaunch)) {
      unlock();
    } else {
      this.dom.authPortal.classList.remove('hidden');
      this.dom.appContainer.classList.add('hidden');
      welcome.hidden = !firstLaunch;
      this.dom.authForm.hidden = firstLaunch;
    }

    this.dom.togglePassword.addEventListener('click', () => {
      const show = this.dom.passcode.getAttribute('type') === 'password';
      this.dom.passcode.setAttribute('type', show ? 'text' : 'password');
      this.dom.togglePassword.setAttribute('aria-pressed', String(show));
    });

    this.dom.authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entered = this.dom.passcode.value;
      let ok = false;
      if (!PasscodeManager.hasPasscode()) {
        if (entered.length < 4) {
          this.dom.authError.textContent = dict().passcode_too_short;
          return;
        }
        if (entered !== confirmInput.value) {
          this.dom.authError.textContent = dict().passcode_mismatch;
          return;
        }
        await PasscodeManager.set(entered);
        ok = true;
      } else {
        ok = await PasscodeManager.verify(entered);
      }
      this.dom.passcode.value = "";
      confirmInput.value = "";
      if (ok) {
        sessionStorage.setItem('hrt_session', 'unlocked');
        renderMode();
        unlock();
      } else {
        this.dom.authError.textContent = dict().auth_error;
        this.dom.passcode.focus();
      }
    });

    document.querySelectorAll('.logout-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.authenticated = false;
        sessionStorage.removeItem('hrt_session');
        renderMode();
        this.dom.appContainer.classList.add('hidden');
        this.dom.authPortal.classList.remove('hidden');
        this.dom.passcode.focus();
      });
    });
  },

  loadDashboard() {
    StorageManager.loadDatabase();
    StorageManager.loadJournal();
    StorageManager.loadFinance();
    StorageManager.loadCalendar();
    this.setupMonthSelector();
    this.updateStreakDisplay();
    this.loadDateData();
    this.renderNotionGrid();
    this.renderAnalytics();
    this.renderHeatmap();
    SyncEngine.sync();
    SyncEngine.armBridgePublish();
    MarketRates.start();
  },

  // Re-read storage after a sync brought in changes from another device.
  refreshAfterSync() {
    StorageManager.loadDatabase();
    StorageManager.loadJournal();
    StorageManager.loadFinance();
    StorageManager.loadCalendar();
    this.setupMonthSelector();
    this.updateStreakDisplay();
    this.loadDateData();
    this.renderNotionGrid();
    this.renderAnalytics();
    this.renderHeatmap();
    this.renderFinance();
    this.renderCalendar();
    // Do not overwrite a journal entry that is being typed.
    const active = document.activeElement;
    if (!(active && active.closest && active.closest('#journal-form'))) this.renderJournal();
  },

  updateStreakDisplay() {
    const streaks = StreakEngine.computeStreaks();
    
    // Update mobile headers
    const currentStreakEl = document.getElementById('current-streak');
    const bestStreakEl = document.getElementById('best-streak');
    if (currentStreakEl) currentStreakEl.textContent = streaks.current;
    if (bestStreakEl) bestStreakEl.textContent = streaks.best;

    // Update PC Sidebars
    const sideCurrent = document.getElementById('sidebar-current-streak');
    const sideBest = document.getElementById('sidebar-best-streak');
    if (sideCurrent) sideCurrent.textContent = streaks.current;
    if (sideBest) sideBest.textContent = streaks.best;
    document.getElementById('topbar-streak').textContent = streaks.current;
    Flame.render(streaks);
  },

  showTab(targetTab) {
    document.querySelectorAll('.tab-btn').forEach(b => {
      // On the phone Progress, the journal and Learning have no button of their own: they are opened from Modules
      const tab = ['progress-tab', 'journal-tab', 'edu-tab'].includes(targetTab) && b.closest('.tabbar') ? 'modules-tab' : targetTab;
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    this.dom.tabPanes.forEach(pane => pane.classList.toggle('active-pane', pane.id === targetTab));
    window.scrollTo(0, 0);

    if (targetTab === 'overview-tab') setTimeout(() => { MarketRates.render(); MarketRates.refreshIfDue(); });
    if (targetTab === 'overview-tab' || targetTab === 'today-tab') {
      this.renderToday();
    } else if (targetTab === 'tesbit-tab') {
      Tesbit.render();
    } else if (targetTab === 'edu-tab') {
      Edu.render();
    } else if (targetTab === 'modules-tab') {
      this.renderModule();
    } else if (targetTab === 'progress-tab') {
      this.renderNotionGrid();
      this.renderAnalytics();
      this.renderHeatmap();
      this.setProgressView('stats');
      // Show the most recent weeks first (scroll offsets are negative in RTL).
      const scroller = document.querySelector('.heatmap-scroll');
      if (scroller) scroller.scrollLeft = document.documentElement.dir === 'rtl' ? -scroller.scrollWidth : scroller.scrollWidth;
    } else if (targetTab === 'journal-tab') {
      this.renderJournal();
    } else if (targetTab === 'finance-tab') {
      this.renderFinance();
    } else if (targetTab === 'calendar-tab') {
      this.renderCalendar();
      const token = this.getGoogleAccessTokenSync();
      if (token && !this._isSyncingCalendar) {
        this._isSyncingCalendar = true;
        this.syncGoogleCalendar(token).finally(() => { this._isSyncingCalendar = false; });
      }
    } else if (targetTab === 'settings-tab') {
      Reminders.renderSettings();
      this.renderSyncStatus();
    }
    this.syncAtlasLayout();
  },

  setupNavigation() {
    this.dom.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        // The Modules tab always starts at its launcher
        if (btn.getAttribute('data-tab') === 'modules-tab') { this.activeModule = null; this.moduleFrom = null; }
        this.showTab(btn.getAttribute('data-tab'));
      });
    });
    document.querySelectorAll('.tab-trigger-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeModule = null;
        this.moduleFrom = null;
        this.showTab(btn.getAttribute('data-target-tab'));
        if (btn.dataset.view) this.setProgressView(btn.dataset.view);
      });
    });
  },

  // --- Date Navigator ---
  setupDateNavigator() {
    this.dom.prevDayBtn.addEventListener('click', () => {
      STATE.activeDate.setDate(STATE.activeDate.getDate() - 1);
      this.loadDateData();
    });

    this.dom.nextDayBtn.addEventListener('click', () => {
      STATE.activeDate.setDate(STATE.activeDate.getDate() + 1);
      this.loadDateData();
    });

    this.dom.todayBtn.addEventListener('click', () => {
      STATE.activeDate = new Date(STATE.todayDate);
      this.loadDateData();
    });
  },

  loadDateData() {
    Tesbit.render();
    Edu.refresh();
    const key = formatDateKey(STATE.activeDate);

    this.dom.gregorianDate.textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    this.dom.hijriDate.textContent = CalendarEngine.getHijriString(STATE.activeDate);
    this.dom.todayBtn.hidden = key === formatDateKey(STATE.todayDate);

    const dayData = StorageManager.getDayState(key);
    this.dom.taskCheckboxes.forEach(cb => {
      const dbKey = cb.getAttribute('data-key');
      cb.checked = !!dayData[dbKey];
      if (dbKey.endsWith('_fard')) this.paintFardChip(cb, jamaatLevel(dayData, dbKey));
    });

    this.updateProgressRing(dayData);
    this.renderToday();
    this.highlightActiveGridRow(key);
    this.highlightActiveHeatmapCell(key);
  },

  updateProgressRing(dayData) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const percentage = StreakEngine.calculateDailyPercentage(dayData);
    const keys = trackedKeys(dayData);
    const done = keys.filter(k => dayData[k] === true).length;

    this.dom.progressPercent.textContent = `${percentage}%`;
    this.dom.progressBar.style.width = `${percentage}%`;
    this.dom.progressBar.classList.toggle('is-perfect', percentage === 100);

    let message = dict.inspire_welcome;
    if (percentage === 100) message = dict.inspire_perfect;
    else if (percentage >= 70) message = dict.inspire_almost;
    else if (percentage >= 40) message = dict.inspire_solid;
    else if (percentage > 0) message = dict.inspire_small;
    const countText = `⁦${done} / ${keys.length}⁩`;
    document.getElementById('daily-status-inspirational').textContent = message;
    document.getElementById('day-count-text').textContent = countText;

    // The overview page shows the same progress
    if (document.getElementById('ov-percent')) {
      document.getElementById('ov-percent').textContent = `${percentage}%`;
      document.getElementById('ov-count').textContent = `${dict.ov_today_routine} · ${done}/${keys.length}`;
    }
    TakbirGoal.render();

    this.updateSectionCounts(dayData);
    Reading.render();
    this.renderDayGroups(dayData);
    Rewards.render();
    this.renderWeek();
  },

  // Monday-to-Sunday strip for the week of the selected day; tapping a day opens it.
  renderWeek() {
    const strip = document.getElementById('week-strip');
    if (!strip) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const monday = new Date(STATE.activeDate.getFullYear(), STATE.activeDate.getMonth(), STATE.activeDate.getDate());
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const todayKey = formatDateKey(STATE.todayDate);
    const activeKey = formatDateKey(STATE.activeDate);

    strip.innerHTML = '';
    const scores = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);
      const key = formatDateKey(day);
      const pct = STATE.db[key] ? StreakEngine.calculateDailyPercentage(STATE.db[key]) : 0;
      if (key <= todayKey) scores.push(pct);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-day' + (key === activeKey ? ' is-active' : '') + (key === todayKey ? ' is-today' : '') + (key > todayKey ? ' is-future' : '');
      btn.setAttribute('aria-label', `${day.toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}: ${pct}%`);
      btn.innerHTML = `<span>${day.toLocaleDateString(appLocale(), { weekday: 'narrow' })}</span><span class="week-bar${pct === 100 ? ' is-perfect' : ''}"><i style="height:${pct}%"></i></span><b>${day.getDate()}</b>`;
      btn.addEventListener('click', () => {
        STATE.activeDate = day;
        this.loadDateData();
      });
      strip.appendChild(btn);
    }
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    document.getElementById('week-avg').textContent = dict.week_avg.replace('{n}', avg);
  },

  // Current month at a glance on the overview (same figures as Progress, up to today).
  renderMonthSummary() {
    const avgEl = document.getElementById('ov-month-avg');
    if (!avgEl) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const todayKey = formatDateKey(STATE.todayDate);
    const days = CalendarEngine.getDaysInMonth(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth())
      .filter(d => formatDateKey(d) <= todayKey);
    const counts = {};
    const tracked = {};
    ROUTINE_KEYS.forEach(k => { counts[k] = 0; tracked[k] = 0; });
    let total = 0, perfect = 0;
    days.forEach(d => {
      const data = STATE.db[formatDateKey(d)] || {};
      const pct = StreakEngine.calculateDailyPercentage(data);
      total += pct;
      if (pct === 100) perfect++;
      trackedKeys(data).forEach(k => {
        tracked[k]++;
        if (data[k] === true) counts[k]++;
      });
    });
    const n = days.length || 1;
    const ranked = ROUTINE_KEYS.filter(k => tracked[k] > 0 && !RETIRED_KEYS[k])
      .map(k => ({ k, pct: Math.round((counts[k] / tracked[k]) * 100) })).sort((a, b) => b.pct - a.pct);
    const name = k => dict[`habit_${k}_title`] || HABIT_DISPLAY_NAMES[k];
    avgEl.textContent = `${Math.round(total / n)}%`;
    document.getElementById('ov-month-perfect').textContent = `${perfect} / ${days.length}`;
    const any = ranked[0].pct > 0;
    document.getElementById('ov-month-top').textContent = any ? `${name(ranked[0].k)} (${ranked[0].pct}%)` : dict.kpi_top_none;
    const low = ranked[ranked.length - 1];
    document.getElementById('ov-month-focus').textContent = any ? `${name(low.k)} (${low.pct}%)` : dict.kpi_focus_none;
  },

  // Fridays: the week that ended yesterday, what went well, what dropped, and one focus
  renderWeeklyReview() {
    const box = document.getElementById('review-section');
    if (!box) return;
    box.hidden = !WeeklyReview.isDue(STATE.todayDate);
    if (box.hidden) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const r = WeeklyReview.summary(formatDateKey(STATE.todayDate));
    const t = Reading.read().targets;
    const iso = s => `\u2066${s}\u2069`;
    document.getElementById('review-range').textContent = new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short' })
      .formatRange(parseDateKey(r.from), parseDateKey(r.to));
    const diff = r.week.avg - r.prev.avg;
    document.getElementById('review-avg').innerHTML = `${r.week.avg}%` +
      (diff ? ` <small class="${diff > 0 ? 'is-up' : 'is-down'}">${diff > 0 ? '▲' : '▼'}${Math.abs(diff)}</small>` : '');
    document.getElementById('review-tekbir').textContent = iso(`${r.week.tekbir} / ${PRAYER_SLOTS.length * 7}`);
    document.getElementById('review-quran').textContent = iso(`${r.week.quran} / ${t.quran * 7}`);
    document.getElementById('review-book').textContent = iso(`${r.week.book} / ${t.book * 7}`);
    const name = k => dict[`habit_${k}_title`] || HABIT_DISPLAY_NAMES[k];
    const rows = !Object.values(r.week.pct).some(p => p > 0) ? [['empty', dict.review_empty, '', '']] : [
      ['good', dict.review_best, name(r.best), `${r.week.pct[r.best]}%`],
      ...(r.drop && r.drop !== r.focus ? [['down', dict.review_drop, name(r.drop), iso(`${r.prev.pct[r.drop]}% → ${r.week.pct[r.drop]}%`)]] : []),
      ['focus', dict.review_focus, name(r.focus), `${r.week.pct[r.focus]}%`]
    ];
    document.getElementById('review-list').innerHTML = rows.map(([c, label, n, v]) =>
      `<li class="review-row review-row--${c}"><span>${escapeHTML(label)}</span><b>${escapeHTML(n)}</b><em>${v}</em></li>`).join('');
  },

  // Most recent Mind Log entry up to the selected day.
  renderLastJournal() {
    const box = document.getElementById('ov-journal');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeKey = formatDateKey(STATE.activeDate);
    const key = Object.keys(STATE.journal).filter(k => k <= activeKey).sort().pop();
    if (!key) {
      box.innerHTML = `<p class="empty-state">${dict.journal_empty}</p>`;
      return;
    }
    const entry = STATE.journal[key];
    const date = parseDateKey(key).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    const mark = journalMark(entry, dict);
    box.innerHTML = `<div class="last-journal-head"><span>${escapeHTML(date)}</span><span class="mood-word" data-mood-type="${mark.type}" dir="auto">${mark.label}</span></div><p>${escapeHTML(journalText(entry))}</p>`;
  },

  // Events of the selected day, shown on Today.
  renderTodayAgenda() {
    const list = document.getElementById('today-agenda-list');
    if (!list) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const key = formatDateKey(STATE.activeDate);
    const events = STATE.calendar.filter(e => e.date === key).sort((a, b) => a.startTime.localeCompare(b.startTime));
    list.innerHTML = events.length
      ? events.slice(0, 6).map(e => `<li><span class="agenda-time">${escapeHTML(e.startTime)}</span><span class="agenda-title">${escapeHTML(e.title)}</span></li>`).join('')
      : `<li class="agenda-empty">${dict.calendar_empty}</li>`;
  },

  // Section counters ("3 / 14") and per-prayer status ("done" / "1 left").
  // Day card: one tile per routine section with its count and a thin bar; a tap scrolls to the section
  renderDayGroups(dayData) {
    const box = document.getElementById('day-groups');
    if (!box) return;
    const tracked = trackedKeys(dayData);
    box.replaceChildren(...[...document.querySelectorAll('#today-tab .today-section:not(.today-section--summary)')].map(sec => {
      const keys = sec.querySelector('.section-head .section-count').getAttribute('data-count-keys').split(',').filter(k => tracked.includes(k));
      if (!keys.length) return null;
      const done = keys.filter(k => dayData[k] === true).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day-group' + (done === keys.length ? ' is-done' : '');
      b.style.setProperty('--sec', getComputedStyle(sec).getPropertyValue('--sec'));
      const name = document.createElement('span');
      name.className = 'day-group-name';
      name.textContent = sec.querySelector('.section-head h2').textContent;
      const n = document.createElement('b');
      n.textContent = `⁦${done}/${keys.length}⁩`;
      const bar = document.createElement('i');
      bar.style.setProperty('--p', `${(done / keys.length) * 100}%`);
      b.append(name, n, bar);
      b.addEventListener('click', () => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      return b;
    }).filter(Boolean));
  },

  updateSectionCounts(dayData) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.querySelectorAll('[data-count-keys]').forEach(el => {
      const tracked = trackedKeys(dayData);
      const keys = el.getAttribute('data-count-keys').split(',').filter(k => tracked.includes(k));
      const done = keys.filter(k => dayData[k] === true).length;
      if (el.classList.contains('prayer-status')) {
        const left = keys.length - done;
        el.classList.toggle('is-done', left === 0);
        if (left === 0) el.textContent = dict.status_done;
        else if (done === 0) el.textContent = '';
        else el.textContent = dict.status_left.replace('{n}', left);
      } else {
        el.textContent = `${done} / ${keys.length}`;
      }
    });
  },

  // --- Checklist ---
  setupChecklist() {
    this.dom.taskCheckboxes.forEach(cb => {
      cb.addEventListener('change', (e) => {
        const key = formatDateKey(STATE.activeDate);
        const dayData = StorageManager.getDayState(key);
        const dbKey = cb.getAttribute('data-key');
        
        let turnedOn = cb.checked;
        if (dbKey.endsWith('_fard')) {
          const next = (jamaatLevel(dayData, dbKey) + 1) % 3;
          turnedOn = next === 1;
          dayData[dbKey] = next > 0;
          if (next === 2) dayData[`${dbKey}_tekbir`] = true;
          else delete dayData[`${dbKey}_tekbir`];
          cb.checked = next > 0;
          this.paintFardChip(cb, next);
        } else {
          dayData[dbKey] = cb.checked;
        }
        StorageManager.saveDayState(key, dayData);
        
        this.updateStreakDisplay();
        this.updateProgressRing(dayData);

        // Tactile audio feedback on checkbox check/uncheck
        AudioFeedback.playClick(cb.checked);

        // Check if day is fully completed to trigger success chime and pulse celebration
        if (turnedOn) {
          const percentage = StreakEngine.calculateDailyPercentage(dayData);
          if (percentage === 100) {
            AudioFeedback.playSuccess();
            this.triggerProgressCelebration();
            if (key === formatDateKey(STATE.todayDate)) Flame.celebrate();
          }
        }
        
        // Live sync other panels
        this.renderNotionGrid();
        this.renderAnalytics();
        this.renderHeatmap(); // Re-render yearly heatmap grid
      });
    });
  },

  // Fard chip look and accessible state: 0 empty, 1 with the congregation, 2 with the opening takbir.
  paintFardChip(cb, level) {
    const label = cb.closest('label');
    if (!label) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    label.dataset.level = String(level);
    const state = level === 2 ? dict.fard_state_tekbir : level === 1 ? dict.fard_state_jamaat : dict.fard_state_none;
    const name = dict[`habit_${cb.getAttribute('data-key')}_title`] || '';
    label.title = `${name} · ${state}`;
    cb.setAttribute('aria-description', state);
  },

  // --- Synced Month Selectors ---
  setupMonthSelector() {
    const selectors = document.querySelectorAll('.month-sync-select');
    
    // Range: earliest month with data (or the selected month, if earlier) up to the current month.
    const earliest = getEarliestActiveDate() || STATE.todayDate;
    const [selY, selM] = STATE.selectedMonth.split('-').map(Number);
    let rangeStart = new Date(earliest.getFullYear(), earliest.getMonth(), 1);
    const selectedStart = new Date(selY, selM - 1, 1);
    if (selectedStart < rangeStart) rangeStart = selectedStart;
    const currentLimit = new Date(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth(), 1);

    selectors.forEach(select => {
      select.innerHTML = "";
      const temp = new Date(rangeStart);

      const locale = appLocale();
      
      while (temp <= currentLimit) {
        const year = temp.getFullYear();
        const monthNum = temp.getMonth();
        const monthStr = String(monthNum + 1).padStart(2, '0');
        
        const option = document.createElement('option');
        option.value = `${year}-${monthStr}`;
        option.textContent = temp.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
        
        select.appendChild(option);
        temp.setMonth(temp.getMonth() + 1);
      }

      select.value = STATE.selectedMonth;
    });
    
    if (!this._monthSelectorListenerBound) {
      this._monthSelectorListenerBound = true;
      selectors.forEach(select => {
        select.addEventListener('change', (e) => {
          STATE.selectedMonth = e.target.value;
          
          // Sync values across all selectors
          selectors.forEach(other => {
            other.value = STATE.selectedMonth;
          });
          
          this.renderNotionGrid();
          this.renderAnalytics();
        });
      });
    }
  },


  setupSyncSettings() {
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    document.getElementById('sync-connect-btn').addEventListener('click', async () => {
      try {
        await this.connectGoogleCalendar();
      } catch (e) {
        SyncEngine.setState('error', e.message);
      }
    });
    document.getElementById('sync-now-btn').addEventListener('click', () => SyncEngine.sync());
    this.setupBridgeSettings();
    document.getElementById('sync-disconnect-btn').addEventListener('click', () => {
      if (!confirm(dict().sync_disconnect_confirm)) return;
      SyncEngine.disconnect();
      this.renderBridge();
      document.getElementById('bridge-note').hidden = true;
      // Cached Google Calendar events belong to the account; local data stays.
      STATE.calendar = STATE.calendar.filter(evt => evt.isLocal);
      StorageManager.saveCalendar();
      this.refreshGoogleButton();
      this.renderCalendar();
      this.renderToday();
    });

    this.renderSyncStatus();
  },

  // One-time setup: copy the script, deploy it, paste its address (or another device's code).
  setupBridgeSettings() {
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const note = document.getElementById('bridge-note');
    const say = (msg, ok) => {
      note.textContent = msg;
      note.className = `bridge-note ${ok ? 'is-ok' : 'is-error'}`;
      note.hidden = !msg;
    };
    const copy = async (text, fallbackId) => {
      const box = document.getElementById(fallbackId);
      try {
        await navigator.clipboard.writeText(text);
        box.hidden = true;
        say(dict().bridge_copied, true);
      } catch (e) {
        // No clipboard access (some WebViews): show the text to copy by hand
        box.hidden = false;
        box.value = text;
        box.focus();
        box.select();
        say(dict().bridge_copy_manual, true);
      }
    };
    document.getElementById('bridge-copy-script').addEventListener('click', () => copy(SyncEngine.bridgeScript(), 'bridge-fallback'));
    document.getElementById('bridge-copy-code').addEventListener('click', () => copy(SyncEngine.connectionCode(), 'bridge-code-fallback'));
    document.getElementById('bridge-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('bridge-input');
      const btn = document.getElementById('bridge-connect-btn');
      btn.disabled = true;
      say(dict().bridge_checking, true);
      try {
        const email = await SyncEngine.connectBridge(input.value);
        input.value = '';
        say(dict().bridge_connected.replace('{email}', email || '—'), true);
        this.refreshGoogleButton();
        this.renderBridge();
        const token = this.getGoogleAccessTokenSync();
        if (token) this.syncGoogleCalendar(token);
      } catch (err) {
        say(dict()[err.message] || err.message, false);
      } finally {
        btn.disabled = false;
      }
    });
    this.renderBridge();

    const more = document.getElementById('tafsir-more');
    if (more) {
      more.addEventListener('click', () => {
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const tafsir = document.getElementById('ayah-tafsir');
        const open = tafsir.classList.toggle('is-clamped') === false;
        more.textContent = open ? dict.read_less : dict.read_more;
      });
    }
  },

  renderBridge() {
    const b = SyncEngine.bridge();
    const setup = document.getElementById('bridge-setup');
    const done = document.getElementById('bridge-done');
    if (!setup || !done) return;
    setup.hidden = !!b;
    done.hidden = !b;
    if (b) document.getElementById('bridge-email').textContent = b.email || '';

  },

  renderSyncStatus() {
    const text = document.getElementById('sync-status-text');
    if (!text) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const enabled = SyncEngine.isEnabled();
    const last = parseInt(localStorage.getItem(SyncEngine.LAST_KEY) || '0', 10);

    let state = enabled ? SyncEngine.state : 'off';
    if (enabled && state === 'off') state = last ? 'ok' : 'syncing';
    let message = dict[`sync_state_${state}`] || '';
    if (state === 'ok') {
      const time = new Date(last).toLocaleString(appLocale(), { dateStyle: 'medium', timeStyle: 'short' });
      message = last ? message.replace('{time}', time) : dict.sync_state_waiting;
    } else if (state === 'error') {
      message = message.replace('{error}', dict[SyncEngine.message] || SyncEngine.message || '');
    }

    text.textContent = message;
    document.getElementById('sync-status').className = `sync-state sync-state--${state}`;
    const shortTime = last ? new Date(last).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' }) : '';
    ['topbar-sync', 'sidebar-sync'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.hidden = !enabled;
      el.className = `${id === 'topbar-sync' ? 'sync-pill' : 'sidebar-sync'} tab-trigger-btn sync-state--${state}`;
      el.setAttribute('aria-label', message);
      el.title = message;
      const label = el.querySelector('.sidebar-sync-text');
      if (label) label.textContent = state === 'ok' ? `${dict.sync_short_ok} · ${shortTime}` : message;
    });
    document.getElementById('sync-connect-btn').hidden = enabled;
    document.getElementById('sync-controls').hidden = !enabled;
  },

  // Lock buttons only make sense with a passcode; the settings form sets one or changes it.
  refreshLockUI() {
    const has = PasscodeManager.hasPasscode();
    document.querySelectorAll('.logout-btn').forEach(btn => { btn.hidden = !has; });
    const form = document.getElementById('passcode-change-form');
    if (!form) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const current = document.getElementById('passcode-current');
    current.closest('.field').hidden = !has;
    current.required = has;
    const title = form.querySelector('h2');
    title.setAttribute('data-i18n', has ? 'settings_security_title' : 'settings_security_title_optional');
    title.textContent = dict[title.getAttribute('data-i18n')];
    const submit = form.querySelector('button[type="submit"]');
    submit.setAttribute('data-i18n', has ? 'passcode_change_btn' : 'passcode_set_btn');
    submit.textContent = dict[submit.getAttribute('data-i18n')];
    const hint = document.getElementById('passcode-optional-hint');
    if (hint) hint.hidden = has;
  },

  setupPasscodeSettings() {
    const form = document.getElementById('passcode-change-form');
    if (!form) return;
    const current = document.getElementById('passcode-current');
    const next = document.getElementById('passcode-new');
    const confirmInput = document.getElementById('passcode-confirm');
    const status = document.getElementById('passcode-change-status');
    this.refreshLockUI();

    const show = (key, ok) => {
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      status.textContent = dict[key];
      status.className = `sync-status-msg ${ok ? 'status-success' : 'status-error'}`;
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (next.value.length < 4) return show('passcode_too_short', false);
      if (next.value !== confirmInput.value) return show('passcode_mismatch', false);
      const had = PasscodeManager.hasPasscode();
      if (had && !(await PasscodeManager.verify(current.value))) return show('passcode_wrong_current', false);
      await PasscodeManager.set(next.value);
      form.reset();
      show(had ? 'passcode_changed' : 'passcode_set_done', true);
      this.refreshLockUI();
    });
  },

  setupBackupSettings() {
    const status = document.getElementById('backup-status');
    const undoBtn = document.getElementById('backup-undo-btn');
    const fileInput = document.getElementById('backup-file-input');
    const pasteInput = document.getElementById('backup-paste-input');
    if (!status) return;
    const t = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const show = (text, ok) => {
      status.textContent = text;
      status.className = `sync-status-msg ${ok ? 'status-success' : 'status-error'}`;
    };
    undoBtn.hidden = !BackupManager.hasUndo();

    document.getElementById('backup-download-btn').addEventListener('click', () => {
      BackupManager.download();
      show(t().backup_downloaded, true);
    });

    document.getElementById('backup-copy-btn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(BackupManager.toJSON());
        show(t().backup_copied, true);
      } catch (e) {
        show(t().backup_copy_failed, false);
      }
    });

    const restoreFromText = (text) => {
      let parsed;
      try {
        parsed = BackupManager.parse(text);
      } catch (e) {
        return show(t()[e.message] || t().backup_invalid, false);
      }
      const s = parsed.summary;
      const msg = t().backup_confirm
        .replace('{days}', s.days).replace('{journal}', s.journal)
        .replace('{transactions}', s.transactions).replace('{events}', s.events);
      if (!confirm(msg)) return;
      BackupManager.restore(parsed.backup);
      SyncEngine.stampAll();
      location.reload();
    };

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      file.text().then(restoreFromText);
      fileInput.value = '';
    });

    document.getElementById('backup-paste-btn').addEventListener('click', () => {
      restoreFromText(pasteInput.value.trim());
    });

    undoBtn.addEventListener('click', () => {
      if (!confirm(t().backup_undo_confirm)) return;
      BackupManager.undo();
      SyncEngine.stampAll();
      location.reload();
    });
  },


  renderHeatmap() {
    const container = document.getElementById('heatmap-grid');
    if (!container) return;
    container.innerHTML = "";

    // 365 days ending today, aligned to start on a Monday.
    const endDate = new Date(STATE.todayDate);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 364);
    startDate.setDate(startDate.getDate() - (startDate.getDay() + 6) % 7);

    const activeKey = formatDateKey(STATE.activeDate);
    const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' };

    for (let cursor = new Date(startDate); cursor <= endDate; cursor.setDate(cursor.getDate() + 1)) {
      const day = new Date(cursor);
      const key = formatDateKey(day);
      const pct = STATE.db[key] ? StreakEngine.calculateDailyPercentage(STATE.db[key]) : 0;

      const cell = document.createElement('div');
      cell.className = `heatmap-cell ${scoreClass(pct)}${key === activeKey ? ' is-active' : ''}`;
      cell.setAttribute('data-date-key', key);
      cell.title = `${day.toLocaleDateString(appLocale(), dateFormat)}: ${pct}%`;
      cell.addEventListener('click', () => {
        STATE.activeDate = day;
        this.loadDateData();
        this.showTab('today-tab');
      });
      container.appendChild(cell);
    }
    // Open on the most recent weeks (the end of the strip), in both reading directions
    const scroller = container.parentElement;
    requestAnimationFrame(() => {
      scroller.scrollLeft = document.documentElement.dir === 'rtl' ? -scroller.scrollWidth : scroller.scrollWidth;
    });
  },

  highlightActiveHeatmapCell(activeKey) {
    document.querySelectorAll('.heatmap-cell').forEach(cell => {
      cell.classList.toggle('is-active', cell.getAttribute('data-date-key') === activeKey);
    });
  },

  // --- Notion-style Monthly Grid & Mobile Calendar Grid ---
  renderNotionGrid() {
    if (!this.dom.notionTableBody) return;
    this.dom.notionTableBody.innerHTML = "";
    
    const [year, month] = STATE.selectedMonth.split('-').map(Number);
    const days = CalendarEngine.getDaysInMonth(year, month - 1);
    
    // 1. Render Table Rows (Desktop)
    days.forEach(day => {
      const key = formatDateKey(day);
      const dayData = (STATE.db[key] || {});
      const score = StreakEngine.calculateDailyPercentage(dayData);
      
      // One dot per group: full when every routine of the group that day tracks is done, half when some are.
      // Routines added later (tesbihat, meals, learning) only count on days that track them.
      const tracked = trackedKeys(dayData);
      const group = (keys) => {
        const ks = keys.filter(k => tracked.includes(k));
        const done = ks.filter(k => dayData[k] === true).length;
        return ks.length && done === ks.length ? 'completed' : (done ? 'partial' : '');
      };
      const dot = (keys) => `<td class="col-habit text-center"><span class="cell-dot ${group(keys)}"></span></td>`;
      
      const hijriStr = CalendarEngine.getHijriStringShort(day);
      
      const tr = document.createElement('tr');
      tr.setAttribute('data-date-key', key);
      
      const activeKey = formatDateKey(STATE.activeDate);
      const todayKey = formatDateKey(STATE.todayDate);
      tr.className = `${key === activeKey ? 'active-row' : ''} ${key > todayKey ? 'is-future' : ''}`.trim();
      
      tr.innerHTML = `
        <td class="col-date">
          ${day.toLocaleDateString(appLocale(), { day: '2-digit', month: 'short', weekday: 'short' })}
          <span class="hijri-grid-date">${hijriStr}</span>
        </td>
        ${dot(['fajr_sunnah', 'fajr_fard', 'fajr_tasbih'])}
        ${dot(['dhuhr_sunnah1', 'dhuhr_fard', 'dhuhr_sunnah2', 'dhuhr_tasbih'])}
        ${dot(['asr_sunnah', 'asr_fard', 'asr_tasbih'])}
        ${dot(['maghrib_fard', 'maghrib_sunnah', 'maghrib_tasbih'])}
        ${dot(['isha_sunnah1', 'isha_fard', 'isha_sunnah2', 'isha_tasbih'])}
        ${dot(['witr_prayer'])}
        ${dot(['morning_dhikr', 'evening_dhikr'])}
        ${dot(['quran_devotion'])}
        ${dot(['duha_prayer'])}
        ${dot(['intellectual_growth', 'tafsir_reading', 'daily_hifz', 'arabic_calligraphy', 'english_video'])}
        ${dot(['physical_training'])}
        ${dot(MEAL_KEYS)}
        ${dot(['horizon_sync'])}
        ${dot(['fin_flow'])}
        
        <td class="col-percent text-center">
          <span class="score-badge ${score === 100 ? 'perfect' : (score > 0 ? 'partial' : '')}">${score}%</span>
        </td>
      `;
      
      tr.addEventListener('click', () => {
        STATE.activeDate = new Date(day);
        this.loadDateData();
        
        this.showTab('today-tab');
      });
      
      this.dom.notionTableBody.appendChild(tr);
    });

    // 2. Render Mobile Calendar Grid (Mobile viewport replacement)
    const mobileGridContainer = document.getElementById('mobile-calendar-days-grid');
    if (mobileGridContainer) {
      mobileGridContainer.innerHTML = "";

      // Offset weekdays to start correct column alignment (Mon-Sun)
      const firstDay = new Date(year, month - 1, 1);
      let startDayOfWeek = firstDay.getDay(); // 0 = Sunday, 1 = Monday...
      startDayOfWeek = (startDayOfWeek + 6) % 7; // Convert to Mon=0, Sun=6

      for (let i = 0; i < startDayOfWeek; i++) {
        const placeholder = document.createElement('div');
        placeholder.className = "calendar-day-placeholder";
        mobileGridContainer.appendChild(placeholder);
      }

      // Append days
      days.forEach(day => {
        const key = formatDateKey(day);
        const dayData = (STATE.db[key] || {});
        const score = StreakEngine.calculateDailyPercentage(dayData);
        
        let scoreClass = "day-score-0";
        if (score === 100) {
          scoreClass = "day-score-100";
        } else if (score >= 50) {
          scoreClass = "day-score-med";
        } else if (score > 0) {
          scoreClass = "day-score-low";
        }

        const cell = document.createElement('div');
        cell.className = `calendar-day-cell ${scoreClass}`;
        cell.setAttribute('data-date-key', key);
        
        const activeKey = formatDateKey(STATE.activeDate);
        if (key === activeKey) cell.classList.add('active-day');
        if (key === formatDateKey(STATE.todayDate)) cell.classList.add('is-today');

        cell.textContent = day.getDate();

        cell.addEventListener('click', () => {
          STATE.activeDate = new Date(day);
          this.loadDateData();
          
          this.showTab('today-tab');
        });

        mobileGridContainer.appendChild(cell);
      });
    }
  },

  highlightActiveGridRow(activeKey) {
    if (this.dom.notionTableBody) {
      const rows = this.dom.notionTableBody.querySelectorAll('tr');
      rows.forEach(tr => {
        if (tr.getAttribute('data-date-key') === activeKey) {
          tr.classList.add('active-row');
        } else {
          tr.classList.remove('active-row');
        }
      });
    }

    // Synchronize highlight on Mobile Calendar cells
    const mobileCells = document.querySelectorAll('.calendar-day-cell');
    mobileCells.forEach(cell => {
      if (cell.getAttribute('data-date-key') === activeKey) {
        cell.classList.add('active-day');
      } else {
        cell.classList.remove('active-day');
      }
    });
  },

  // ================= MONTHLY PERFORMANCE ANALYTICS ENGINE =================
  // ---------- Progress tab: Summary / Rewards / Details ----------
  summaryKind: 'week',
  summaryOffset: 0,
  summaryOpen: new Set(),
  summaryGroup: null,

  setupProgressTabs() {
    if (!document.getElementById('sum-kind')) return;
    document.getElementById('sum-kind').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kind]');
      if (!btn) return;
      this.summaryKind = btn.dataset.kind;
      this.summaryOffset = 0;
      document.querySelectorAll('#sum-kind [data-kind]').forEach(b => b.classList.toggle('active', b === btn));
      this.renderPeriodSummary();
    });
    document.getElementById('sum-prev').addEventListener('click', () => { this.summaryOffset--; this.renderPeriodSummary(); });
    document.getElementById('sum-next').addEventListener('click', () => {
      if (this.summaryOffset < 0) this.summaryOffset++;
      this.renderPeriodSummary();
    });
    // Rows stay open across re-renders ("toggle" does not bubble, so listen while capturing)
    ['sum-groups', 'sum-finance'].forEach(id => {
      document.getElementById(id).addEventListener('toggle', (e) => {
        const key = e.target.dataset && e.target.dataset.open;
        if (!key) return;
        if (e.target.open) this.summaryOpen.add(key);
        else this.summaryOpen.delete(key);
      }, true);
    });

  },

  // Monday to Sunday, or the calendar month; offset 0 is the current one.
  summaryRange(offset = this.summaryOffset) {
    const t = STATE.todayDate;
    if (this.summaryKind === 'month') {
      return { start: new Date(t.getFullYear(), t.getMonth() + offset, 1), end: new Date(t.getFullYear(), t.getMonth() + offset + 1, 0) };
    }
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) + offset * 7);
    return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6) };
  },

  // Scores and routine counts for the days of a range, up to today.
  computePeriod({ start, end }) {
    const todayKey = formatDateKey(STATE.todayDate);
    const days = [];
    const items = {};
    ROUTINE_KEYS.forEach(k => { items[k] = { done: 0, total: 0, tekbir: 0 }; });
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = formatDateKey(d);
      if (key > todayKey) break;
      const data = STATE.db[key] || {};
      days.push({ key, date: new Date(d), pct: StreakEngine.calculateDailyPercentage(data), recorded: !!STATE.db[key] });
      ROUTINE_KEYS.forEach(k => {
        if (KEY_SINCE[k] && !(k in data) && key < KEY_SINCE[k]) return;
        if (RETIRED_KEYS[k] && !(k in data)) return;
        items[k].total++;
        if (data[k] === true) items[k].done++;
        if (data[`${k}_tekbir`] === true) items[k].tekbir++;
      });
    }
    const n = days.length || 1;
    return {
      days,
      items,
      avg: Math.round(days.reduce((sum, d) => sum + d.pct, 0) / n),
      perfect: days.filter(d => d.pct === 100).length,
      strong: days.filter(d => d.pct >= STRONG_DAY).length,
      fullMeals: days.filter(d => MEAL_KEYS.every(k => (STATE.db[d.key] || {})[k] === true)).length,
      recorded: days.some(d => d.recorded)
    };
  },

  // Transactions of a category: newest first, with their sub-items; tap to edit.
  catTxRowsHTML(txs) {
    return [...txs].sort((a, b) => b.date.localeCompare(a.date)).map(tx => {
      const date = parseDateKey(tx.date).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' });
      const cur = txCurrency(tx);
      const items = (tx.items || []).map(it => `<span class="cat-tx-item"><span>${escapeHTML(it.name || '–')}</span>${it.amount ? `<b dir="ltr">${formatMoney(it.amount, 2, cur)}</b>` : ''}</span>`).join('');
      return `<button type="button" class="cat-tx" data-tx="${escapeHTML(tx.id)}">
        <span class="cat-tx-date">${escapeHTML(date)}</span>
        <span class="cat-tx-main"><span class="cat-tx-desc">${escapeHTML(txTitle(tx))}</span><small>${escapeHTML(accountLabel(tx.account))}</small>${items}</span>
        <b class="cat-tx-amount" dir="ltr">${formatMoney(tx.amount, 2, cur)}</b>
      </button>`;
    }).join('');
  },

  bindCatTxRows(container) {
    container.querySelectorAll('[data-tx]').forEach(btn => btn.addEventListener('click', () => {
      const tx = STATE.finance.transactions.find(t => t.id === btn.dataset.tx);
      if (tx) this.openTxEditor(tx);
    }));
  },

  // Weekly / monthly summary tab: score ring, daily bars against the previous period, one ring per
  // routine group (tap for its items), spending donut with tappable categories, and the rewards.
  renderPeriodSummary() {
    const hero = document.getElementById('sum-hero');
    if (!hero) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const range = this.summaryRange();
    const p = this.computePeriod(range);
    const prevRange = this.summaryRange(this.summaryOffset - 1);
    const prev = this.computePeriod(prevRange);
    const isWeek = this.summaryKind === 'week';
    const short = { day: 'numeric', month: 'short' };
    const ring = (pct, size, stroke, color) => {
      const r = (size - stroke) / 2;
      const c = 2 * Math.PI * r;
      return `<svg class="ring-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${(pct / 100) * c} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>`;
    };

    document.getElementById('sum-label').textContent = isWeek
      ? `${range.start.toLocaleDateString(appLocale(), short)} – ${range.end.toLocaleDateString(appLocale(), short)}`
      : range.start.toLocaleDateString(appLocale(), { month: 'long', year: 'numeric' });
    document.getElementById('sum-next').disabled = this.summaryOffset >= 0;

    // Score ring and counts
    let delta = '';
    if (prev.recorded) {
      const diff = p.avg - prev.avg;
      const text = dict[isWeek ? 'sum_vs_week' : 'sum_vs_month'].replace('{n}', Math.abs(diff));
      delta = `<small class="sum-delta ${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}">${diff > 0 ? '▲' : diff < 0 ? '▼' : '•'} ${escapeHTML(text)}</small>`;
    }
    hero.innerHTML = `
      <div class="sum-hero-top">
        <div class="sum-ring">${ring(p.avg, 132, 12, p.avg === 100 ? 'var(--success)' : 'var(--accent)')}
          <div class="sum-ring-center"><b dir="ltr">${p.avg}%</b><span>${escapeHTML(dict.sum_avg_short)}</span></div>
        </div>
        <div class="sum-stats">
          <div class="sum-stat"><b dir="ltr">${p.perfect}</b><span>${escapeHTML(dict.sum_perfect)}</span></div>
          <div class="sum-stat"><b dir="ltr">${p.strong}</b><span>${escapeHTML(dict.sum_strong)}</span></div>
          <div class="sum-stat"><b dir="ltr">${p.fullMeals}</b><span>${escapeHTML(dict.sum_full_meals)}</span></div>
        </div>
      </div>
      ${delta}`;

    // Daily bars, with the previous period as a dashed line
    const chart = document.getElementById('sum-chart');
    const slots = isWeek ? 7 : new Date(range.end).getDate();
    const prevScores = prev.days.map(d => d.pct);
    const bars = Array.from({ length: slots }, (_, i) => {
      const d = p.days[i];
      const date = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate() + i);
      const label = date.toLocaleDateString(appLocale(), isWeek ? { weekday: 'narrow' } : { day: 'numeric' });
      const showLabel = isWeek || i === 0 || (i + 1) % 5 === 0;
      if (!d) return `<span class="sum-day is-future"><span class="sum-day-track"></span>${showLabel ? `<small>${escapeHTML(label)}</small>` : '<small>&nbsp;</small>'}</span>`;
      const full = d.date.toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
      return `<button type="button" class="sum-day${d.pct === 100 ? ' is-full' : ''}" data-day="${d.key}" aria-label="${escapeHTML(full)}: ${d.pct}%" title="${escapeHTML(full)}: ${d.pct}%"><span class="sum-day-track"><i style="height:${Math.max(d.pct, d.pct ? 4 : 0)}%"></i></span><small>${showLabel ? escapeHTML(label) : '&nbsp;'}</small></button>`;
    }).join('');
    const pts = prevScores.slice(0, slots).map((v, i) => `${((i + 0.5) / slots) * 100},${100 - v}`).join(' ');
    const ranked = [...p.days].filter(d => d.recorded).sort((a, b) => b.pct - a.pct);
    const dayName = d => d.date.toLocaleDateString(appLocale(), short);
    const best = ranked.length > 1 && ranked[0].pct !== ranked[ranked.length - 1].pct
      ? `<p class="sum-best">${escapeHTML(dict.sum_best.replace('{day}', dayName(ranked[0])).replace('{n}', ranked[0].pct))} · ${escapeHTML(dict.sum_worst.replace('{day}', dayName(ranked[ranked.length - 1])).replace('{n}', ranked[ranked.length - 1].pct))}</p>`
      : '';
    chart.innerHTML = `
      <div class="card-head card-head--row"><h2>${escapeHTML(dict.sum_daily_title)}</h2>${prev.recorded ? `<span class="sum-legend"><i></i>${escapeHTML(dict[isWeek ? 'sum_prev_week' : 'sum_prev_month'])}</span>` : ''}</div>
      <div class="sum-plot">
        <div class="sum-days${isWeek ? '' : ' sum-days--month'}">${bars}</div>
        ${prev.recorded && pts ? `<svg class="sum-prev-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>` : ''}
      </div>
      ${best}`;
    chart.querySelectorAll('[data-day]').forEach(btn => btn.addEventListener('click', () => {
      STATE.activeDate = parseDateKey(btn.dataset.day);
      this.loadDateData();
      this.showTab('today-tab');
    }));

    // One ring per routine group; the selected one lists its items below
    const COLORS = { fard: '#0e7490', sunnah: '#06b6d4', tasbih: '#ca8a04', dhikr: '#16a34a', meals: '#f59e0b', learning: '#7c3aed', body: '#ea580c', close: '#64748b' };
    const groupData = SUMMARY_GROUPS.map(g => {
      const rows = g.keys.filter(k => !RETIRED_KEYS[k]).map(k => ({ k, ...p.items[k] })).filter(r => r.total > 0);
      const done = rows.reduce((s, r) => s + r.done, 0);
      const total = rows.reduce((s, r) => s + r.total, 0);
      return { ...g, rows, pct: total ? Math.round((done / total) * 100) : 0, tekbir: rows.reduce((s, r) => s + r.tekbir, 0) };
    }).filter(g => g.rows.length);
    if (!groupData.find(g => g.id === this.summaryGroup)) this.summaryGroup = groupData.length ? groupData[0].id : null;
    const sel = groupData.find(g => g.id === this.summaryGroup);
    const groups = document.getElementById('sum-groups');
    groups.innerHTML = `
      <div class="sum-rings">${groupData.map(g => `
        <button type="button" class="sum-ring-tile${g.id === this.summaryGroup ? ' is-active' : ''}" data-group="${g.id}" aria-pressed="${g.id === this.summaryGroup}">
          <span class="sum-ring-mini">${ring(g.pct, 58, 7, COLORS[g.id])}<b dir="ltr">${g.pct}%</b></span>
          <span class="sum-ring-name">${escapeHTML(dict[`sum_group_${g.id}`])}</span>
        </button>`).join('')}
      </div>
      ${sel ? `<div class="sum-group-detail" style="--group:${COLORS[sel.id]}">
        <h3>${escapeHTML(dict[`sum_group_${sel.id}`])}${sel.tekbir ? ` <em>${escapeHTML(dict.sum_tekbir.replace('{n}', sel.tekbir))}</em>` : ''}</h3>
        ${sel.rows.map(r => {
          const name = dict[`habit_${r.k}_title`] || HABIT_DISPLAY_NAMES[r.k];
          const rowPct = Math.round((r.done / r.total) * 100);
          return `<div class="sum-item"><span class="sum-item-name">${escapeHTML(name)}${r.tekbir ? ` <em>${escapeHTML(dict.sum_tekbir.replace('{n}', r.tekbir))}</em>` : ''}</span><span class="sum-item-count" dir="ltr">${r.done} / ${r.total}</span><span class="sum-bar"><i style="width:${rowPct}%"></i></span></div>`;
        }).join('')}
      </div>` : ''}`;
    groups.querySelectorAll('[data-group]').forEach(btn => btn.addEventListener('click', () => {
      this.summaryGroup = btn.dataset.group;
      this.renderPeriodSummary();
    }));

    // Money: donut of the main currency's spending, every category tappable
    const startKey = formatDateKey(range.start);
    const endKey = formatDateKey(range.end);
    const txs = STATE.finance.transactions.filter(tx => tx.date >= startKey && tx.date <= endKey);
    const expenses = txs.filter(tx => tx.type === 'expense' && isOwnMoney(tx));
    const noSpend = p.days.filter(d => this.isNoSpendDay(d.key) && !this.hasExpense(d.key)).length;
    const totals = sumByCurrency(expenses);
    const byCat = {};
    expenses.forEach(tx => {
      const k = `${tx.category}|${txCurrency(tx)}`;
      (byCat[k] = byCat[k] || []).push(tx);
    });
    const cats = Object.keys(byCat).map(k => {
      const [val, cur] = k.split('|');
      return { k, val, cur, info: catInfo(val, 'expense'), txs: byCat[k], total: byCat[k].reduce((s, t) => s + t.amount, 0) };
    }).sort((a, b) => CURRENCY_ORDER.indexOf(a.cur) - CURRENCY_ORDER.indexOf(b.cur) || b.total - a.total);
    const mainCur = CURRENCY_ORDER.find(c => totals[c]) || 'TRY';
    const mainCats = cats.filter(c => c.cur === mainCur);
    const circ = 2 * Math.PI * 40;
    let acc = 0;
    const segs = mainCats.map(c => {
      const frac = c.total / totals[mainCur];
      const seg = `<circle cx="50" cy="50" r="40" fill="none" stroke="${c.info.color}" stroke-width="14" stroke-dasharray="${frac * circ} ${circ}" stroke-dashoffset="${-acc * circ}" transform="rotate(-90 50 50)"/>`;
      acc += frac;
      return seg;
    }).join('');
    const finance = document.getElementById('sum-finance');
    finance.innerHTML = `
      <div class="sum-fin-top">
        <div class="sum-donut">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-2)" stroke-width="14"/>${segs}</svg>
          <div class="sum-ring-center"><b dir="ltr">${formatMoney(totals[mainCur] || 0, 0, mainCur)}</b><span>${escapeHTML(dict.finance_tx_expense)}</span></div>
        </div>
        <div class="sum-stats">
          <div class="sum-stat"><b>${moneyLinesHTML(sumByCurrency(txs.filter(tx => tx.type === 'income' && isOwnMoney(tx))), 0)}</b><span>${escapeHTML(dict.finance_tx_income)}</span></div>
          <div class="sum-stat"><b dir="ltr">${noSpend}</b><span>${escapeHTML(dict.fin_nospend_month)}</span></div>
          ${Object.keys(totals).length > 1 ? `<div class="sum-stat"><b>${moneyLinesHTML(totals, 0)}</b><span>${escapeHTML(dict.finance_tx_expense)}</span></div>` : ''}
        </div>
      </div>
      ${cats.length ? '' : `<p class="empty-state">${escapeHTML(dict.finance_empty)}</p>`}
      ${cats.map(c => {
        const pct = Math.round((c.total / totals[c.cur]) * 100);
        const key = `c:${c.k}`;
        return `<details class="sum-group" data-open="${escapeHTML(key)}"${this.summaryOpen.has(key) ? ' open' : ''}>
          <summary><span class="sum-group-name"><i class="sum-swatch" style="background:${c.info.color}"></i>${escapeHTML(dict[c.info.id] || c.val)} <em>${pct}%</em></span><b dir="ltr">${formatMoney(c.total, 0, c.cur)}</b><svg class="icon sum-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>
          <div class="cat-tx-list">${this.catTxRowsHTML(c.txs)}</div>
        </details>`;
      }).join('')}`;
    this.bindCatTxRows(finance);
  },

  renderAnalytics() {
    if (!this.dom.kpiAvgScore) return; // Guard if not authenticated or DOM not ready
    this.renderPeriodSummary();

    const [year, month] = STATE.selectedMonth.split('-').map(Number);
    const todayKey = formatDateKey(STATE.todayDate);
    const days = CalendarEngine.getDaysInMonth(year, month - 1).filter(d => formatDateKey(d) <= todayKey);
    const N = days.length;

    let totalScoreSum = 0;
    let perfectDaysCount = 0;
    
    // Accumulate individual habit success rates
    const habitSuccessCounts = {};
    const habitTrackedDays = {};
    ROUTINE_KEYS.forEach(key => { habitSuccessCounts[key] = 0; habitTrackedDays[key] = 0; });

    const scoresList = [];

    days.forEach(day => {
      const key = formatDateKey(day);
      const dayData = (STATE.db[key] || {});
      const score = StreakEngine.calculateDailyPercentage(dayData);
      
      totalScoreSum += score;
      scoresList.push(score);

      if (score === 100) {
        perfectDaysCount++;
      }

      trackedKeys(dayData).forEach(key => {
        habitTrackedDays[key]++;
        if (dayData[key] === true) {
          habitSuccessCounts[key]++;
        }
      });
    });

    const averageScore = N > 0 ? Math.round(totalScoreSum / N) : 0;

    // Determine Top Habit and Focus Habit
    let maxPct = -1;
    let minPct = 101;
    let topHabitKey = null;
    let focusHabitKey = null;

    ROUTINE_KEYS.filter(key => habitTrackedDays[key] > 0 && !RETIRED_KEYS[key]).forEach(key => {
      const pct = Math.round((habitSuccessCounts[key] / habitTrackedDays[key]) * 100);
      
      if (pct > maxPct) {
        maxPct = pct;
        topHabitKey = key;
      }
      
      if (pct < minPct) {
        minPct = pct;
        focusHabitKey = key;
      }
    });

    // Populate KPIs
    this.dom.kpiAvgScore.textContent = `${averageScore}%`;
    this.dom.kpiPerfectDays.textContent = `${perfectDaysCount} / ${N}`;
    
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    if (topHabitKey && maxPct > 0) {
      const localizedName = dict[`habit_${topHabitKey}_title`] || HABIT_DISPLAY_NAMES[topHabitKey];
      this.dom.kpiTopHabit.textContent = `${localizedName} (${maxPct}%)`;
    } else {
      this.dom.kpiTopHabit.textContent = dict.kpi_top_none || "None yet";
    }

    if (focusHabitKey && maxPct > 0) {
      const localizedName = dict[`habit_${focusHabitKey}_title`] || HABIT_DISPLAY_NAMES[focusHabitKey];
      this.dom.kpiFocusHabit.textContent = `${localizedName} (${minPct}%)`;
    } else {
      this.dom.kpiFocusHabit.textContent = dict.kpi_focus_none || "None yet";
    }

    // Draw SVG Score Line Chart
    this.renderTrendChart(days, scoresList);

    // Render Habit ranks list (sorted by completion)
    this.renderHabitsRanking(habitSuccessCounts, habitTrackedDays);
  },

  renderTrendChart(days, scores) {
    const container = this.dom.trendChartContainer;
    container.innerHTML = "";

    // Draw at the real container width so text stays readable on phones.
    const W = Math.max(280, container.clientWidth || 600);
    const H = 200;
    const paddingLeft = 40;
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 30;

    const graphWidth = W - paddingLeft - paddingRight;
    const graphHeight = H - paddingTop - paddingBottom;
    const N = days.length;

    // Build points coordinates
    const points = [];
    for (let i = 0; i < N; i++) {
      const score = scores[i] || 0;
      const x = paddingLeft + (N > 1 ? i / (N - 1) : 0.5) * graphWidth;
      const y = paddingTop + graphHeight - (score / 100) * graphHeight;
      points.push({ x, y, score, dayNum: i + 1, key: formatDateKey(days[i]) });
    }

    // Start drawing SVG
    let svgContent = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">

        <!-- Horizontal Grid Lines (100%, 50%, 0%) -->
        <!-- 100% line -->
        <line x1="${paddingLeft}" y1="${paddingTop}" x2="${W - paddingRight}" y2="${paddingTop}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + 4}" class="chart-axis-text" text-anchor="end">100%</text>

        <!-- 50% line -->
        <line x1="${paddingLeft}" y1="${paddingTop + graphHeight/2}" x2="${W - paddingRight}" y2="${paddingTop + graphHeight/2}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + graphHeight/2 + 4}" class="chart-axis-text" text-anchor="end">50%</text>

        <!-- 0% line -->
        <line x1="${paddingLeft}" y1="${paddingTop + graphHeight}" x2="${W - paddingRight}" y2="${paddingTop + graphHeight}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + graphHeight + 4}" class="chart-axis-text" text-anchor="end">0%</text>
    `;

    // Draw area path (shadow)
    if (points.length > 0) {
      let areaD = `M ${points[0].x} ${paddingTop + graphHeight} `;
      points.forEach(p => {
        areaD += `L ${p.x} ${p.y} `;
      });
      areaD += `L ${points[points.length - 1].x} ${paddingTop + graphHeight} Z`;
      svgContent += `<path d="${areaD}" class="chart-path-area" />`;
    }

    // Draw main stroke line path
    if (points.length > 0) {
      let lineD = `M ${points[0].x} ${points[0].y} `;
      for (let i = 1; i < points.length; i++) {
        lineD += `L ${points[i].x} ${points[i].y} `;
      }
      svgContent += `<path d="${lineD}" fill="none" class="chart-path-line" />`;
    }

    // Draw dots for each day
    points.forEach(p => {
      svgContent += `
        <circle cx="${p.x}" cy="${p.y}" r="3.5" class="chart-point" data-date="${p.key}">
          <title>${p.key}: ${p.score}%</title>
        </circle>
      `;
    });

    // Draw X-axis labels (Day 1, Day 10, Day 20, Day 30)
    const step = Math.max(1, Math.ceil(N / 4));
    for (let i = 0; i < N; i += step) {
      const p = points[i];
      if (p) {
        svgContent += `
          <text x="${p.x}" y="${paddingTop + graphHeight + 18}" class="chart-axis-text" text-anchor="middle">${p.dayNum}</text>
        `;
      }
    }
    // Always draw last day if not drawn
    if (N > 1 && (N - 1) % step !== 0) {
      const p = points[N - 1];
      svgContent += `
        <text x="${p.x}" y="${paddingTop + graphHeight + 18}" class="chart-axis-text" text-anchor="middle">${p.dayNum}</text>
      `;
    }

    svgContent += `</svg>`;
    container.innerHTML = svgContent;

    // Attach click triggers to points so clicking a chart dot jumps to that date in the tracker!
    container.querySelectorAll('.chart-point').forEach(dot => {
      dot.addEventListener('click', () => {
        const dateStr = dot.getAttribute('data-date');
        STATE.activeDate = parseDateKey(dateStr);
        this.loadDateData();
        
        this.showTab('today-tab');
      });
    });
  },

  renderHabitsRanking(habitSuccessCounts, trackedDays) {
    const listContainer = this.dom.analyticsHabitList;
    if (!listContainer) return;
    listContainer.innerHTML = "";
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    // Convert to sorted array of objects
    const items = ROUTINE_KEYS.filter(key => trackedDays[key] > 0 && !RETIRED_KEYS[key]).map(key => {
      const completed = habitSuccessCounts[key] || 0;
      const pct = Math.round((completed / trackedDays[key]) * 100);
      const localizedName = dict[`habit_${key}_title`] || HABIT_DISPLAY_NAMES[key];
      return {
        key,
        name: localizedName,
        icon: HABIT_ICONS[key],
        pct
      };
    });

    // Sort from highest completion % to lowest
    items.sort((a, b) => b.pct - a.pct);

    items.forEach(item => {
      const row = document.createElement('div');
      row.className = "habit-rank-row animate-fade-in";

      let rankClass = "rank-high";
      if (item.pct < 50) {
        rankClass = "rank-low";
      } else if (item.pct < 80) {
        rankClass = "rank-med";
      }

      row.innerHTML = `
        <div class="habit-rank-details">
          <span class="item-icon" aria-hidden="true"><svg class="icon"><use href="#${item.icon || 'i-check'}"/></svg></span>
          <span class="habit-rank-name truncate-text" title="${item.name}">${item.name}</span>
        </div>
        <div class="progress-bar-container">
          <div class="progress-bar-fill" style="width: 0%"></div>
        </div>
        <span class="habit-percent ${rankClass}">${item.pct}%</span>
      `;

      listContainer.appendChild(row);

      // Trigger width animation on next frame for a smooth layout slide-in!
      requestAnimationFrame(() => {
        const fill = row.querySelector('.progress-bar-fill');
        if (fill) fill.style.width = `${item.pct}%`;
      });
    });
  },

  // ================= MORNING BRIEFING & LIFE OS HANDLERS =================


  // Verse of the day and the three quick stats on the Today screen.
  renderToday() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const lang = STATE.language;
    document.getElementById('ov-date').textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    document.getElementById('ov-hijri').textContent = CalendarEngine.getHijriString(STATE.activeDate);
    TakbirGoal.render();
    this.renderNowDhikr();
    const verse = dailyItem(typeof DAILY_VERSES !== 'undefined' ? DAILY_VERSES : null, STATE.activeDate);
    if (verse) {
      document.getElementById('ayah-arabic').textContent = verse.arabic;
      const translation = document.getElementById('ayah-translation');
      translation.textContent = lang === 'tr' ? verse.tr : verse.en;
      translation.hidden = lang === 'ar'; // Arabic readers get the tafsir below instead
      document.getElementById('ayah-source').textContent = verse[`source_${lang}`] || verse.source_en;
      const tafsir = document.getElementById('ayah-tafsir');
      tafsir.textContent = verse.tafsir;
      // Long tafsir: a few lines first, the rest on request
      tafsir.classList.add('is-clamped');
      const more = document.getElementById('tafsir-more');
      more.textContent = dict.read_more;
      requestAnimationFrame(() => { more.hidden = tafsir.scrollHeight <= tafsir.clientHeight + 4; });
    }
    const hadith = dailyItem(typeof DAILY_HADITHS !== 'undefined' ? DAILY_HADITHS : null, STATE.activeDate);
    if (hadith) {
      const text = document.getElementById('hadith-text');
      const arabicOnly = lang === 'ar';
      text.textContent = arabicOnly ? hadith.ar : hadith[lang] || hadith.en;
      text.classList.toggle('is-arabic', arabicOnly);
      text.setAttribute('lang', arabicOnly ? 'ar' : lang);
      text.setAttribute('dir', arabicOnly ? 'rtl' : 'auto');
      document.getElementById('hadith-original').hidden = arabicOnly;
      document.getElementById('hadith-arabic').textContent = hadith.ar;
      document.getElementById('hadith-source').textContent = dict.hadith_source
        .replace('{no}', hadith.no).replace('{source}', hadith[`source_${lang}`] || hadith.source_en);
    }

    const yesterday = new Date(STATE.todayDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const yesterdayData = STATE.db[yesterdayKey];
    document.getElementById('brief-yesterday-score').textContent =
      yesterdayData ? `${StreakEngine.calculateDailyPercentage(yesterdayData)}%` : '–';

    const spent = sumByCurrency(STATE.finance.transactions.filter(tx => tx.date === yesterdayKey && tx.type === 'expense' && isOwnMoney(tx)));
    document.getElementById('brief-yesterday-spending').textContent = formatTotals(spent, 0);

    const todayKey = formatDateKey(STATE.todayDate);
    document.getElementById('brief-today-events').textContent = STATE.calendar.filter(e => e.date === todayKey).length;
    this.renderTodayAgenda();
    this.renderMonthSummary();
    this.renderWeeklyReview();
    this.renderLastJournal();
  },

  // Modules tab: a launcher of large cards; a module opens only when picked, with a way back.
  renderModule() {
    const mod = ['azkar', 'sport', 'mosques', 'explore', 'countries', 'atlas'].includes(this.activeModule) ? this.activeModule : null;
    this.syncAtlasLayout();
    if (mod !== 'sport') Sport.stopTimer();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('mod-home').hidden = !!mod;
    document.getElementById('mod-bar').hidden = !mod;
    document.querySelectorAll('.mod-pane').forEach(p => { p.hidden = p.dataset.module !== mod; });
    if (!mod) {
      document.getElementById('mod-peek-sport').textContent = Sport.peek();
      document.getElementById('mod-peek-mosques').textContent = Mosques.countText();
      // Progress says so when a reward is waiting to be taken
      const store = Rewards.read();
      const ready = Rewards.status(Rewards.progress()).filter(r => r.earned && !store.claimed[r.id]).length;
      document.getElementById('mod-peek-progress').textContent = ready ? dict.mod_rewards_ready.replace('{n}', ready) : dict.mod_progress_desc;
      return;
    }
    document.getElementById('mod-title').textContent = dict[`mod_${mod}`];
    document.getElementById('mod-back-label').textContent = dict[this.moduleParent() ? 'mod_explore'
      : { 'today-tab': 'nav_routines', 'overview-tab': 'nav_overview' }[this.moduleFrom] || 'nav_modules'];
    if (mod === 'sport') { Sport.selectedWd = null; Sport.render(); }
    else if (mod === 'azkar') Azkar.render();
    else if (mod === 'mosques') Mosques.render();
    else if (mod === 'explore') {
      const c = typeof DAILY_COUNTRIES !== 'undefined' && DAILY_COUNTRIES[countryDay(new Date()) % DAILY_COUNTRIES.length];
      if (c) {
        document.getElementById('mod-peek-flag').src = `https://flagcdn.com/${c.cc.toLowerCase()}.svg`;
        document.getElementById('mod-peek-country').textContent = c.name[STATE.language] || c.name.en;
      }
    }
    else if (mod === 'atlas') this.renderAtlas();
    else this.renderCountry();
  },

  // Islamic atlas: the /2050/ page in a frame. It is not part of the offline shell, so without a
  // connection there is only a notice; the "back to the modules" label follows the app's language.
  renderAtlas() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const frame = document.getElementById('atlas-frame');
    const loaded = !!frame.getAttribute('src');
    document.getElementById('atlas-offline').hidden = loaded || navigator.onLine;
    if (loaded) frame.contentWindow.postMessage({ type: 'atlas-2050:label', label: dict.mod_explore }, location.origin);
    else if (navigator.onLine) frame.src = '../2050/?embed=1&back=' + encodeURIComponent(dict.mod_explore);
  },

  // The atlas fills everything outside the navigation; every other page keeps the padded layout
  syncAtlasLayout() {
    const open = this.activeModule === 'atlas' && document.getElementById('modules-tab').classList.contains('active-pane');
    document.body.classList.toggle('atlas-open', open);
  },

  openModule(mod) {
    this.activeModule = mod;
    this.renderModule();
    window.scrollTo(0, 0);
  },

  // Opened from a routine or the home page: the way back leads there, not to the launcher
  openModuleFrom(tab, mod) {
    this.activeModule = mod;
    this.moduleFrom = tab;
    this.showTab('modules-tab');
  },
  moduleParent() { return ['countries', 'atlas'].includes(this.activeModule) ? 'explore' : null; },
  closeModule() {
    const from = this.moduleFrom;
    if (!from) { this.openModule(this.moduleParent()); return; }
    this.activeModule = null;
    this.moduleFrom = null;
    this.showTab(from);
  },

  setProgressView(view) {
    document.querySelectorAll('#progress-views button').forEach(b => {
      b.classList.toggle('active', b.dataset.view === view);
      b.setAttribute('aria-pressed', b.dataset.view === view);
    });
    document.querySelectorAll('.progress-pane').forEach(p => { p.hidden = p.dataset.view !== view; });
    document.getElementById('progress-month').hidden = view !== 'stats';
    if (view === 'summary') this.renderPeriodSummary();
    else if (view === 'rewards') Rewards.render();
  },

  // Home page: one line for the dhikr of this hour, gone once its routine is ticked
  renderNowDhikr() {
    const id = Azkar.now(new Date().getHours(), StorageManager.getDayState(formatDateKey(STATE.todayDate)));
    const btn = document.getElementById('now-dhikr');
    btn.hidden = !id;
    if (!id) return;
    btn.dataset.cat = id;
    document.getElementById('now-dhikr-text').textContent = (TRANSLATIONS[STATE.language] || TRANSLATIONS.en)[`azk_now_${id}`];
    document.getElementById('now-dhikr-icon').setAttribute('href', id === 'morning' ? '#i-h-sunrise' : '#i-h-moon');
  },

  setupModules() {
    document.querySelectorAll('[data-open-module]').forEach(b => b.addEventListener('click', () => this.openModule(b.dataset.openModule)));
    document.getElementById('mod-back').addEventListener('click', () => this.closeModule());
    document.getElementById('progress-views').addEventListener('click', e => { if (e.target.dataset.view) this.setProgressView(e.target.dataset.view); });
    document.getElementById('now-dhikr').addEventListener('click', e => Azkar.openAt(e.currentTarget.dataset.cat, 'overview-tab'));
    // A tap on these routines opens the module where they are done; their check box still ticks by hand
    const opens = {
      daily_hifz: () => Tesbit.open(),
      quran_devotion: () => Tesbit.open(),
      morning_dhikr: () => Azkar.openAt('morning', 'today-tab'),
      evening_dhikr: () => Azkar.openAt('evening', 'today-tab'),
      physical_training: () => this.openModuleFrom('today-tab', 'sport')
    };
    Object.entries(opens).forEach(([routine, open]) => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      row.classList.add('has-sheet');
      row.addEventListener('click', e => {
        if (e.target.closest('input, .check')) return;
        e.preventDefault();
        open();
      });
    });
    // The atlas draws the way back in its own bar and reports the click
    document.getElementById('atlas-offline-back').addEventListener('click', () => this.closeModule());
    window.addEventListener('message', (e) => {
      const frame = document.getElementById('atlas-frame');
      if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.type === 'atlas-2050:back') this.closeModule();
    });
    window.addEventListener('online', () => { if (this.activeModule === 'atlas') this.renderAtlas(); });
    this.countryOffset = 0;
    document.getElementById('country-prev').addEventListener('click', () => { this.countryOffset--; this.renderCountry(); });
    document.getElementById('country-next').addEventListener('click', () => {
      if (this.countryOffset < 0) { this.countryOffset++; this.renderCountry(); }
    });
  },

  // Countries: one country a day, browsable backwards. The facts ship in countries.js (Wikidata,
  // World Bank, UN); leaders, exchange rates and the Wikipedia summary are fetched and kept for the day.
  renderCountry() {
    const nameEl = document.getElementById('country-name');
    if (!nameEl || typeof DAILY_COUNTRIES === 'undefined') return;
    const day = new Date();
    day.setDate(day.getDate() + (this.countryOffset || 0));
    const c = DAILY_COUNTRIES[countryDay(day) % DAILY_COUNTRIES.length];
    const lang = STATE.language;
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    const loc = appLocale();
    const pick = (o) => (o && (o[lang] || o.en)) || '';
    const name = pick(c.name);

    document.getElementById('country-day').textContent = this.countryOffset
      ? day.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })
      : dict.country_today;
    document.getElementById('country-next').disabled = (this.countryOffset || 0) >= 0;
    document.getElementById('country-prev').disabled = countryDay(day) === 0;

    const flag = document.getElementById('country-flag');
    flag.src = `https://flagcdn.com/${c.cc.toLowerCase()}.svg`;
    flag.alt = dict.country_flag_alt.replace('{name}', name);
    nameEl.textContent = name;
    const native = document.getElementById('country-native');
    native.textContent = lang === 'ar' ? '' : c.name.ar;
    native.hidden = lang === 'ar';

    // Size next to Türkiye, the easiest way to picture it
    const compare = document.getElementById('country-compare');
    const TR_AREA = 783562;
    let cmp = '';
    if (c.cc !== 'TR' && c.area) {
      const ratio = c.area / TR_AREA;
      if (ratio >= 1.15) cmp = dict.country_bigger.replace('{n}', ratio >= 10 ? Math.round(ratio) : ratio.toLocaleString(loc, { maximumFractionDigits: 1 }));
      else if (ratio < 0.5) {
        const times = 1 / ratio;
        cmp = dict.country_smaller.replace('{n}', times >= 10 ? Math.round(times).toLocaleString(loc) : times.toLocaleString(loc, { maximumFractionDigits: 1 }));
      } else if (ratio <= 0.87) cmp = dict.country_fraction.replace('{n}', ratio.toLocaleString(loc, { maximumFractionDigits: 1 }));
      else cmp = dict.country_same;
    }
    compare.textContent = cmp;
    compare.hidden = !cmp;

    // Facts: [label, value html, numbers only (kept left to right in Arabic)]
    const num = (n, digits = 0) => n.toLocaleString(loc, { maximumFractionDigits: digits });
    const year = (y) => (y ? ` <small>(${escapeHTML(String(y))})</small>` : '');
    const stat = (s, fmt) => (s ? `${fmt(s.v)}${year(s.y)}` : '–');
    const ageText = (v) => escapeHTML(dict.country_years.replace('{n}', num(v, 1)));
    let currency = c.currencies.join(', ');
    try {
      const names = new Intl.DisplayNames([loc], { type: 'currency' });
      currency = c.currencies.map(code => `${names.of(code)} (${code})`).join(', ');
    } catch (e) { /* codes only */ }
    const dl = (id, rows) => {
      document.getElementById(id).innerHTML = rows.map(([k, v, ltr, wide]) =>
        `<div class="country-fact${wide ? ' country-fact--wide' : ''}"><dt>${escapeHTML(k)}</dt><dd${ltr ? ' dir="ltr"' : ''}>${v}</dd></div>`).join('');
    };
    dl('country-facts', [
      [dict.country_capital, escapeHTML(pick(c.capital))],
      [dict.country_founded, escapeHTML(this.foundedText(c.founded, dict, loc))],
      [dict.country_population, `${num(c.population)}${year(c.popYear)}`, true],
      [dict.country_area, `${num(c.area)} km²`, true],
      [dict.country_density, `${num(Math.round(c.population / Math.max(c.area, 1)))} / km²`, true],
      [dict.country_continent, escapeHTML(c.continents.map(pick).join(', '))],
      [dict.country_languages, escapeHTML(c.languages.map(pick).join(', ') || '–')],
      [dict.country_currency, escapeHTML(currency || '–')],
      [dict.country_coast, escapeHTML(c.landlocked ? dict.country_coast_no : dict.country_coast_yes)],
      [dict.country_spoken, escapeHTML(this.spokenText(c, pick) || '–'), false, true]
    ]);
    const s = c.stats || {};
    dl('country-people', [
      [dict.country_median_age, stat(s.medianAge, ageText)],
      [dict.country_life_exp, stat(s.lifeExp, ageText)],
      [dict.country_marriage_m, stat(s.marriageM, ageText)],
      [dict.country_marriage_f, stat(s.marriageF, ageText)]
    ]);
    document.getElementById('country-gdp').innerHTML = s.gdpPc
      ? `<span dir="ltr">${escapeHTML(s.gdpPc.v.toLocaleString(loc, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }))}</span>${year(s.gdpPc.y)}`
      : '–';

    this.renderCountryBars(c, dict, loc);
    this.renderCountryWars(c, pick, dict);
    this.renderCountryMap(c, name, dict, pick);
    this.loadCountryRates(c, dict, loc);
    this.loadCountryLeaders(c, lang, dict);

    const title = pick(c.wiki);
    document.getElementById('country-wiki').href = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    this.loadCountrySummary(c.cc, lang, title);
  },

  // "29 October 1923", "1523" or "900", from a Wikidata date and its precision (11 day, 10 month, 9 year)
  foundedText(f, dict, loc) {
    if (!f) return '–';
    const m = f.d.match(/^(-?)(\d+)-(\d\d)-(\d\d)/);
    if (!m) return '–';
    const year = Number(m[2]);
    if (m[1]) return dict.country_bc.replace('{y}', year);
    if (f.p >= 10 && year >= 1000) {
      const date = new Date(Date.UTC(year, Number(m[3]) - 1, Number(m[4]) || 1));
      return date.toLocaleDateString(loc, f.p >= 11 ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    return f.p === 8 ? dict.country_decade.replace('{y}', year) : String(year);
  },

  // Languages spoken besides the official ones
  spokenText(c, pick) {
    const official = new Set(c.languages.map(l => l.en));
    return (c.spoken || []).filter(l => !official.has(l.en)).slice(0, 5).map(pick).join(', ');
  },

  // Work by sector (World Bank) and religion (Pew Research) as labelled bars
  renderCountryBars(c, dict, loc) {
    const pct = (v) => `${v < 1 ? '<1' : v.toLocaleString(loc, { maximumFractionDigits: v < 10 ? 1 : 0 })}%`;
    const bars = (rows) => rows.map(([label, v, color]) => `<div class="cbar" style="--bar:${color}">
        <span class="cbar-label">${escapeHTML(label)}</span><span class="cbar-value" dir="ltr">${pct(v)}</span>
        <span class="cbar-track"><i style="width:${Math.max(Math.min(v, 100), 1)}%"></i></span></div>`).join('');
    const s = c.stats || {};
    const work = [['country_jobs_srv', s.jobsSrv, '#0891a8'], ['country_jobs_ind', s.jobsInd, '#6366f1'], ['country_jobs_agr', s.jobsAgr, '#16a34a']]
      .filter(([, v]) => v).map(([k, v, color]) => [dict[k], v.v, color]).sort((a, b) => b[1] - a[1]);
    const workYear = (s.jobsSrv || s.jobsAgr || {}).y;
    document.getElementById('country-work').innerHTML = work.length
      ? `${bars(work)}${s.unemployment ? `<div class="country-fact cbar-extra"><dt>${escapeHTML(dict.country_unemployment)}</dt><dd><span dir="ltr">${pct(s.unemployment.v)}</span> <small>(${escapeHTML(String(s.unemployment.y))})</small></dd></div>` : ''}
         ${workYear ? `<small class="country-muted">${escapeHTML(dict.country_year_of.replace('{y}', workYear))}</small>` : ''}`
      : `<p class="country-muted">–</p>`;

    const r = c.religion;
    const COLORS = { mus: '#0e9f6e', chr: '#6366f1', una: '#94a3b8', hin: '#f59e0b', bud: '#d97706', jew: '#3b82f6', oth: '#a855f7' };
    const rel = r ? Object.keys(COLORS).filter(k => r[k] >= 0.1).map(k => [dict[`rel_${k}`], r[k], COLORS[k]]).sort((a, b) => b[1] - a[1]) : [];
    document.getElementById('country-religion').innerHTML = rel.length ? bars(rel) : `<p class="country-muted">–</p>`;
    document.getElementById('country-religion-note').textContent = r ? dict.country_religion_note.replace('{y}', r.y) : '';
  },

  renderCountryWars(c, pick, dict) {
    const box = document.getElementById('country-wars');
    const wars = (c.wars || []).filter(w => pick(w.n)).sort((a, b) => (a.s || 0) - (b.s || 0));
    box.innerHTML = wars.length ? `<h3>${escapeHTML(dict.country_wars)}</h3><ul>${wars.map(w => {
      const years = w.s ? (w.e && w.e !== w.s ? `${w.s}–${w.e}` : String(w.s)) : '';
      return `<li><span>${escapeHTML(pick(w.n))}</span>${years ? `<span class="leader-years" dir="ltr">${years}</span>` : ''}</li>`;
    }).join('')}</ul>` : '';
  },

  // Leaflet and the border outlines are only downloaded the first time the map is shown
  loadMapKit() {
    if (this._mapKit) return this._mapKit;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'vendor/leaflet/leaflet.css';
    document.head.appendChild(css);
    const script = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/leaflet/leaflet.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    const borders = fetch('borders.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
    this._mapKit = Promise.all([script, borders]).then(([, b]) => { this._borders = b; });
    this._mapKit.catch(() => { this._mapKit = null; }); // try again next time
    return this._mapKit;
  },

  // Map: OpenStreetMap tiles, the country's border drawn on top and its capital pinned
  async renderCountryMap(c, name, dict, pick) {
    const el = document.getElementById('country-map');
    el.setAttribute('aria-label', dict.country_map_title.replace('{name}', name));
    document.getElementById('country-gmaps').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name.en)}`;
    const key = `${c.cc}:${STATE.language}`;
    this._mapWant = key;
    try { await this.loadMapKit(); } catch (e) { return; }
    if (this._mapWant !== key || typeof L === 'undefined') return;
    if (!this._map) {
      this._map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: 0.25 });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Natural Earth'
      }).addTo(this._map);
      this._map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      this._mapLayer = L.layerGroup().addTo(this._map);
    }
    this._map.invalidateSize();
    if (this._mapShown === key) return;
    this._mapShown = key;
    this._mapLayer.clearLayers();

    const polys = this._borders && this._borders[c.cc];
    // Countries across the 180° line (Russia, Fiji…) are drawn east of it so they stay in one piece
    let shift = false;
    if (polys) {
      const lons = polys.flat(2).map(p => p[0]);
      shift = Math.max(...lons) - Math.min(...lons) > 180;
    }
    const lon = (x) => (shift && x < 0 ? x + 360 : x);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0891a8';
    let bounds = null;
    if (polys) {
      const shape = L.polygon(polys.map(poly => poly.map(ring => ring.map(([x, y]) => [y, lon(x)]))),
        { color: accent, weight: 2, fillColor: accent, fillOpacity: 0.14, interactive: false }).addTo(this._mapLayer);
      bounds = shape.getBounds();
    }
    if (c.capLat !== null && c.capLat !== undefined) {
      const capital = L.circleMarker([c.capLat, lon(c.capLon)], { radius: 6, color: '#fff', weight: 2, fillColor: '#e11d48', fillOpacity: 1 })
        .addTo(this._mapLayer);
      capital.bindTooltip(`★ ${pick(c.capital)}`, { permanent: true, direction: 'top', offset: [0, -6], className: 'cap-tip' });
      if (!bounds) bounds = L.latLng(c.capLat, lon(c.capLon)).toBounds(300000);
    }
    if (!bounds && c.lat !== null) bounds = L.latLng(c.lat, c.lon).toBounds(300000);
    if (bounds) this._map.fitBounds(bounds, { padding: [18, 18], maxZoom: 9 });
  },

  todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  },

  // Daily reference rates against the dollar (same open source the market card falls back to)
  async loadCountryRates(c, dict, loc) {
    const box = document.getElementById('country-fx');
    const codes = c.currencies.filter(code => code !== 'USD');
    const fmt = (n) => n.toLocaleString(loc, n >= 100 ? { maximumFractionDigits: 0 } : n >= 1 ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 3 });
    const show = (rates) => {
      const rows = [];
      const list = codes.length ? codes : ['USD'];
      list.forEach(code => {
        const perUsd = code === 'USD' ? 1 : rates[code.toLowerCase()];
        if (!(perUsd > 0)) return;
        if (code !== 'USD') {
          rows.push(`<div class="fx-row"><span dir="ltr">1 USD = <b>${fmt(perUsd)}</b> ${code}</span></div>`);
          rows.push(`<div class="fx-row"><span dir="ltr">1 ${code} = <b>${fmt(1 / perUsd)}</b> USD</span></div>`);
        }
        if (code !== 'TRY' && rates.try > 0) rows.push(`<div class="fx-row"><span dir="ltr">1 ${code} = <b>${fmt(rates.try / perUsd)}</b> TRY</span></div>`);
      });
      box.innerHTML = rows.length ? rows.join('') : `<p class="country-muted">${escapeHTML(dict.country_fx_none)}</p>`;
    };
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem('hrt_fx_usd')); } catch (e) { cache = null; }
    if (cache && cache.d === this.todayStamp() && cache.rates) return show(cache.rates);
    box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_loading)}</p>`;
    const key = c.cc;
    this._fxKey = key;
    try {
      const j = await MarketRates.fetchJSON('https://latest.currency-api.pages.dev/v1/currencies/usd.min.json');
      if (!j.usd) throw new Error('no rates');
      try { localStorage.setItem('hrt_fx_usd', JSON.stringify({ d: this.todayStamp(), rates: j.usd })); } catch (e) { /* storage full */ }
      if (this._fxKey === key) show(j.usd);
    } catch (e) {
      if (cache && cache.rates) show(cache.rates); // yesterday's rates beat none
      else if (this._fxKey === key) box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_offline)}</p>`;
    }
  },

  // Heads of state and government, current and previous, straight from Wikidata
  async loadCountryLeaders(c, lang, dict) {
    const box = document.getElementById('country-leaders');
    const key = c.qid;
    this._leadersKey = key;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('hrt_country_leaders')) || {}; } catch (e) { cache = {}; }
    if (cache[key] && cache[key].d === this.todayStamp()) return this.renderLeaders(cache[key].rows, lang, dict);
    box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_loading)}</p>`;
    const q = `SELECT ?st ?kind ?p ?start ?end ?rank ?img ?tr ?en ?ar WHERE {
      { wd:${key} p:P35 ?st . ?st ps:P35 ?p ; wikibase:rank ?rank . BIND("hos" AS ?kind)
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } }
      UNION { wd:${key} p:P6 ?st . ?st ps:P6 ?p ; wikibase:rank ?rank . BIND("hog" AS ?kind)
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } }
      UNION { wd:${key} wdt:P1906 ?p . BIND("hosOffice" AS ?kind) }
      UNION { wd:${key} wdt:P1313 ?p . BIND("hogOffice" AS ?kind) }
      OPTIONAL { ?p wdt:P18 ?img }
      OPTIONAL { ?p rdfs:label ?tr FILTER(lang(?tr) = "tr") }
      OPTIONAL { ?p rdfs:label ?en FILTER(lang(?en) = "en") }
      OPTIONAL { ?p rdfs:label ?ar FILTER(lang(?ar) = "ar") }
    }`;
    try {
      const j = await MarketRates.fetchJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q));
      const v = (b, k) => (b[k] ? b[k].value : '');
      const seen = new Set();
      const rows = [];
      for (const b of j.results.bindings) {
        const id = (v(b, 'st') || v(b, 'kind')) + v(b, 'p');
        if (seen.has(id) || /DeprecatedRank$/.test(v(b, 'rank'))) continue;
        seen.add(id);
        rows.push({
          k: v(b, 'kind'), p: v(b, 'p').split('/').pop(),
          s: v(b, 'start').slice(0, 10), e: v(b, 'end').slice(0, 10),
          pref: /PreferredRank$/.test(v(b, 'rank')),
          img: v(b, 'img').replace(/^http:/, 'https:'),
          n: { tr: v(b, 'tr'), en: v(b, 'en'), ar: v(b, 'ar') }
        });
      }
      Object.keys(cache).forEach(k => { if (cache[k].d !== this.todayStamp()) delete cache[k]; });
      cache[key] = { d: this.todayStamp(), rows };
      try { localStorage.setItem('hrt_country_leaders', JSON.stringify(cache)); } catch (e) { /* storage full */ }
      if (this._leadersKey === key) this.renderLeaders(rows, lang, dict);
    } catch (e) {
      if (this._leadersKey === key) box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_offline)}</p>`;
    }
  },

  renderLeaders(rows, lang, dict) {
    const box = document.getElementById('country-leaders');
    const label = (r) => r.n[lang] || r.n.en || r.n.tr || r.n.ar || '';
    const yr = (d) => (d ? String(Number(d.slice(0, 4))) : '');
    const office = (k) => { const r = rows.find(x => x.k === k); return r ? label(r) : ''; };
    const current = (k) => {
      let list = rows.filter(r => r.k === k && !r.e && label(r));
      if (list.some(r => r.pref)) list = list.filter(r => r.pref);
      return list.sort((a, b) => b.s.localeCompare(a.s)).slice(0, 2);
    };
    // Ended terms, most recent first, one line per person
    const previous = (k) => {
      const out = [];
      rows.filter(r => r.k === k && r.e && label(r)).sort((a, b) => b.e.localeCompare(a.e)).forEach(r => {
        if (!out.some(o => o.p === r.p)) out.push(r);
      });
      return out.slice(0, 8);
    };
    const hos = current('hos');
    const hog = current('hog');
    const person = (r, role, off) => {
      const initials = label(r).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
      const photo = r.img
        ? `<img class="leader-photo" src="${escapeHTML(r.img)}?width=120" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : `<span class="leader-photo leader-photo--none" aria-hidden="true">${escapeHTML(initials)}</span>`;
      return `<div class="leader">${photo}<div class="leader-text">
        <small>${escapeHTML(role)}${off ? ` · ${escapeHTML(off)}` : ''}</small>
        <strong>${escapeHTML(label(r))}</strong>
        ${r.s ? `<span>${escapeHTML(dict.country_since.replace('{y}', yr(r.s)))}</span>` : ''}
      </div></div>`;
    };
    let now = '';
    const both = hos.length === 1 && hog.length === 1 && hos[0].p === hog[0].p;
    if (both) now = person(hos[0], dict.country_hos_hog, office('hosOffice'));
    else {
      now = hos.map(r => person(r, dict.country_hos, hos.length === 1 ? office('hosOffice') : '')).join('')
        + hog.map(r => person(r, dict.country_hog, hog.length === 1 ? office('hogOffice') : '')).join('');
    }
    const list = (k, title, open) => {
      const items = previous(k);
      if (!items.length) return '';
      return `<details class="leader-history"${open ? ' open' : ''}><summary>${escapeHTML(title)}</summary><ol>
        ${items.map(r => `<li><span>${escapeHTML(label(r))}</span><span class="leader-years" dir="ltr">${r.s ? yr(r.s) : '…'}–${yr(r.e)}</span></li>`).join('')}
      </ol></details>`;
    };
    const html = `${now ? `<div class="leader-now">${now}</div>` : ''}${list('hos', dict.country_prev_hos, true)}${list('hog', dict.country_prev_hog, false)}`;
    box.innerHTML = html || `<p class="country-muted">–</p>`;
  },

  async loadCountrySummary(cc, lang, title) {
    const box = document.getElementById('country-summary');
    const key = `${cc}:${lang}:lead`;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('hrt_country_cache')) || {}; } catch (e) { cache = {}; }
    const show = (text) => {
      box.textContent = text || '';
      box.hidden = !text;
    };
    if (cache[key]) return show(cache[key]);
    show('');
    this._countryKey = key;
    try {
      const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
      if (!res.ok) return;
      const data = await res.json();
      // The article's lead paragraph, capped at six sentences
      const text = (data.extract || '').split(/(?<=[.!?。])\s+/).slice(0, 6).join(' ');
      if (this._countryKey !== key) return; // moved to another day meanwhile
      show(text);
      Object.keys(cache).slice(0, -6).forEach(k => delete cache[k]); // keep a handful
      cache[key] = text;
      try { localStorage.setItem('hrt_country_cache', JSON.stringify(cache)); } catch (e) { /* storage full */ }
    } catch (e) { /* offline: the facts are enough */ }
  },


  setupJournalTab() {
    const box = id => document.getElementById(id);
    const inputs = { good: box('journal-good-input'), bad: box('journal-bad-input'), content: this.dom.journalContentInput };
    // The entry saves itself a moment after typing stops, for the date it was typed on.
    let timer = null;
    let pendingKey = null;
    const save = () => {
      clearTimeout(timer);
      timer = null;
      const dateKey = pendingKey;
      pendingKey = null;
      const picked = document.querySelector('#journal-score .active');
      const entry = { score: picked ? Number(picked.dataset.score) : 0, good: inputs.good.value, bad: inputs.bad.value, content: inputs.content.value };
      if (!dateKey || !(entry.score || (entry.good + entry.bad + entry.content).trim())) return;
      if (!STATE.journal[dateKey]) setTimeout(() => Reminders.reschedule(false).catch(() => {})); // written: no reminder tonight
      STATE.journal[dateKey] = { ...STATE.journal[dateKey], ...entry, updatedAt: new Date().toISOString() };
      StorageManager.saveJournal();
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      this.dom.journalStatus.textContent = dict.journal_saved;
      this.dom.journalDeleteBtn.hidden = false;
      this.renderJournalList();
      this.renderLastJournal();
      this.markJournalSides();
    };
    const queue = (delay) => {
      pendingKey = pendingKey || this.dom.journalDateInput.value;
      this.dom.journalStatus.textContent = '';
      clearTimeout(timer);
      timer = setTimeout(save, delay);
    };
    this.flushJournal = () => { if (timer) save(); };
    Object.values(inputs).forEach(el => {
      el.addEventListener('input', () => queue(800));
      el.addEventListener('blur', () => this.flushJournal());
    });
    window.addEventListener('pagehide', () => this.flushJournal());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushJournal(); });

    // The same number again takes the score back
    box('journal-score').addEventListener('click', e => {
      if (!e.target.dataset.score) return;
      this.setJournalScore(e.target.classList.contains('active') ? 0 : Number(e.target.dataset.score));
      queue(0);
    });
    box('journal-sides').addEventListener('click', e => { if (e.target.dataset.side) this.setJournalSide(e.target.dataset.side); });

    // Picking another date loads that day's entry
    this.dom.journalDateInput.addEventListener('change', () => {
      this.flushJournal();
      if (!this.dom.journalDateInput.value) return;
      STATE.activeDate = parseDateKey(this.dom.journalDateInput.value);
      this.loadDateData();
      this.renderJournal();
    });

    // Back to today's page
    this.dom.journalNewBtn.addEventListener('click', () => {
      this.flushJournal();
      STATE.activeDate = new Date(STATE.todayDate);
      this.loadDateData();
      this.renderJournal();
    });

    // Handle delete button
    if (this.dom.journalDeleteBtn) {
      this.dom.journalDeleteBtn.addEventListener('click', () => {
        const dateKey = this.dom.journalDateInput.value;
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        if (STATE.journal[dateKey] && confirm(dict.journal_delete_confirm)) {
          clearTimeout(timer);
          timer = null;
          pendingKey = null;
          delete STATE.journal[dateKey];
          StorageManager.saveJournal();
          AudioFeedback.playSuccess();
          this.renderJournal();
          this.renderLastJournal();
        }
      });
    }

    if (this.dom.journalForm) this.dom.journalForm.addEventListener('submit', (e) => { e.preventDefault(); this.flushJournal(); });
  },

  renderJournal() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeDateKey = formatDateKey(STATE.activeDate);
    this.dom.journalDateInput.value = activeDateKey;
    this.dom.journalStatus.textContent = '';

    const entry = STATE.journal[activeDateKey] || {};
    this.dom.journalContentInput.value = entry.content || '';
    document.getElementById('journal-good-input').value = entry.good || '';
    document.getElementById('journal-bad-input').value = entry.bad || '';
    this.dom.journalDeleteBtn.hidden = !STATE.journal[activeDateKey];
    this.setJournalScore(entry.score || 0);
    this.setJournalSide('good');
    this.renderJournalList();
  },

  setJournalScore(n) {
    document.querySelectorAll('#journal-score button').forEach(b => {
      const on = Number(b.dataset.score) === n;
      b.classList.toggle('active', on);
      b.classList.toggle('is-under', Number(b.dataset.score) < n);
      b.setAttribute('aria-pressed', on);
    });
  },

  setJournalSide(side) {
    document.querySelectorAll('#journal-sides button').forEach(b => {
      b.classList.toggle('active', b.dataset.side === side);
      document.getElementById(`journal-${b.dataset.side}-input`).hidden = b.dataset.side !== side;
    });
    this.markJournalSides();
  },

  // A dot on the side that has something written, so the hidden one is not forgotten
  markJournalSides() {
    document.querySelectorAll('#journal-sides button').forEach(b => {
      b.classList.toggle('is-filled', !!document.getElementById(`journal-${b.dataset.side}-input`).value.trim());
    });
  },

  renderJournalList() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeDateKey = formatDateKey(STATE.activeDate);
    const list = this.dom.journalHistoryList;
    list.innerHTML = '';
    const sortedKeys = Object.keys(STATE.journal).sort().reverse();
    if (sortedKeys.length === 0) {
      list.innerHTML = `<div class="empty-state">${dict.journal_empty}</div>`;
      return;
    }

    sortedKeys.forEach(k => {
      const item = STATE.journal[k];
      const content = journalText(item);
      const mark = journalMark(item, dict);
      const tags = (item.tags || '').split(',').map(t => t.trim()).filter(Boolean);
      const tagsHtml = tags.map(t => `<span class="journal-item-tag">${escapeHTML(t)}</span>`).join('');

      const row = document.createElement('div');
      row.className = `journal-list-item ${k === activeDateKey ? 'active' : ''}`;
      row.setAttribute('data-mood-type', mark.type);
      row.innerHTML = `
        <div class="item-header">
          <span>${parseDateKey(k).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <span class="mood-word" data-mood-type="${mark.type}" dir="auto">${mark.label}</span>
        </div>
        <h4>${escapeHTML(content.substring(0, 60))}${content.length > 60 ? '…' : ''}</h4>
        ${tagsHtml ? `<div class="item-tags-container">${tagsHtml}</div>` : ''}
      `;
      row.addEventListener('click', () => {
        this.flushJournal();
        STATE.activeDate = parseDateKey(k);
        this.loadDateData();
        this.renderJournal();
      });
      list.appendChild(row);
    });
  },

  setupFinanceTab() {
    // 1. Tab switches
    const tabButtons = document.querySelectorAll('.fin-subtab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        tabButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        STATE.financeActiveSubTab = btn.getAttribute('data-subtab');
        
        // Hide/show views
        document.querySelectorAll('.finflow-view-pane').forEach(p => p.classList.remove('active'));
        const activePane = document.getElementById(`fin-view-${STATE.financeActiveSubTab}`);
        if (activePane) activePane.classList.add('active');
        
        this.renderFinance();
      });
    });

    // 2. Month controls
    const prevBtn = document.getElementById('fin-prev-month');
    const nextBtn = document.getElementById('fin-next-month');
    
    if (prevBtn && nextBtn) {
      const shiftMonth = (direction) => {
        if (!STATE.financeActiveMonth) {
          STATE.financeActiveMonth = formatDateKey(STATE.activeDate).substring(0, 7);
        }
        let [year, month] = STATE.financeActiveMonth.split('-').map(Number);
        month += direction;
        if (month === 0) {
          month = 12;
          year -= 1;
        } else if (month === 13) {
          month = 1;
          year += 1;
        }
        STATE.financeActiveMonth = `${year}-${String(month).padStart(2, '0')}`;
        this.renderFinance();
      };
      
      prevBtn.addEventListener('click', () => shiftMonth(-1));
      nextBtn.addEventListener('click', () => shiftMonth(1));
    }

    // 3. Add Transaction Modal Controls
    const addTrigger = document.getElementById('fin-add-tx-trigger');
    const modal = document.getElementById('fin-tx-modal');
    const modalClose = document.getElementById('fin-modal-close');
    const modalCancel = document.getElementById('fin-modal-cancel-btn');
    
    if (addTrigger && modal) {
      addTrigger.addEventListener('click', () => {
        // Reset and prefill modal fields
        const dateInput = document.getElementById('fin-date-input');
        if (dateInput) dateInput.value = formatDateKey(new Date());
        
        // Populate category grid for default type (expense)
        STATE.financeSelectedTxType = 'expense';
        STATE.financeSelectedCategory = '';
        
        const typeBtns = modal.querySelectorAll('.fin-modal-type-switcher .type-btn');
        typeBtns.forEach(b => {
          if (b.getAttribute('data-type') === 'expense') b.classList.add('active');
          else b.classList.remove('active');
        });
        
        document.getElementById('fin-target-account-group').classList.add('hidden');
        document.getElementById('fin-modal-category-group').classList.remove('hidden');
        document.querySelector('#fin-modal-source-account-group label').setAttribute('data-i18n', 'finance_account');
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        document.querySelector('#fin-modal-source-account-group label').textContent = dict.finance_account || 'Account';
        
        this.renderFinanceModalCategories();
        modal.classList.add('active');
      });
    }
    
    const closeModal = () => {
      if (modal) modal.classList.remove('active');
    };
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalCancel) modalCancel.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }

    // 4. Modal Type Switcher
    if (modal) {
      const typeBtns = modal.querySelectorAll('.fin-modal-type-switcher .type-btn');
      typeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          typeBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          STATE.financeSelectedTxType = btn.getAttribute('data-type');
          STATE.financeSelectedCategory = '';
          
          const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
          
          // Target account vs Category display logic
          const targetGroup = document.getElementById('fin-target-account-group');
          const categoryGroup = document.getElementById('fin-modal-category-group');
          const sourceLabel = document.querySelector('#fin-modal-source-account-group label');
          
          if (STATE.financeSelectedTxType === 'transfer') {
            if (targetGroup) targetGroup.classList.remove('hidden');
            if (categoryGroup) categoryGroup.classList.add('hidden');
            if (sourceLabel) {
              sourceLabel.setAttribute('data-i18n', 'fin_source_account');
              sourceLabel.textContent = dict.fin_source_account || "From Account";
            }
          } else {
            if (targetGroup) targetGroup.classList.add('hidden');
            if (categoryGroup) categoryGroup.classList.remove('hidden');
            if (sourceLabel) {
              if (STATE.financeSelectedTxType === 'income') {
                sourceLabel.setAttribute('data-i18n', 'fin_target_account');
                sourceLabel.textContent = dict.fin_target_account || 'To Account';
              } else {
                sourceLabel.setAttribute('data-i18n', 'fin_source_account');
                sourceLabel.textContent = dict.fin_source_account || 'From Account';
              }
            }
            this.renderFinanceModalCategories();
          }
        });
      });
    }

    // Amount suffix and the "amount received" field follow the chosen accounts
    ['fin-account-select', 'fin-target-account-select'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => this.updateTxCurrencyUI());
    });
    document.querySelectorAll('.fin-modal-type-switcher .type-btn').forEach(b => b.addEventListener('click', () => this.updateTxCurrencyUI()));
    AccountPicker.enhance(document.getElementById('fin-account-select'));
    AccountPicker.enhance(document.getElementById('fin-target-account-select'));
    const txModalEl = document.getElementById('fin-tx-modal');
    if (txModalEl) {
      new MutationObserver(() => {
        if (txModalEl.classList.contains('active')) {
          this.updateTxCurrencyUI();
          this.updateTxItemsSum();
          return;
        }
        // Closed: the next opening starts as a new transaction
        AccountPicker.closeAll();
        STATE.financeEditingId = null;
        this.resetTxItems();
        this.renderPeriodSummary();
        document.getElementById('fin-items-group').hidden = false;
        const title = document.getElementById('fin-modal-title');
        title.textContent = (TRANSLATIONS[STATE.language] || TRANSLATIONS.en).finance_new_tx;
      }).observe(txModalEl, { attributes: true, attributeFilter: ['class'] });
    }
    document.getElementById('fin-items-add').addEventListener('click', () => {
      this.addTxItemRow().querySelector('.tx-item-name').focus();
    });
    document.getElementById('fin-amount-input').addEventListener('input', () => this.updateTxItemsSum());
    // Items belong to expenses and income, not transfers
    document.querySelectorAll('.fin-modal-type-switcher .type-btn').forEach(b => b.addEventListener('click', () => {
      document.getElementById('fin-items-group').hidden = b.getAttribute('data-type') === 'transfer';
    }));

    // 5. Submit transaction form
    const form = document.getElementById('finance-transaction-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        let amount = parseFloat(document.getElementById('fin-amount-input').value);
        const account = document.getElementById('fin-account-select').value;
        const targetAccount = document.getElementById('fin-target-account-select').value;
        const dateVal = document.getElementById('fin-date-input').value;
        const description = document.getElementById('fin-desc-input').value;
        const selectedType = STATE.financeSelectedTxType;
        let category = STATE.financeSelectedCategory;

        // Sub-items ("Su 100, Ekmek 50"): with no amount typed, their total is the amount
        const items = selectedType === 'transfer' ? [] : this.readTxItems();
        const itemsTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
        if ((isNaN(amount) || amount <= 0) && itemsTotal > 0) amount = itemsTotal;
        if (isNaN(amount) || amount <= 0) return;
        if (itemsTotal > amount + 0.001) {
          alert(dict.fin_items_over);
          return;
        }
        let targetAmount = amount;

        if (selectedType !== 'transfer' && !category) {
          alert(dict.fin_select_category || "Please select a category!");
          return;
        }
        if (selectedType === 'transfer') {
          category = "Transfer";
          if (account === targetAccount) {
            alert(dict.alert_same_accounts || "Source and target accounts cannot be the same!");
            return;
          }
          if (accCurrency(account) !== accCurrency(targetAccount)) {
            const targetInput = document.getElementById('fin-target-amount-input');
            targetAmount = parseFloat((targetInput.value || '').replace(',', '.'));
            if (isNaN(targetAmount) || targetAmount <= 0) {
              targetInput.focus();
              return;
            }
          }
        }

        // Editing: take the old transaction's effect off the balances first, keep its id and place
        const editing = STATE.financeEditingId
          ? STATE.finance.transactions.find(t => t.id === STATE.financeEditingId)
          : null;
        if (editing) this.reverseTx(editing);

        if (selectedType === 'transfer') {
          STATE.finance.accounts[account].balance -= amount;
          STATE.finance.accounts[targetAccount].balance += targetAmount;
          delete STATE.finance.accounts[targetAccount].seed;
        } else if (selectedType === 'expense') {
          STATE.finance.accounts[account].balance -= amount;
        } else if (selectedType === 'income') {
          STATE.finance.accounts[account].balance += amount;
        }
        delete STATE.finance.accounts[account].seed;

        const newTx = {
          id: editing ? editing.id : 'tx-' + Date.now(),
          date: dateVal,
          type: selectedType,
          amount: amount,
          category: category,
          account: account,
          targetAccount: selectedType === 'transfer' ? targetAccount : '',
          currency: accCurrency(account),
          ...(selectedType === 'transfer' && accCurrency(account) !== accCurrency(targetAccount) ? { targetAmount } : {}),
          ...(items.length ? { items } : {}),
          description: description || (items.length ? items.map(it => it.name).filter(Boolean).join(', ') : '')
        };

        if (editing) {
          STATE.finance.transactions[STATE.finance.transactions.indexOf(editing)] = newTx;
        } else {
          STATE.finance.transactions.push(newTx);
        }
        StorageManager.saveFinance();
        AudioFeedback.playSuccess();
        
        // Auto check checklist finance task
        const dayData = StorageManager.getDayState(dateVal);
        dayData.fin_flow = true;
        if (selectedType === 'expense') delete dayData.no_spend;
        StorageManager.saveDayState(dateVal, dayData);
        this.loadDateData();
        
        // Close modal, reset form & re-render
        closeModal();
        form.reset();
        this.renderFinance();
        this.renderToday();
      });
    }

    // 6. Summary Toggle (Expense vs Income chart)
    const toggleExpense = document.getElementById('fin-summary-toggle-expense');
    const toggleIncome = document.getElementById('fin-summary-toggle-income');
    if (toggleExpense && toggleIncome) {
      toggleExpense.addEventListener('click', () => {
        toggleExpense.classList.add('active');
        toggleIncome.classList.remove('active');
        STATE.financeSummaryToggleType = 'expense';
        this.renderFinanceSummary();
      });
      toggleIncome.addEventListener('click', () => {
        toggleIncome.classList.add('active');
        toggleExpense.classList.remove('active');
        STATE.financeSummaryToggleType = 'income';
        this.renderFinanceSummary();
      });
    }

    // 7. Amount keypad
    const txKeypadEl = document.getElementById('fin-tx-keypad');
    if (this.dom.finAmountInput && txKeypadEl) {
      setupKeypad(this.dom.finAmountInput, txKeypadEl, () => {
        if (this.dom.financeForm) this.dom.financeForm.requestSubmit();
      });
    }

    // 8. Add/Edit Account Modal Controls
    const addAccountBtn = document.getElementById('fin-add-account-btn');
    const accountModal = document.getElementById('fin-account-modal');
    const accountForm = document.getElementById('finance-account-form');
    const accountModalClose = document.getElementById('fin-account-modal-close');
    const accountModalCancel = document.getElementById('fin-account-cancel-btn');
    const accountModalDelete = document.getElementById('fin-account-delete-btn');
    const accountKeyInput = document.getElementById('fin-account-key-hidden');
    const accountNameInput = document.getElementById('fin-account-name-input');
    const accountBalanceInput = document.getElementById('fin-account-balance-input');

    const closeAccountModal = () => {
      if (accountModal) accountModal.classList.remove('active');
    };

    if (accountModalClose) accountModalClose.addEventListener('click', closeAccountModal);
    if (accountModalCancel) accountModalCancel.addEventListener('click', closeAccountModal);
    if (accountModal) {
      accountModal.addEventListener('click', (e) => {
        if (e.target === accountModal) closeAccountModal();
      });
    }

    // Bank and currency pickers
    const bankPicker = document.getElementById('fin-bank-picker');
    if (bankPicker) {
      bankPicker.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bank]');
        if (btn) this.setAccountPickers(btn.dataset.bank, null);
      });
    }
    const currencyPicker = document.getElementById('fin-currency-picker');
    if (currencyPicker) {
      currencyPicker.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-currency]');
        if (btn) this.setAccountPickers(null, btn.dataset.currency);
      });
    }

    // Opening modal for Add Account
    if (addAccountBtn && accountModal) {
      addAccountBtn.addEventListener('click', () => {
        if (accountKeyInput) accountKeyInput.value = ''; // empty means create new
        if (accountNameInput) accountNameInput.value = '';
        if (accountBalanceInput) accountBalanceInput.value = '';
        this.setAccountPickers('other', 'TRY');
        


        // Set title
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const titleEl = document.getElementById('fin-account-modal-title');
        if (titleEl) titleEl.textContent = dict.fin_add_account || 'Add Account';
        
        if (accountModalDelete) accountModalDelete.hidden = true;
        accountModal.classList.add('active');
        setTimeout(() => { if (accountNameInput) accountNameInput.focus(); }, 150);
      });
    }

    // Form submit handler (Create / Edit)
    if (accountForm) {
      accountForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const key = accountKeyInput.value;
        const name = accountNameInput.value.trim();
        const rawBalance = (accountBalanceInput.value || '').replace(/\s/g, '').replace(',', '.');
        const balance = parseFloat(rawBalance);
        const bank = document.getElementById('fin-account-bank-input').value || 'other';
        const currency = document.getElementById('fin-account-currency-input').value || 'TRY';

        if (!name) {
          accountNameInput.focus();
          accountNameInput.style.borderColor = 'var(--danger)';
          setTimeout(() => { accountNameInput.style.borderColor = ''; }, 1500);
          return;
        }
        if (isNaN(balance)) {
          accountBalanceInput.focus();
          accountBalanceInput.style.borderColor = 'var(--danger)';
          setTimeout(() => { accountBalanceInput.style.borderColor = ''; }, 1500);
          return;
        }

        if (key) {
          const acc = STATE.finance.accounts[key];
          if (acc) {
            // Past transactions keep the currency they were made in
            if (accCurrency(key) !== currency) {
              STATE.finance.transactions.forEach(tx => {
                if (tx.account === key && !tx.currency) tx.currency = accCurrency(key);
              });
            }
            Object.assign(acc, { name, balance, bank, currency });
            delete acc.icon;
            delete acc.seed;
          }
        } else {
          const newKey = 'acc_' + Date.now();
          STATE.finance.accounts[newKey] = { name, balance, bank, currency };
        }

        StorageManager.saveFinance();
        AudioFeedback.playSuccess();
        this.renderFinance();
        this.renderToday();
        closeAccountModal();
      });
    }

    // Delete Button handler
    if (accountModalDelete) {
      accountModalDelete.addEventListener('click', () => {
        const key = accountKeyInput.value;
        if (!key || !STATE.finance.accounts[key]) return;

        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const confirmMsg = dict.fin_confirm_delete_account || 'Are you sure you want to delete this account?';
        if (confirm(confirmMsg)) {
          delete STATE.finance.accounts[key];
          StorageManager.saveFinance();
          AudioFeedback.playSuccess();
          this.renderFinance();
          this.renderToday();
          closeAccountModal();
        }
      });
    }
  },

  renderFinanceModalCategories() {
    const grid = document.getElementById('fin-modal-category-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    const type = STATE.financeSelectedTxType || 'expense';
    const list = categoriesByUse(type, STATE.finance.transactions);
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    
    list.forEach(cat => {
      const item = document.createElement('div');
      item.className = 'category-grid-item';
      if (STATE.financeSelectedCategory === cat.val) {
        item.classList.add('selected');
      }
      
      const localizedLabel = dict[cat.id] || cat.val;
      
      item.innerHTML = `
        <div class="badge" style="background:${cat.color}22; color:${cat.color};">${catIcon(cat)}</div>
        <span class="cat-label">${localizedLabel}</span>
      `;
      
      item.addEventListener('click', () => {
        document.querySelectorAll('#fin-modal-category-grid .category-grid-item').forEach(el => el.classList.remove('selected'));
        item.classList.add('selected');
        STATE.financeSelectedCategory = cat.val;
      });
      
      grid.appendChild(item);
    });
  },

  renderFinance() {
    const activeDateKey = formatDateKey(STATE.activeDate);
    if (!STATE.financeActiveMonth) {
      STATE.financeActiveMonth = activeDateKey.substring(0, 7);
    }
    if (!STATE.financeActiveSubTab) {
      STATE.financeActiveSubTab = 'daily';
    }
    if (!STATE.financeSummaryToggleType) {
      STATE.financeSummaryToggleType = 'expense';
    }

    // Set month title
    const monthTitle = document.getElementById('fin-current-month');
    if (monthTitle) {
      const [year, month] = STATE.financeActiveMonth.split('-');
      const monthNames = {
        en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
        tr: ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"],
        ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
      };
      const langNames = monthNames[STATE.language] || monthNames.en;
      monthTitle.textContent = `${langNames[Number(month) - 1]} ${year}`;
    }

    // Populate standard select boxes in modal
    const sourceSelect = document.getElementById('fin-account-select');
    const targetSelect = document.getElementById('fin-target-account-select');
    if (sourceSelect && targetSelect) {
      const accounts = STATE.finance.accounts;
      const accountsMarkup = BANK_ORDER.map(b => {
        const keys = Object.keys(accounts).filter(k => accountBank(k) === b);
        if (!keys.length) return '';
        const options = keys.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(accounts[k].name)} · ${escapeHTML(formatMoney(accounts[k].balance, 0, accCurrency(k)))}</option>`).join('');
        return `<optgroup label="${escapeHTML(bankName(b))}">${options}</optgroup>`;
      }).join('');
      [sourceSelect, targetSelect].forEach(sel => {
        const prev = sel.value;
        sel.innerHTML = accountsMarkup;
        if (prev && accounts[prev]) sel.value = prev;
      });
      this.updateTxCurrencyUI();
    }

    // Call sub-view renderer
    if (STATE.financeActiveSubTab === 'daily') {
      this.renderFinanceDaily();
    } else if (STATE.financeActiveSubTab === 'calendar') {
      this.renderFinanceCalendar();
    } else if (STATE.financeActiveSubTab === 'summary') {
      this.renderFinanceSummary();
    } else if (STATE.financeActiveSubTab === 'accounts') {
      this.renderFinanceAccounts();
    }
  },

  // "No spending" marks live on the day record (hrt_db), so they sync and back up with the day.
  isNoSpendDay(dateKey) {
    return !!(STATE.db[dateKey] && STATE.db[dateKey].no_spend === true);
  },

  hasExpense(dateKey) {
    return STATE.finance.transactions.some(tx => tx.date === dateKey && tx.type === 'expense');
  },

  setNoSpendDay(dateKey, on) {
    const dayData = StorageManager.getDayState(dateKey);
    if (on) {
      dayData.no_spend = true;
      dayData.fin_flow = true; // a no-spend day counts as finances logged
    } else {
      delete dayData.no_spend;
      if (!STATE.finance.transactions.some(tx => tx.date === dateKey)) dayData.fin_flow = false;
    }
    StorageManager.saveDayState(dateKey, dayData);
    AudioFeedback.playSuccess();
    this.loadDateData();
    this.renderFinance();
    this.renderToday();
  },

  renderNoSpendCard() {
    const box = document.getElementById('fin-nospend');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const todayKey = formatDateKey(STATE.todayDate);
    const yesterday = new Date(STATE.todayDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const month = STATE.financeActiveMonth;
    const count = Object.keys(STATE.db).filter(k => k.startsWith(month) && this.isNoSpendDay(k) && !this.hasExpense(k)).length;
    const spentToday = this.hasExpense(todayKey);
    const markedToday = this.isNoSpendDay(todayKey) && !spentToday;

    if (spentToday && !count) { box.hidden = true; return; }
    box.hidden = false;
    box.classList.toggle('is-done', markedToday);
    let title;
    let actions = '';
    if (spentToday) {
      title = dict.fin_nospend_month;
    } else if (markedToday) {
      title = `✓ ${dict.fin_nospend_done}`;
      actions = `<button type="button" class="link-btn" data-nospend="${todayKey}" data-on="0">${dict.fin_nospend_undo}</button>`;
    } else {
      title = dict.fin_nospend_ask;
      actions = `<button type="button" class="btn btn-primary" data-nospend="${todayKey}" data-on="1">${dict.fin_nospend_btn}</button>`;
    }
    if (!this.isNoSpendDay(yesterdayKey) && !this.hasExpense(yesterdayKey)) {
      actions += `<button type="button" class="link-btn" data-nospend="${yesterdayKey}" data-on="1">${dict.fin_nospend_yesterday}</button>`;
    }
    const sub = count ? `<small>${dict.fin_nospend_count.replace('{n}', count)}</small>` : '';
    box.innerHTML = `<div class="fin-nospend-text"><strong>${title}</strong>${sub}</div>${actions ? `<div class="fin-nospend-actions">${actions}</div>` : ''}`;
    box.querySelectorAll('[data-nospend]').forEach(btn => {
      btn.addEventListener('click', () => this.setNoSpendDay(btn.dataset.nospend, btn.dataset.on === '1'));
    });
  },

  // Money held for other people: how much of it is still here.
  renderTrustCard() {
    const box = document.getElementById('fin-trust');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const held = trustBalance(STATE.finance.transactions);
    const curs = CURRENCY_ORDER.filter(c => held[c]);
    box.hidden = !curs.length;
    box.innerHTML = `<div class="fin-nospend-text">${curs.map(c => `<strong>${held[c] > 0 ? dict.fin_trust_held : dict.fin_trust_owed}: <span dir="ltr">${formatMoney(Math.abs(held[c]), 2, c)}</span></strong>`).join('')}<small>${dict.fin_trust_note}</small></div>`;
  },

  renderFinanceDaily() {
    const dailyList = document.getElementById('fin-daily-grouped-list');
    if (!dailyList) return;
    dailyList.innerHTML = '';
    this.renderNoSpendCard();
    this.renderTrustCard();

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const monthlyTxs = STATE.finance.transactions.filter(tx => tx.date.startsWith(STATE.financeActiveMonth));
    
    // Sort transactions descending by date
    const grouped = {};
    monthlyTxs.forEach(tx => {
      if (!grouped[tx.date]) grouped[tx.date] = [];
      grouped[tx.date].push(tx);
    });
    // Days marked "no spending" without transactions still get a row in the list
    Object.keys(STATE.db).forEach(k => {
      if (k.startsWith(STATE.financeActiveMonth) && this.isNoSpendDay(k) && !grouped[k]) grouped[k] = [];
    });

    // Monthly totals
    const totalIncome = sumByCurrency(monthlyTxs.filter(tx => tx.type === 'income' && isOwnMoney(tx)));
    const totalExpense = sumByCurrency(monthlyTxs.filter(tx => tx.type === 'expense' && isOwnMoney(tx)));
    const netTotal = {};
    CURRENCY_ORDER.forEach(c => {
      if (totalIncome[c] || totalExpense[c]) netTotal[c] = (totalIncome[c] || 0) - (totalExpense[c] || 0);
    });

    const localeCode = appLocale();
    document.getElementById('fin-daily-summary-income').innerHTML = moneyLinesHTML(totalIncome);
    document.getElementById('fin-daily-summary-expense').innerHTML = moneyLinesHTML(totalExpense);
    document.getElementById('fin-daily-summary-total').innerHTML = moneyLinesHTML(netTotal);

    const sortedDates = Object.keys(grouped).sort().reverse();
    if (sortedDates.length === 0) {
      dailyList.innerHTML = `<div class="empty-state">${dict.finance_empty || 'No transactions recorded for this month.'}</div>`;
      return;
    }

    sortedDates.forEach(dateStr => {
      const txs = grouped[dateStr];
      const dayIncome = txs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const dayExpense = txs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      // Parse date to show day of week
      const dateObj = parseDateKey(dateStr);
      const daysOfWeek = {
        en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        tr: ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"],
        ar: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
      };
      const dayName = daysOfWeek[STATE.language] ? daysOfWeek[STATE.language][dateObj.getDay()] : daysOfWeek.en[dateObj.getDay()];
      const dayNum = dateStr.substring(8, 10);

      const groupEl = document.createElement('div');
      groupEl.className = 'fin-daily-group';

      let headerSums = '';
      const dayInc = sumByCurrency(txs.filter(tx => tx.type === 'income' && isOwnMoney(tx)));
      const dayExp = sumByCurrency(txs.filter(tx => tx.type === 'expense' && isOwnMoney(tx)));
      CURRENCY_ORDER.forEach(c => {
        if (dayInc[c]) headerSums += `<span class="day-income" dir="ltr">+${formatMoney(dayInc[c], 0, c)}</span>`;
      });
      CURRENCY_ORDER.forEach(c => {
        if (dayExp[c]) headerSums += `<span class="day-expense" dir="ltr">-${formatMoney(dayExp[c], 0, c)}</span>`;
      });

      groupEl.innerHTML = `
        <div class="fin-daily-group-header">
          <div class="fin-daily-group-date">
            <span class="day-num">${dayNum}</span>
            <span class="day-name">${dayName}</span>
          </div>
          <div class="fin-daily-group-sums">
            ${headerSums}
          </div>
        </div>
        <div class="fin-daily-tx-list"></div>
      `;

      const listContainer = groupEl.querySelector('.fin-daily-tx-list');
      if (this.isNoSpendDay(dateStr) && dayExpense === 0) {
        listContainer.insertAdjacentHTML('beforeend', `<div class="fin-nospend-row">✓ ${dict.fin_nospend_day}</div>`);
      }
      txs.forEach(tx => {
        const itemEl = document.createElement('div');
        itemEl.className = 'fin-daily-tx-item';

        const cat = catInfo(tx.category, tx.type);
        const localizedCatLabel = dict[cat.id] || cat.val;
        const localizedAccName = accountLabel(tx.account);
        const localizedTargetName = tx.targetAccount ? accountLabel(tx.targetAccount) : '';

        let amtClass = 'expense';
        let amtPrefix = '-';
        if (tx.type === 'income') {
          amtClass = 'income';
          amtPrefix = '+';
        } else if (tx.type === 'transfer') {
          amtClass = 'transfer';
          amtPrefix = '⇄';
        }

        itemEl.innerHTML = `
          <div class="fin-daily-tx-left">
            <div class="fin-daily-tx-icon-badge" style="background:${cat.color}15; color:${cat.color};">${catIcon(cat)}</div>
            <div class="fin-daily-tx-details">
              <span class="fin-daily-tx-desc">${escapeHTML(txTitle(tx))}</span>
              <div class="fin-daily-tx-sub">
                <span class="acc-tag">${escapeHTML(localizedAccName)}${tx.targetAccount ? ' → ' + escapeHTML(localizedTargetName) : ''}</span>
                <span>${escapeHTML(localizedCatLabel)}</span>
              </div>
              ${tx.items && tx.items.length ? `<ul class="fin-tx-items">${tx.items.map(it => `<li><span>${escapeHTML(it.name || '–')}</span>${it.amount ? `<b dir="ltr">${formatMoney(it.amount, 2, txCurrency(tx))}</b>` : ''}</li>`).join('')}</ul>` : ''}
            </div>
          </div>
          <div class="fin-daily-tx-right">
            <span class="fin-daily-tx-amount ${amtClass}" dir="ltr">${amtPrefix}${formatMoney(tx.amount, 2, txCurrency(tx))}${tx.targetAmount ? ` → ${formatMoney(tx.targetAmount, 2, accCurrency(tx.targetAccount))}` : ''}</span>
            <button type="button" class="fin-daily-tx-delete-btn" aria-label="${dict.journal_delete}">&times;</button>
          </div>
        `;

        // Tap a transaction to edit it (and add its items)
        itemEl.tabIndex = 0;
        itemEl.setAttribute('role', 'button');
        itemEl.setAttribute('aria-label', `${dict.fin_edit_tx}: ${txTitle(tx)}`);
        const edit = (e) => {
          if (e.target.closest('.fin-daily-tx-delete-btn')) return;
          this.openTxEditor(tx);
        };
        itemEl.addEventListener('click', edit);
        itemEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && e.target === itemEl) edit(e);
        });

        itemEl.querySelector('.fin-daily-tx-delete-btn').addEventListener('click', () => {
          if (confirm(dict.fin_delete_tx_confirm || 'Are you sure you want to delete this transaction?')) {
            if (tx.type === 'expense') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance += tx.amount;
              }
            } else if (tx.type === 'income') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance -= tx.amount;
              }
            } else if (tx.type === 'transfer') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance += tx.amount;
              }
              if (STATE.finance.accounts[tx.targetAccount]) {
                STATE.finance.accounts[tx.targetAccount].balance -= (tx.targetAmount || tx.amount);
              }
            }

            STATE.finance.transactions = STATE.finance.transactions.filter(x => x.id !== tx.id);
            StorageManager.saveFinance();
            AudioFeedback.playSuccess();
            this.renderFinance();
            this.renderToday();
          }
        });

        listContainer.appendChild(itemEl);
      });

      dailyList.appendChild(groupEl);
    });
  },

  renderFinanceCalendar() {
    const daysGrid = document.getElementById('fin-calendar-days');
    if (!daysGrid) return;
    daysGrid.innerHTML = '';

    const [year, month] = STATE.financeActiveMonth.split('-').map(Number);
    const firstDayDate = new Date(year, month - 1, 1);
    let startDayIdx = firstDayDate.getDay(); 
    startDayIdx = startDayIdx === 0 ? 6 : startDayIdx - 1; // shift Sunday to index 6

    const totalDays = new Date(year, month, 0).getDate();
    
    // Add empty cell offsets for Monday layout
    for (let i = 0; i < startDayIdx; i++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'fin-calendar-day-cell other-month';
      daysGrid.appendChild(emptyCell);
    }

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const modal = document.getElementById('fin-tx-modal');

    // Fill days
    for (let day = 1; day <= totalDays; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${dayStr}`;
      
      const dayTxs = STATE.finance.transactions.filter(tx => tx.date === dateKey);
      const dayIncome = dayTxs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const dayExpense = dayTxs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      const cell = document.createElement('div');
      cell.className = 'fin-calendar-day-cell';
      
      const todayKey = formatDateKey(new Date());
      if (dateKey === todayKey) cell.classList.add('today');

      let valuesMarkup = '';
      const compact = (map, sign, cls) => CURRENCY_ORDER.filter(c => map[c])
        .map(c => `<span class="${cls}" dir="ltr">${sign}${c === 'TRY' ? '' : CURRENCIES[c].short}${Math.round(map[c])}</span>`).join('');
      valuesMarkup += compact(sumByCurrency(dayTxs.filter(tx => tx.type === 'income' && isOwnMoney(tx))), '+', 'income-val');
      valuesMarkup += compact(sumByCurrency(dayTxs.filter(tx => tx.type === 'expense' && isOwnMoney(tx))), '-', 'expense-val');
      if (dayExpense === 0 && this.isNoSpendDay(dateKey)) valuesMarkup += `<span class="nospend-val" title="${dict.fin_nospend_day}">✓ 0</span>`;

      cell.innerHTML = `
        <span class="fin-calendar-day-num">${day}</span>
        <div class="fin-calendar-day-values">
          ${valuesMarkup}
        </div>
      `;

      cell.addEventListener('click', () => {
        // Prefill modal form with selected date
        const dateInput = document.getElementById('fin-date-input');
        if (dateInput) dateInput.value = dateKey;
        
        STATE.financeSelectedTxType = 'expense';
        STATE.financeSelectedCategory = '';
        
        const typeBtns = document.querySelectorAll('.fin-modal-type-switcher .type-btn');
        typeBtns.forEach(b => {
          if (b.getAttribute('data-type') === 'expense') b.classList.add('active');
          else b.classList.remove('active');
        });
        
        document.getElementById('fin-target-account-group').classList.add('hidden');
        document.getElementById('fin-modal-category-group').classList.remove('hidden');
        document.querySelector('#fin-modal-source-account-group label').textContent = dict.finance_account || 'Account';
        
        this.renderFinanceModalCategories();
        if (modal) modal.classList.add('active');
      });

      daysGrid.appendChild(cell);
    }
  },

  renderFinanceSummary() {
    const categoryList = document.getElementById('fin-summary-category-list');
    const svg = document.getElementById('fin-donut-chart-svg');
    if (!categoryList || !svg) return;

    categoryList.innerHTML = '';
    // Clear segments except background circle
    const circles = svg.querySelectorAll('circle');
    circles.forEach((c, idx) => {
      if (idx > 0) c.remove();
    });

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const type = STATE.financeSummaryToggleType || 'expense';
    const monthlyTxs = STATE.finance.transactions.filter(tx => tx.date.startsWith(STATE.financeActiveMonth));
    const curs = CURRENCY_ORDER.filter(c => monthlyTxs.filter(isOwnMoney).some(tx => tx.type === type && txCurrency(tx) === c));
    if (!curs.includes(STATE.financeSummaryCurrency)) STATE.financeSummaryCurrency = curs[0] || 'TRY';
    const summaryCur = STATE.financeSummaryCurrency;
    this.renderSummaryCurrencySwitch(curs);
    const targetTxs = monthlyTxs.filter(tx => tx.type === type && isOwnMoney(tx) && txCurrency(tx) === summaryCur);

    const labelCenter = document.getElementById('fin-donut-center-label');
    if (labelCenter) {
      labelCenter.textContent = type === 'expense' ? (dict.finance_tx_expense || "Expense") : (dict.finance_tx_income || "Income");
    }

    const catTotals = {};
    targetTxs.forEach(tx => {
      catTotals[tx.category] = (catTotals[tx.category] || 0) + tx.amount;
    });

    const totalSum = targetTxs.reduce((sum, tx) => sum + tx.amount, 0);
    const centerPercent = document.getElementById('fin-donut-center-percent');
    const localeCode = appLocale();
    if (centerPercent) {
      centerPercent.textContent = formatMoney(totalSum, 0, summaryCur);
    }

    if (totalSum === 0) {
      categoryList.innerHTML = `<div class="empty-state">${dict.finance_empty || 'No transactions recorded.'}</div>`;
      return;
    }

    // Sort categories descending
    const list = FINANCE_CATEGORIES[type] || [];
    const sortedCats = list
      .map(c => ({
        ...c,
        total: catTotals[c.val] || 0,
        percent: totalSum > 0 ? ((catTotals[c.val] || 0) / totalSum) * 100 : 0
      }))
      .filter(c => c.total > 0)
      .sort((a, b) => b.total - a.total);

    const r = 70;
    const circumference = 2 * Math.PI * r; // 439.8
    let accumulatedPercent = 0;

    sortedCats.forEach(cat => {
      // SVG segment
      const segment = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      segment.setAttribute('cx', '100');
      segment.setAttribute('cy', '100');
      segment.setAttribute('r', String(r));
      segment.setAttribute('fill', 'transparent');
      segment.setAttribute('stroke', cat.color);

      // The svg is turned a quarter back in CSS, so 0 is the top; slices follow each other clockwise
      const strokeDasharray = `${(cat.percent / 100) * circumference} ${circumference}`;
      const strokeDashoffset = String(-(accumulatedPercent / 100) * circumference);
      
      segment.setAttribute('stroke-dasharray', strokeDasharray);
      segment.setAttribute('stroke-dashoffset', strokeDashoffset);
      svg.appendChild(segment);
      
      accumulatedPercent += cat.percent;

      // Info list item
      // Tap a category (in the list or on the chart) to see what is inside it
      const isOpen = STATE.financeOpenCat === cat.val;
      const toggleCat = () => {
        STATE.financeOpenCat = isOpen ? null : cat.val;
        this.renderFinanceSummary();
      };
      segment.addEventListener('click', () => {
        this._scrollToCat = !isOpen;
        toggleCat();
      });
      const entry = document.createElement('div');
      entry.className = `fin-cat-entry${isOpen ? ' is-open' : ''}`;
      const item = document.createElement('div');
      item.className = 'fin-category-progress-item';
      item.tabIndex = 0;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-expanded', String(isOpen));
      item.addEventListener('click', toggleCat);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCat();
        }
      });
      const catLabel = dict[cat.id] || cat.val;

      item.innerHTML = `
        <div class="badge" style="background:${cat.color}15; color:${cat.color};">${catIcon(cat)}</div>
        <div class="fin-category-progress-details">
          <div class="fin-category-progress-row">
            <span class="cat-name">${catLabel}<span class="cat-percent"><bdi dir="ltr">${cat.percent < 1 ? '&lt;1' : Math.round(cat.percent)}%</bdi></span></span>
            <span class="cat-amount" dir="ltr">${formatMoney(cat.total, 2, summaryCur)}</span>
          </div>
          <div class="fin-category-progress-track">
            <div class="fin-category-progress-fill" style="width:0%; background:${cat.color};"></div>
          </div>
        </div>
        <svg class="icon fin-cat-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>
      `;

      entry.appendChild(item);
      if (isOpen) {
        const detail = document.createElement('div');
        detail.className = 'cat-tx-list';
        detail.innerHTML = this.catTxRowsHTML(targetTxs.filter(tx => tx.category === cat.val));
        this.bindCatTxRows(detail);
        entry.appendChild(detail);
      }
      categoryList.appendChild(entry);
      if (isOpen && this._scrollToCat) {
        this._scrollToCat = false;
        entry.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      requestAnimationFrame(() => {
        const fill = item.querySelector('.fin-category-progress-fill');
        if (fill) fill.style.width = `${cat.percent}%`;
      });
    });
  },

  // Undo a transaction's effect on the account balances (delete, or before saving an edit).
  reverseTx(tx) {
    const accounts = STATE.finance.accounts;
    if (tx.type === 'expense') {
      if (accounts[tx.account]) accounts[tx.account].balance += tx.amount;
    } else if (tx.type === 'income') {
      if (accounts[tx.account]) accounts[tx.account].balance -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (accounts[tx.account]) accounts[tx.account].balance += tx.amount;
      if (accounts[tx.targetAccount]) accounts[tx.targetAccount].balance -= (tx.targetAmount || tx.amount);
    }
  },

  // ---------- Sub-items of a transaction ----------
  addTxItemRow(name = '', amount = '') {
    const list = document.getElementById('fin-items-list');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const row = document.createElement('div');
    row.className = 'tx-item-row';
    row.innerHTML = `<input type="text" class="tx-item-name" maxlength="60" placeholder="${escapeHTML(dict.fin_item_name_ph)}" aria-label="${escapeHTML(dict.fin_item_name_ph)}">
      <input type="text" class="tx-item-amount" inputmode="decimal" placeholder="0" dir="ltr" aria-label="${escapeHTML(dict.fin_amount_label)}">
      <button type="button" class="icon-btn icon-btn--sm tx-item-del" aria-label="${escapeHTML(dict.journal_delete)}"><svg class="icon"><use href="#i-close"/></svg></button>`;
    row.querySelector('.tx-item-name').value = name;
    row.querySelector('.tx-item-amount').value = amount === '' || amount === null ? '' : String(amount);
    row.querySelector('.tx-item-del').addEventListener('click', () => {
      row.remove();
      this.updateTxItemsSum();
    });
    row.querySelectorAll('input').forEach(input => {
      input.addEventListener('input', () => this.updateTxItemsSum());
      // Enter moves on to a new line instead of saving the whole transaction
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (input.classList.contains('tx-item-name')) row.querySelector('.tx-item-amount').focus();
        else this.addTxItemRow().querySelector('.tx-item-name').focus();
      });
    });
    list.appendChild(row);
    this.updateTxItemsSum();
    return row;
  },

  readTxItems() {
    return [...document.querySelectorAll('#fin-items-list .tx-item-row')].map(row => {
      const name = row.querySelector('.tx-item-name').value.trim();
      const raw = row.querySelector('.tx-item-amount').value.replace(/\s/g, '').replace(',', '.');
      const amount = parseFloat(raw);
      return { name, amount: amount > 0 ? Math.round(amount * 100) / 100 : null };
    }).filter(it => it.name || it.amount);
  },

  updateTxItemsSum() {
    const out = document.getElementById('fin-items-sum');
    if (!out) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const items = this.readTxItems();
    const total = items.reduce((sum, it) => sum + (it.amount || 0), 0);
    const amount = parseFloat(document.getElementById('fin-amount-input').value);
    const cur = accCurrency(document.getElementById('fin-account-select').value);
    out.className = 'tx-items-sum';
    if (!total) {
      out.textContent = '';
    } else if (!(amount > 0)) {
      out.textContent = dict.fin_items_total_as_amount.replace('{total}', formatMoney(total, 2, cur));
    } else if (total > amount + 0.001) {
      out.classList.add('is-over');
      out.textContent = dict.fin_items_over_short.replace('{total}', formatMoney(total, 2, cur)).replace('{amount}', formatMoney(amount, 2, cur));
    } else {
      out.textContent = dict.fin_items_left.replace('{total}', formatMoney(total, 2, cur)).replace('{left}', formatMoney(amount - total, 2, cur));
    }
  },

  resetTxItems() {
    const list = document.getElementById('fin-items-list');
    if (list) list.innerHTML = '';
    this.updateTxItemsSum();
  },

  // Open the transaction form filled with an existing transaction.
  openTxEditor(tx) {
    const modal = document.getElementById('fin-tx-modal');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    STATE.financeEditingId = tx.id;
    const typeBtn = modal.querySelector(`.fin-modal-type-switcher .type-btn[data-type="${tx.type}"]`);
    if (typeBtn) typeBtn.click();
    STATE.financeSelectedCategory = tx.category;
    this.renderFinanceModalCategories();
    document.getElementById('fin-amount-input').value = String(tx.amount);
    const src = document.getElementById('fin-account-select');
    src.value = tx.account;
    src.dispatchEvent(new Event('change'));
    if (tx.type === 'transfer') {
      const dst = document.getElementById('fin-target-account-select');
      dst.value = tx.targetAccount;
      dst.dispatchEvent(new Event('change'));
      document.getElementById('fin-target-amount-input').value = tx.targetAmount ? String(tx.targetAmount) : '';
    }
    document.getElementById('fin-date-input').value = tx.date;
    document.getElementById('fin-desc-input').value = tx.description && txTitle(tx) === tx.description ? tx.description : '';
    this.resetTxItems();
    (tx.items || []).forEach(it => this.addTxItemRow(it.name, it.amount ?? ''));
    document.getElementById('fin-modal-title').textContent = dict.fin_edit_tx;
    modal.classList.add('active');
  },

  // Accounts grouped by bank; balances stay in each account's own currency.
  renderFinanceAccounts() {
    const grid = document.getElementById('fin-accounts-grid');
    if (!grid) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const accounts = STATE.finance.accounts;
    const totalsOf = keys => {
      const totals = {};
      keys.forEach(k => {
        const c = accCurrency(k);
        totals[c] = (totals[c] || 0) + (Number(accounts[k].balance) || 0);
      });
      return totals;
    };
    document.getElementById('fin-accounts-total-balance').innerHTML = moneyLinesHTML(totalsOf(Object.keys(accounts)));

    grid.innerHTML = BANK_ORDER.map(b => {
      const keys = Object.keys(accounts).filter(k => accountBank(k) === b);
      if (!keys.length) return '';
      const count = keys.length === 1 ? dict.fin_accounts_one : dict.fin_accounts_many.replace('{n}', keys.length);
      const rows = keys.map(k => {
        const acc = accounts[k];
        const cur = accCurrency(k);
        return `<li class="acc-row">
          <span class="acc-row-name">${escapeHTML(acc.name)}</span>
          <b class="acc-row-balance${acc.balance < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(Number(acc.balance) || 0, 2, cur)}</b>
          <button type="button" class="icon-btn icon-btn--sm acc-edit" data-acc="${escapeHTML(k)}" aria-label="${escapeHTML(dict.fin_edit_account)}: ${escapeHTML(acc.name)}"><svg class="icon"><use href="#i-edit"/></svg></button>
        </li>`;
      }).join('');
      return `<section class="bank-card">
        <header class="bank-card-head">
          ${bankMark(b)}
          <div class="bank-card-title"><strong>${escapeHTML(bankName(b))}</strong><small>${count}</small></div>
          <div class="bank-card-total">${moneyLinesHTML(totalsOf(keys))}</div>
        </header>
        <ul class="acc-rows">${rows}</ul>
      </section>`;
    }).join('');
    grid.querySelectorAll('.acc-edit').forEach(btn => {
      btn.addEventListener('click', () => this.openAccountEditor(btn.dataset.acc));
    });
  },

  openAccountEditor(key) {
    const acc = STATE.finance.accounts[key];
    if (!acc) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('fin-account-modal-title').textContent = dict.fin_edit_account;
    document.getElementById('fin-account-key-hidden').value = key;
    document.getElementById('fin-account-name-input').value = acc.name;
    document.getElementById('fin-account-balance-input').value = acc.balance;
    this.setAccountPickers(accountBank(key), accCurrency(key));
    document.getElementById('fin-account-delete-btn').hidden = false;
    document.getElementById('fin-account-modal').classList.add('active');
  },

  // Account form: bank chips, currency buttons and the balance suffix.
  setAccountPickers(bank, currency) {
    const bankInput = document.getElementById('fin-account-bank-input');
    const curInput = document.getElementById('fin-account-currency-input');
    if (!bankInput || !curInput) return;
    if (bank) bankInput.value = bank;
    if (currency) curInput.value = currency;
    const picker = document.getElementById('fin-bank-picker');
    if (picker) {
      picker.innerHTML = BANK_ORDER.map(b => {
        const on = b === bankInput.value;
        return `<button type="button" class="bank-chip${on ? ' active' : ''}" data-bank="${b}" aria-pressed="${on}">${bankMark(b, 'bank-mark--sm')}<span>${escapeHTML(bankName(b))}</span></button>`;
      }).join('');
    }
    document.querySelectorAll('#fin-currency-picker [data-currency]').forEach(btn => {
      const on = btn.dataset.currency === curInput.value;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const suffix = document.getElementById('fin-account-currency-suffix');
    if (suffix) suffix.textContent = CURRENCIES[curInput.value].label;
  },

  // Transaction form: currency of the amount, and a second amount for transfers across currencies.
  updateTxCurrencyUI() {
    const src = document.getElementById('fin-account-select');
    const dst = document.getElementById('fin-target-account-select');
    if (!src) return;
    const from = accCurrency(src.value);
    const to = dst ? accCurrency(dst.value) : from;
    const suffix = document.getElementById('fin-amount-currency');
    if (suffix) suffix.textContent = CURRENCIES[from].label;
    const group = document.getElementById('fin-target-amount-group');
    if (group) group.classList.toggle('hidden', !(STATE.financeSelectedTxType === 'transfer' && from !== to));
    const targetSuffix = document.getElementById('fin-target-amount-currency');
    if (targetSuffix) targetSuffix.textContent = CURRENCIES[to].label;
    AccountPicker.refresh();
  },

  renderSummaryCurrencySwitch(curs) {
    const box = document.getElementById('fin-summary-currency');
    if (!box) return;
    box.hidden = curs.length < 2;
    box.innerHTML = curs.map(c => `<button type="button" class="${c === STATE.financeSummaryCurrency ? 'active' : ''}" data-currency="${c}">${CURRENCIES[c].label}</button>`).join('');
    box.querySelectorAll('[data-currency]').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.financeSummaryCurrency = btn.dataset.currency;
        this.renderFinanceSummary();
      });
    });
  },

  // --- Google account: one sign-in for Drive sync and Google Calendar ---
  setupGoogleSettings() {
    const btn = document.getElementById('google-auth-btn');
    if (!btn) return;
    this.refreshGoogleButton();
    btn.addEventListener('click', async () => {
      try {
        await this.connectGoogleCalendar();
      } catch (e) {
        SyncEngine.setState('error', e.message);
        alert((TRANSLATIONS[STATE.language] || TRANSLATIONS.en)[e.message] || e.message);
      }
    });
  },

  refreshGoogleButton() {
    const btn = document.getElementById('google-auth-btn');
    if (btn) {
      btn.textContent = (TRANSLATIONS[STATE.language] || TRANSLATIONS.en).sync_connect;
      btn.hidden = SyncEngine.isEnabled();
    }
    this.renderSyncStatus();
  },

  getGoogleAccessTokenSync() {
    if (SyncEngine.bridge()) return 'bridge';
    return SyncEngine.hasCalendarScope() ? SyncEngine.cachedToken() : null;
  },

  clearGoogleToken() {
    localStorage.removeItem('google_access_token');
    localStorage.removeItem('google_token_expiry');
    this.refreshGoogleButton();
  },

  // Kept async for existing callers; never talks to the network.
  // With the Apps Script bridge the calendar is read through it: no token needed.
  async getGoogleAccessToken() {
    return this.getGoogleAccessTokenSync();
  },

  // Connect Google once (must be called from a click); enables Drive sync and Calendar.
  async connectGoogleCalendar() {
    // The Android app signs in through the system browser, without Google's web library
    if (!SyncEngine.isNative() && (!window.google || !google.accounts || !google.accounts.oauth2)) {
      throw new Error('sync_error_gis');
    }
    await SyncEngine.connect();
    this.refreshGoogleButton();
    this.renderBridge();
    const token = this.getGoogleAccessTokenSync();
    if (token) this.syncGoogleCalendar(token);
  },


  setupCalendarTab() {
    // Day navigation on the agenda: previous / next day and a date picker
    const goTo = (date) => {
      STATE.activeDate = date;
      this.loadDateData();
      this.renderCalendar();
      const token = this.getGoogleAccessTokenSync();
      if (token && !this._isSyncingCalendar) {
        this._isSyncingCalendar = true;
        this.syncGoogleCalendar(token).finally(() => { this._isSyncingCalendar = false; });
      }
    };
    const shift = (days) => {
      const d = new Date(STATE.activeDate);
      d.setDate(d.getDate() + days);
      goTo(d);
    };
    const prev = document.getElementById('cal-prev-day');
    const next = document.getElementById('cal-next-day');
    const picker = document.getElementById('cal-date-input');
    if (prev) prev.addEventListener('click', () => shift(-1));
    if (next) next.addEventListener('click', () => shift(1));
    if (picker) picker.addEventListener('change', () => { if (picker.value) goTo(parseDateKey(picker.value)); });
    if (this.dom.calendarEventForm) {
      this.dom.calendarEventForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const activeDateKey = formatDateKey(STATE.activeDate);
        const title = this.dom.eventTitle.value;
        const startTime = this.dom.eventStartTime.value;
        const endTime = this.dom.eventEndTime.value;
        const desc = this.dom.eventDesc.value;

        const newEvent = {
          id: 'evt-' + Date.now(),
          title: title,
          startTime: startTime,
          endTime: endTime,
          desc: desc,
          date: activeDateKey,
          isLocal: true
        };

        STATE.calendar.push(newEvent);
        StorageManager.saveCalendar();
        AudioFeedback.playSuccess();

        this.dom.calendarEventForm.reset();
        this.dom.eventStartTime.value = "09:00";
        this.dom.eventEndTime.value = "10:00";

        this.renderCalendar();
        this.renderToday();
      });
    }

    // Automatically trigger calendar sync in the background on load
    if (FEATURES.calendar) this.getGoogleAccessToken().then(token => {
      if (token) {
        this.syncGoogleCalendar(token);
      }
    });
  },

  async syncGoogleCalendar(accessToken) {
    const lang = STATE.language || 'en';
    const statusEl = document.getElementById('calendar-sync-status');
    
    const showStatus = (msg, type) => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.hidden = false;
      statusEl.className = `status status-${type === 'info' ? 'loading' : type}`;
    };

    const tSyncing = {
      en: "Syncing Google Calendar...",
      tr: "Google Takvim senkronize ediliyor...",
      ar: "جاري مزامنة تقويم جوجل..."
    }[lang] || "Syncing Google Calendar...";

    showStatus(tSyncing, 'info');

    try {
      const activeDateKey = formatDateKey(STATE.activeDate);
      const timeMin = new Date(STATE.activeDate);
      timeMin.setHours(0,0,0,0);
      const timeMax = new Date(STATE.activeDate);
      timeMax.setHours(23,59,59,999);

      let data;
      if (accessToken === 'bridge') {
        const body = await SyncEngine.bridgeCall('events', { from: timeMin.toISOString(), to: timeMax.toISOString() });
        const when = (iso, allDay) => (allDay ? { date: iso.slice(0, 10) } : { dateTime: iso });
        data = {
          items: (body.events || []).map(ev => ({
            id: ev.id, summary: ev.title, description: ev.desc,
            start: when(ev.start, ev.allDay), end: when(ev.end, ev.allDay)
          }))
        };
      } else {
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin.toISOString()}&timeMax=${timeMax.toISOString()}&singleEvents=true&orderBy=startTime&maxResults=50`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('google_access_token');
          localStorage.removeItem('google_token_expiry');
          this.refreshGoogleButton();
          const tExpired = {
            en: "Google Calendar session expired. Please reconnect.",
            tr: "Google Takvim oturumu sona erdi. Lütfen tekrar bağlanın.",
            ar: "انتهت صلاحية جلسة تقويم جوجل. يرجى إعادة الاتصال."
          }[lang] || "Google Calendar session expired. Please reconnect.";
          showStatus(tExpired, 'error');
          return;
        }
        
        if (response.status === 403) {
          const t403 = {
            en: "Sync Error: Google Calendar API is not enabled in your Google Cloud Project. Please enable the Calendar API.",
            tr: "Senkronizasyon Hatası: Google Cloud Projenizde Google Calendar API etkinleştirilmemiş. Lütfen Calendar API'yi etkinleştirin.",
            ar: "خطأ مزامنة: لم يتم تفعيل Google Calendar API في مشروع Google Cloud. يرجى تفعيلها."
          }[lang] || "Sync Error: Google Calendar API is not enabled in your Google Cloud Project. Please enable the Calendar API.";
          showStatus(t403, 'error');
          throw new Error("Google Calendar API not enabled (403)");
        }

        throw new Error("HTTP error " + response.status);
      }

      data = await response.json();
      }
      
      // Keep local events, replace Google events for this date
      STATE.calendar = STATE.calendar.filter(evt => evt.isLocal || evt.date !== activeDateKey);
      
      const googleEvents = (data.items || []).map(item => {
        let startTime = "09:00";
        let endTime = "10:00";
        if (item.start) {
          const startStr = item.start.dateTime || item.start.date;
          if (item.start.dateTime) {
            const dateObj = new Date(startStr);
            startTime = String(dateObj.getHours()).padStart(2, '0') + ':' + String(dateObj.getMinutes()).padStart(2, '0');
          }
        }
        if (item.end) {
          const endStr = item.end.dateTime || item.end.date;
          if (item.end.dateTime) {
            const dateObj = new Date(endStr);
            endTime = String(dateObj.getHours()).padStart(2, '0') + ':' + String(dateObj.getMinutes()).padStart(2, '0');
          }
        }

        return {
          id: item.id,
          title: item.summary || (TRANSLATIONS[lang] || TRANSLATIONS.en).calendar_untitled,
          startTime: startTime,
          endTime: endTime,
          desc: item.location || item.description || '',
          date: activeDateKey,
          isLocal: false
        };
      });

      STATE.calendar = [...STATE.calendar, ...googleEvents];
      StorageManager.saveCalendar();
      this.renderCalendar();
      this.renderToday();

      const tSuccess = {
        en: `Google Calendar synced successfully! (${googleEvents.length} events loaded)`,
        tr: `Google Takvim başarıyla senkronize edildi! (${googleEvents.length} etkinlik yüklendi)`,
        ar: `تمت مزامنة تقويم جوجل بنجاح! (تم تحميل ${googleEvents.length} من الفعاليات)`
      }[lang] || `Google Calendar synced successfully! (${googleEvents.length} events loaded)`;
      
      showStatus(tSuccess, 'success');
    } catch (err) {
      console.error("Google Calendar Sync Error:", err);
      const tError = {
        en: `Google Calendar Sync Error: ${err.message}`,
        tr: `Google Takvim Senkronizasyon Hatası: ${err.message}`,
        ar: `خطأ في مزامنة تقويم جوجل: ${err.message}`
      }[lang] || `Google Calendar Sync Error: ${err.message}`;
      showStatus(tError, 'error');
    }
  },

  renderCalendar() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeDateKey = formatDateKey(STATE.activeDate);

    const dayLabel = document.getElementById('calendar-active-day');
    if (dayLabel) dayLabel.textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    const dateInput = document.getElementById('cal-date-input');
    if (dateInput) dateInput.value = activeDateKey;

    const container = this.dom.calendarTimelineEvents;
    if (!container) return;
    container.innerHTML = '';

    const events = STATE.calendar
      .filter(e => e.date === activeDateKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (events.length === 0) {
      container.innerHTML = `<p class="timeline-empty">${dict.calendar_empty}</p>`;
      return;
    }

    // Show the span of hours from the first to the last event, whatever time of day they are.
    const hours = events.map(e => parseInt(e.startTime, 10));
    for (let h = Math.min(...hours); h <= Math.max(...hours); h++) {
      const hourStr = String(h).padStart(2, '0');
      const row = document.createElement('div');
      row.className = 'timeline-hour-row';
      row.innerHTML = `<div class="timeline-hour-label">${hourStr}:00</div><div class="timeline-events-placeholder"></div>`;
      const slot = row.querySelector('.timeline-events-placeholder');

      events.filter(e => e.startTime.startsWith(hourStr)).forEach(e => {
        const card = document.createElement('div');
        card.className = 'timeline-event-card';
        card.innerHTML = `
          <div class="event-info">
            <h4>${escapeHTML(e.title)}</h4>
            ${e.desc ? `<p>${escapeHTML(e.desc)}</p>` : ''}
          </div>
          <div class="event-meta">
            <span class="event-time" dir="ltr">${escapeHTML(e.startTime)} – ${escapeHTML(e.endTime)}</span>
            ${e.isLocal ? `<button type="button" class="delete-event-btn" aria-label="${dict.journal_delete}">×</button>` : ''}
          </div>
        `;
        if (e.isLocal) {
          card.querySelector('.delete-event-btn').addEventListener('click', () => {
            STATE.calendar = STATE.calendar.filter(x => x.id !== e.id);
            StorageManager.saveCalendar();
            this.renderCalendar();
            this.renderToday();
          });
        }
        slot.appendChild(card);
      });
      container.appendChild(row);
    }
  }
};

// Run when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  UIController.init();

  // Offline shell for the web version; the Capacitor app already ships its files locally.
  // Also inside the Android app, which loads the live site: it then opens offline too.
  if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname !== 'localhost') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker registration failed:', e));
  }

  // The phone app stays in memory for days and never reloads by itself. Coming back after a
  // minute away, it checks whether a newer version is live and reloads into it.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 60000 || location.protocol !== 'https:') return;
    try {
      const html = await (await fetch('./', { cache: 'no-store' })).text();
      const live = (html.match(/app\.js\?v=([\d.]+)/) || [])[1];
      const mine = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').split('v=')[1];
      if (live && mine && live !== mine) location.reload();
    } catch (e) { /* offline: keep what is open */ }
  });
});
