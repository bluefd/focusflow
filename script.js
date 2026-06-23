/* ═══════════════════════════════════════════════════════════════
   FOCUSFLOW — script.js
   Satu file JavaScript lengkap untuk semua fitur aplikasi.
   Tidak perlu npm, tidak perlu build step.
   Struktur: Storage → State → Timer → Tasks → Habits →
             Insights → Home → Onboarding → Nav → Boot
═══════════════════════════════════════════════════════════════ */

'use strict';

/* ─────────────────────────────────────────────────────────────
   1. STORAGE — Semua akses localStorage terpusat di sini
───────────────────────────────────────────────────────────── */
const Storage = (() => {
  const K = {
    ONBOARDED:   'ff_onboarded',
    USER_NAME:   'ff_user_name',
    TASKS:       'ff_tasks',
    HABITS:      'ff_habits',
    SESSIONS:    'ff_sessions',
    STREAK:      'ff_streak',
    SETTINGS:    'ff_settings',
    THEME:       'ff_theme',
  };

  function get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function remove(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  /* Settings schema dengan nilai default */
  const defaultSettings = {
    durations: { focus: 25, shortBreak: 5, longBreak: 15 },
    dailyGoal: 6,
    soundEnabled: true,
    autoAdvance: false,
  };

  function getSettings() {
    return Object.assign({}, defaultSettings, get(K.SETTINGS, {}));
  }
  function saveSettings(s) { set(K.SETTINGS, s); }

  function getTasks()      { return get(K.TASKS,    []); }
  function saveTasks(v)    { set(K.TASKS,    v); }
  function getHabits()     { return get(K.HABITS,   defaultHabits()); }
  function saveHabits(v)   { set(K.HABITS,   v); }
  function getSessions()   { return get(K.SESSIONS, []); }
  function saveSessions(v) { set(K.SESSIONS, v); }
  function getStreak()     { return get(K.STREAK, { count:0, longest:0, lastDate:null }); }
  function saveStreak(v)   { set(K.STREAK, v); }

  function defaultHabits() {
    return [
      { id:'h1', name:'Meditasi pagi',      streak:0, datesCompleted:[] },
      { id:'h2', name:'Review malam',       streak:0, datesCompleted:[] },
      { id:'h3', name:'Olahraga 15 menit',  streak:0, datesCompleted:[] },
    ];
  }

  function todayStr() { return new Date().toISOString().slice(0,10); }

  function sessionsToday() {
    const t = todayStr();
    return getSessions().filter(s => s.type === 'focus' && s.completed && s.date === t);
  }

  function appendSession(sess) {
    const list = getSessions();
    list.push(sess);
    saveSessions(list);
  }

  return { K, get, set, remove, getSettings, saveSettings,
           getTasks, saveTasks, getHabits, saveHabits,
           getSessions, saveSessions, getStreak, saveStreak,
           todayStr, sessionsToday, appendSession };
})();

/* ─────────────────────────────────────────────────────────────
   2. UTILITIES — Fungsi pembantu umum
───────────────────────────────────────────────────────────── */
const Utils = (() => {
  let toastTimer = null;

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  }

  function fmt2(n) { return String(n).padStart(2,'0'); }

  function fmtTime(seconds) {
    return `${fmt2(Math.floor(seconds/60))}:${fmt2(seconds%60)}`;
  }

  function fmtDuration(minutes) {
    if (minutes < 60) return `${minutes}m`;
    const h = Math.floor(minutes/60), m = minutes%60;
    return m ? `${h}j ${m}m` : `${h}j`;
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function toast(msg, duration = 2400) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  function greetingText() {
    const h = new Date().getHours();
    if (h < 5)  return 'Selamat malam 🌙';
    if (h < 12) return 'Selamat pagi ☀️';
    if (h < 15) return 'Selamat siang 🌤';
    if (h < 19) return 'Selamat sore 🌅';
    return 'Selamat malam 🌙';
  }

  function fmtDateLong(date = new Date()) {
    return date.toLocaleDateString('id-ID', {
      weekday:'long', day:'numeric', month:'long', year:'numeric'
    });
  }

  function fmtTimeShort(ts) {
    return new Date(ts).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' });
  }

  /* Audio beep menggunakan Web Audio API */
  function playBeep(type = 'focus') {
    try {
      const ctx  = new (window.AudioContext || window.webkitAudioContext)();
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'focus') {
        /* Dua nada naik — penanda selesai fokus */
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1108, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
        osc.start(); osc.stop(ctx.currentTime + 0.7);
      } else {
        /* Satu nada rendah — penanda istirahat selesai */
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.start(); osc.stop(ctx.currentTime + 0.5);
      }
    } catch {}
  }

  /* Haptic (hanya di perangkat yang mendukung) */
  function vibrate(pattern = [40]) {
    try { navigator.vibrate && navigator.vibrate(pattern); } catch {}
  }

  return { uid, fmt2, fmtTime, fmtDuration, escHtml, toast,
           greetingText, fmtDateLong, fmtTimeShort, playBeep, vibrate };
})();

/* ─────────────────────────────────────────────────────────────
   3. QUOTES — Kutipan motivasi yang dirotasi setiap hari
───────────────────────────────────────────────────────────── */
const QUOTES = [
  { text: 'Fokus adalah seni menolak hal-hal yang tidak penting.', author: 'Warren Buffett' },
  { text: 'Kesuksesan bukan tentang bekerja keras; ini tentang bekerja cerdas.', author: 'Steve Jobs' },
  { text: 'Satu-satunya cara melakukan pekerjaan luar biasa adalah dengan mencintai apa yang kamu lakukan.', author: 'Steve Jobs' },
  { text: 'Setiap ahli dulunya seorang pemula.', author: 'Helen Hayes' },
  { text: 'Disiplin adalah jembatan antara tujuan dan pencapaian.', author: 'Jim Rohn' },
  { text: 'Waktu yang kamu nikmati terbuang bukan waktu yang sia-sia.', author: 'Bertrand Russell' },
  { text: 'Mulailah dari mana kamu berada. Gunakan apa yang kamu miliki. Lakukan apa yang kamu bisa.', author: 'Arthur Ashe' },
  { text: 'Produktivitas tidak pernah kecelakaan. Ini selalu hasil dari komitmen terhadap keunggulan.', author: 'Paul J. Meyer' },
  { text: 'Kerjakan satu hal sekaligus dan kerjakan dengan baik.', author: 'Steve Jobs' },
  { text: 'Tidak ada yang lebih melemahkan produktivitas daripada mencoba melakukan dua hal sekaligus.', author: 'Naval Ravikant' },
];

/* ─────────────────────────────────────────────────────────────
   4. THEME — Toggle dark/light mode
───────────────────────────────────────────────────────────── */
const Theme = (() => {
  let dark = Storage.get(Storage.K.THEME, 'dark') !== 'light';

  function apply() {
    document.body.classList.toggle('dark',  dark);
    document.body.classList.toggle('light', !dark);
    document.getElementById('icon-moon')?.classList.toggle('hidden',  dark);
    document.getElementById('icon-sun')?.classList.toggle('hidden',  !dark);
  }

  function toggle() {
    dark = !dark;
    Storage.set(Storage.K.THEME, dark ? 'dark' : 'light');
    apply();
  }

  apply();
  document.getElementById('btn-theme')?.addEventListener('click', toggle);

  return { apply };
})();

/* ─────────────────────────────────────────────────────────────
   5. TIMER — Pomodoro engine lengkap
───────────────────────────────────────────────────────────── */
const Timer = (() => {
  /* Tipe sesi dan warna gradient */
  const SESSION_META = {
    focus:      { label:'FOKUS',             labelBtn:'Fokus',             grad:'tg-focus',      cls:'',           break:false },
    shortBreak: { label:'ISTIRAHAT SINGKAT', labelBtn:'Istirahat Singkat', grad:'tg-shortBreak', cls:'break-mode', break:true  },
    longBreak:  { label:'ISTIRAHAT PANJANG', labelBtn:'Istirahat Panjang', grad:'tg-longBreak',  cls:'long-mode',  break:true  },
  };

  /* State timer */
  let state = {
    type:          'focus',
    remaining:     0,       // detik tersisa
    total:         0,       // total detik sesi ini
    running:       false,
    interval:      null,
    sessionCount:  0,       // sesi fokus yang sudah selesai dalam siklus (0–3)
    totalFocusDone:0,       // total fokus selesai hari ini
    settings:      Storage.getSettings(),
  };

  /* ── Elemen DOM ── */
  const $ = id => document.getElementById(id);
  const els = {
    time:      $('t-time'),
    type:      $('t-session-type'),
    info:      $('t-session-info'),
    progress:  $('t-progress'),
    dot:       $('t-dot'),
    play:      $('t-play'),
    playIcon:  $('play-icon'),
    pauseIcon: $('pause-icon'),
    tbTime:    $('tb-time'),
    tbType:    $('tb-type'),
    banner:    $('home-timer-banner'),
    appBg:     $('app-bg'),
    stepFocus: $('step-focus'),
    stepShort: $('step-short'),
    stepLong:  $('step-long'),
    stepGoal:  $('step-goal'),
  };

  /* Keliling lingkaran r=145 */
  const CIRC = 2 * Math.PI * 145; // ≈ 911.1

  function loadSettings() {
    state.settings = Storage.getSettings();
    els.stepFocus.textContent = state.settings.durations.focus;
    els.stepShort.textContent = state.settings.durations.shortBreak;
    els.stepLong.textContent  = state.settings.durations.longBreak;
    els.stepGoal.textContent  = state.settings.dailyGoal;
    $('toggle-sound').checked = state.settings.soundEnabled;
    $('toggle-auto').checked  = state.settings.autoAdvance;
  }

  function durationOf(type) {
    const map = { focus:'focus', shortBreak:'shortBreak', longBreak:'longBreak' };
    return state.settings.durations[map[type]] * 60;
  }

  /* ── Render tampilan ── */
  function render() {
    const meta   = SESSION_META[state.type];
    const pct    = state.total > 0 ? 1 - state.remaining / state.total : 0;
    const offset = CIRC * (1 - pct);

    /* Waktu */
    els.time.textContent = Utils.fmtTime(state.remaining);
    if (els.tbTime) els.tbTime.textContent = Utils.fmtTime(state.remaining);

    /* Label */
    els.type.textContent = meta.label;
    if (els.tbType) els.tbType.textContent = meta.labelBtn;

    /* Info sesi */
    const focusInCycle = state.sessionCount % 4;
    const remaining4   = 4 - focusInCycle;
    els.info.textContent = state.type === 'focus'
      ? `Sesi ${state.sessionCount + 1} · ${remaining4} lagi sebelum istirahat panjang`
      : meta.label;

    /* Ring SVG progress */
    els.progress.style.strokeDasharray  = CIRC;
    els.progress.style.strokeDashoffset = offset;
    els.progress.setAttribute('stroke', `url(#${meta.grad})`);

    /* Titik di ujung ring */
    const angle = pct * 360 - 90;
    const r     = 145;
    const cx    = 170 + r * Math.cos(angle * Math.PI / 180);
    const cy    = 170 + r * Math.sin(angle * Math.PI / 180);
    els.dot.setAttribute('cx', cx.toFixed(2));
    els.dot.setAttribute('cy', cy.toFixed(2));
    els.dot.setAttribute('fill', pct > 0.01 ? (meta.break ? '#30D158' : '#007AFF') : 'transparent');

    /* Play/Pause icon */
    els.playIcon.classList.toggle('hidden',  state.running);
    els.pauseIcon.classList.toggle('hidden', !state.running);

    /* Warna tombol play */
    els.play.className = `t-ctrl t-play ${meta.cls}`;

    /* Background glow ambien */
    if (els.appBg) {
      els.appBg.className = `app-bg${meta.cls ? ' ' + meta.cls : ''}`;
    }

    /* Banner home */
    if (els.banner) {
      els.banner.classList.toggle('hidden', !state.running);
    }

    /* Dots sesi (4 titik visual) */
    const dots = document.querySelectorAll('.sdot');
    dots.forEach((d, i) => {
      const cycle = state.sessionCount % 4;
      d.classList.remove('done','curr');
      if (i < cycle)  d.classList.add('done');
      if (i === cycle && state.type === 'focus') d.classList.add('curr');
    });

    /* Sync dengan Home */
    Home.refreshGoal();
  }

  /* ── Tick setiap detik ── */
  function tick() {
    if (state.remaining <= 0) {
      onComplete();
      return;
    }
    state.remaining--;

    /* Animasi kecil pada angka saat detik berubah */
    els.time.classList.remove('tick');
    requestAnimationFrame(() => els.time.classList.add('tick'));

    /* Update page title */
    document.title = `${Utils.fmtTime(state.remaining)} — ${SESSION_META[state.type].label} | FocusFlow`;

    render();
  }

  /* ── Sesi selesai ── */
  function onComplete() {
    clearInterval(state.interval);
    state.interval = null;
    state.running  = false;
    state.remaining = 0;
    render();

    const isBreak = SESSION_META[state.type].break;

    /* Suara */
    if (state.settings.soundEnabled) {
      Utils.playBeep(isBreak ? 'break' : 'focus');
    }

    /* Haptic */
    Utils.vibrate([60, 30, 60]);

    /* Catat sesi jika fokus */
    if (!isBreak) {
      state.sessionCount++;
      Storage.appendSession({
        id:        Utils.uid(),
        type:      'focus',
        completed: true,
        date:      Storage.todayStr(),
        ts:        Date.now(),
        minutes:   state.settings.durations.focus,
      });
      Streak.update();
      Home.refresh();
    }

    /* Tampilkan modal */
    showCompleteModal();

    /* Auto advance jika diaktifkan */
    if (state.settings.autoAdvance) {
      setTimeout(() => {
        document.getElementById('modal-complete').classList.add('hidden');
        advancePhase();
      }, 3000);
    }
  }

  function showCompleteModal() {
    const isBreak = SESSION_META[state.type].break;
    const modal   = document.getElementById('modal-complete');
    const art     = document.getElementById('modal-art');
    const title   = document.getElementById('modal-title');
    const body    = document.getElementById('modal-body');

    if (isBreak) {
      art.textContent   = '⚡';
      title.textContent = 'Istirahat Selesai!';
      body.textContent  = 'Waktunya fokus lagi. Kamu bisa!';
    } else {
      const msgs = [
        'Luar biasa! Istirahat sebentar ya.',
        'Kerja bagus! Saatnya recharge.',
        'Fokus yang hebat! Nikmati istirahatmu.',
        'Satu sesi lagi selesai. Kamu keren!',
      ];
      art.textContent   = '🎉';
      title.textContent = 'Sesi Fokus Selesai!';
      body.textContent  = msgs[state.sessionCount % msgs.length];
    }

    modal.classList.remove('hidden');
    document.getElementById('modal-ok').onclick = () => {
      modal.classList.add('hidden');
      if (!state.settings.autoAdvance) advancePhase();
    };
  }

  /* Tentukan fase berikutnya */
  function advancePhase() {
    const isBreak = SESSION_META[state.type].break;
    if (isBreak) {
      switchType('focus');
    } else {
      /* Setiap 4 sesi fokus → istirahat panjang */
      switchType(state.sessionCount % 4 === 0 ? 'longBreak' : 'shortBreak');
    }
  }

  /* ── Kontrol publik ── */
  function start() {
    if (state.running) return;
    /* Jika belum diinisialisasi */
    if (state.remaining === 0) switchType(state.type);
    state.running  = true;
    state.interval = setInterval(tick, 1000);
    render();
    Utils.toast('Sesi dimulai — selamat fokus! 🎯');
  }

  function pause() {
    if (!state.running) return;
    clearInterval(state.interval);
    state.interval = null;
    state.running  = false;
    render();
  }

  function reset() {
    pause();
    state.remaining = state.total;
    render();
    document.title = 'FocusFlow';
  }

  function switchType(type) {
    pause();
    state.type      = type;
    state.total     = durationOf(type);
    state.remaining = state.total;

    /* Update pills */
    document.querySelectorAll('.sess-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.type === type);
    });

    render();
  }

  function skipSession() {
    pause();
    const isBreak = SESSION_META[state.type].break;
    switchType(isBreak ? 'focus' :
      (state.sessionCount % 4 === 3 ? 'longBreak' : 'shortBreak'));
    Utils.toast('Sesi dilewati');
  }

  /* ── Stepper untuk pengaturan durasi ── */
  function setupSteppers() {
    document.querySelectorAll('.step-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const s   = Storage.getSettings();
        const tgt = btn.dataset.target;
        const dir = parseInt(btn.dataset.dir);

        if (tgt === 'dailyGoal') {
          s.dailyGoal = Math.max(1, Math.min(20, s.dailyGoal + dir));
          document.getElementById('step-goal').textContent = s.dailyGoal;
        } else {
          const limits = { focus:[1,120], shortBreak:[1,30], longBreak:[1,60] };
          const [mn,mx] = limits[tgt];
          s.durations[tgt] = Math.max(mn, Math.min(mx, s.durations[tgt] + dir));
          const elMap = { focus:'step-focus', shortBreak:'step-short', longBreak:'step-long' };
          document.getElementById(elMap[tgt]).textContent = s.durations[tgt];
          /* Reset timer jika tipe yang bersangkutan sedang aktif */
          if (tgt === state.type) { state.total = s.durations[tgt]*60; if(!state.running) state.remaining = state.total; }
        }

        Storage.saveSettings(s);
        state.settings = s;
        render();
      });
    });

    $('toggle-sound').addEventListener('change', e => {
      const s = Storage.getSettings();
      s.soundEnabled = e.target.checked;
      Storage.saveSettings(s);
      state.settings = s;
    });

    $('toggle-auto').addEventListener('change', e => {
      const s = Storage.getSettings();
      s.autoAdvance = e.target.checked;
      Storage.saveSettings(s);
      state.settings = s;
    });
  }

  function $ (id) { return document.getElementById(id); }

  /* ── Init ── */
  function init() {
    loadSettings();
    switchType('focus');

    $('t-play').addEventListener('click', () => state.running ? pause() : start());
    $('t-reset').addEventListener('click', reset);
    $('t-skip').addEventListener('click', skipSession);

    document.querySelectorAll('.sess-pill').forEach(p => {
      p.addEventListener('click', () => switchType(p.dataset.type));
    });

    setupSteppers();
  }

  return { init, start, pause, reset, switchType, isRunning: () => state.running,
           getType: () => state.type, getRemaining: () => state.remaining };
})();

/* ─────────────────────────────────────────────────────────────
   6. STREAK — Hitung dan simpan streak harian
───────────────────────────────────────────────────────────── */
const Streak = (() => {
  function update() {
    const today    = Storage.todayStr();
    const streak   = Storage.getStreak();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr     = yesterday.toISOString().slice(0,10);

    if (streak.lastDate === today) return; /* sudah diupdate hari ini */

    let newCount;
    if (streak.lastDate === yStr) {
      newCount = (streak.count || 0) + 1;  /* lanjut streak */
    } else {
      newCount = 1;                          /* streak baru */
    }

    const longest = Math.max(newCount, streak.longest || 0);
    Storage.saveStreak({ count: newCount, longest, lastDate: today });
  }

  function get() { return Storage.getStreak(); }

  return { update, get };
})();

/* ─────────────────────────────────────────────────────────────
   7. TASKS — CRUD Tugas lengkap
───────────────────────────────────────────────────────────── */
const Tasks = (() => {
  let tasks     = [];
  let filter    = 'all';
  let sortMode  = 'date';
  let priority  = 'medium';
  let searchVal = '';

  const PRIORITY_ORDER = { high:0, medium:1, low:2 };

  /* ── Muat data ── */
  function load() { tasks = Storage.getTasks(); }
  function save() { Storage.saveTasks(tasks); }

  /* ── Filter + Sort ── */
  function getVisible() {
    let list = [...tasks];

    /* Filter */
    if (filter === 'active')    list = list.filter(t => !t.done);
    if (filter === 'completed') list = list.filter(t =>  t.done);
    if (filter === 'high')      list = list.filter(t => t.priority === 'high');

    /* Search */
    if (searchVal) {
      const q = searchVal.toLowerCase();
      list = list.filter(t => t.text.toLowerCase().includes(q));
    }

    /* Sort */
    if (sortMode === 'priority') {
      list.sort((a,b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    } else if (sortMode === 'name') {
      list.sort((a,b) => a.text.localeCompare(b.text));
    } else {
      list.sort((a,b) => b.createdAt - a.createdAt);
    }

    return list;
  }

  /* ── Counts ── */
  function updateCounts() {
    const all  = tasks.length;
    const done = tasks.filter(t => t.done).length;
    const act  = all - done;
    const high = tasks.filter(t => t.priority === 'high' && !t.done).length;
    document.getElementById('fc-all').textContent    = all;
    document.getElementById('fc-active').textContent = act;
    document.getElementById('fc-done').textContent   = done;
    document.getElementById('fc-high').textContent   = high;
    return { all, done, act };
  }

  /* ── Render daftar tugas ── */
  function renderList() {
    const list    = getVisible();
    const $list   = document.getElementById('task-list');
    const $empty  = document.getElementById('task-empty');
    const $emTitle= document.getElementById('empty-title');

    updateCounts();

    if (list.length === 0) {
      $list.innerHTML = '';
      $empty.classList.remove('hidden');
      const msgs = {
        all:       'Kanvas kamu kosong',
        active:    'Tidak ada tugas aktif',
        completed: 'Belum ada tugas selesai',
        high:      'Tidak ada tugas prioritas tinggi',
      };
      $emTitle.textContent = msgs[filter] || 'Tidak ada tugas';
      return;
    }

    $empty.classList.add('hidden');
    $list.innerHTML = '';

    list.forEach(task => {
      const el = buildTaskEl(task);
      $list.appendChild(el);
    });
  }

  /* ── Buat elemen HTML tugas ── */
  function buildTaskEl(task) {
    const el = document.createElement('div');
    el.className = `task-item p-${task.priority}${task.done ? ' done' : ''}`;
    el.dataset.id = task.id;

    const dateStr = task.dueDate
      ? `<span class="task-date">📅 ${task.dueDate}</span>` : '';

    const priorityLabels = { high:'Tinggi', medium:'Sedang', low:'Rendah' };

    el.innerHTML = `
      <button class="task-check-btn${task.done ? ' checked' : ''}"
        aria-label="${task.done ? 'Batalkan' : 'Selesaikan'} tugas">
        <svg viewBox="0 0 14 14" width="14" fill="none">
          <path d="M2 7l4 4 6-6" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <div class="task-body">
        <div class="task-text${task.done ? ' done' : ''}">${Utils.escHtml(task.text)}</div>
        <div class="task-meta">
          <span class="task-priority-tag ${task.priority}">${priorityLabels[task.priority]}</span>
          ${dateStr}
        </div>
      </div>
      <div class="task-actions">
        <button class="task-action-btn" data-action="delete" aria-label="Hapus tugas" title="Hapus">
          <svg viewBox="0 0 24 24" width="14" fill="none">
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    `;

    /* Event: centang/hapus */
    el.querySelector('.task-check-btn').addEventListener('click', () => toggleTask(task.id));
    el.querySelector('[data-action="delete"]').addEventListener('click', () => deleteTask(task.id));

    return el;
  }

  /* ── CRUD ── */
  function addTask() {
    const input    = document.getElementById('task-input');
    const dateInput= document.getElementById('task-date');
    const text     = input.value.trim();
    if (!text) { input.focus(); Utils.toast('Tulis nama tugas dulu!'); return; }

    const task = {
      id:        Utils.uid(),
      text,
      priority,
      done:      false,
      dueDate:   dateInput.value || null,
      createdAt: Date.now(),
      doneAt:    null,
    };

    tasks.unshift(task);
    save();

    input.value    = '';
    dateInput.value= '';

    renderList();
    Home.refresh();
    Utils.toast('Tugas ditambahkan ✓');
    Utils.vibrate([30]);
  }

  function toggleTask(id) {
    const t = tasks.find(t => t.id === id);
    if (!t) return;
    t.done   = !t.done;
    t.doneAt = t.done ? Date.now() : null;
    save();
    renderList();
    Home.refresh();
    Insights.refresh();
    if (t.done) Utils.vibrate([40]);
  }

  function deleteTask(id) {
    const el = document.querySelector(`[data-id="${id}"]`);
    if (el) {
      el.classList.add('removing');
      setTimeout(() => {
        tasks = tasks.filter(t => t.id !== id);
        save();
        renderList();
        Home.refresh();
        Insights.refresh();
      }, 300);
    }
  }

  function clearCompleted() {
    const before = tasks.length;
    tasks = tasks.filter(t => !t.done);
    save();
    renderList();
    Home.refresh();
    Insights.refresh();
    const removed = before - tasks.length;
    Utils.toast(removed > 0 ? `${removed} tugas selesai dihapus` : 'Tidak ada tugas selesai');
  }

  function markAllDone() {
    tasks.forEach(t => {
      if (!t.done) { t.done = true; t.doneAt = Date.now(); }
    });
    save();
    renderList();
    Home.refresh();
    Insights.refresh();
    Utils.toast('Semua tugas ditandai selesai ✓');
  }

  /* ── Priority selector ── */
  function setupPriorityPills() {
    document.querySelectorAll('.p-pill').forEach(p => {
      p.addEventListener('click', () => {
        priority = p.dataset.val;
        document.querySelectorAll('.p-pill').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
      });
    });
  }

  /* ── Filter tabs ── */
  function setupFilters() {
    document.querySelectorAll('.f-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        filter = tab.dataset.filter;
        document.querySelectorAll('.f-tab').forEach(x => x.classList.remove('active'));
        tab.classList.add('active');
        renderList();
      });
    });
  }

  /* ── Sort ── */
  function setupSort() {
    document.querySelectorAll('.sort-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sortMode = btn.dataset.sort;
        document.querySelectorAll('.sort-btn').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        renderList();
      });
    });
  }

  /* ── Search ── */
  function setupSearch() {
    document.getElementById('task-search').addEventListener('input', e => {
      searchVal = e.target.value.trim();
      renderList();
    });
  }

  function init() {
    load();

    document.getElementById('btn-add-task').addEventListener('click', addTask);
    document.getElementById('task-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') addTask();
    });

    document.getElementById('btn-clear-done').addEventListener('click', clearCompleted);
    document.getElementById('btn-check-all').addEventListener('click', markAllDone);

    setupPriorityPills();
    setupFilters();
    setupSort();
    setupSearch();

    renderList();
  }

  return { init, renderList, getTasks: () => tasks };
})();

/* ─────────────────────────────────────────────────────────────
   8. HABITS — Kebiasaan harian dengan streak
───────────────────────────────────────────────────────────── */
const Habits = (() => {
  let habits = [];

  function load()  { habits = Storage.getHabits(); }
  function save()  { Storage.saveHabits(habits); }

  function today() { return Storage.todayStr(); }

  function isCompletedToday(h) {
    return h.datesCompleted && h.datesCompleted.includes(today());
  }

  function render() {
    const $list  = document.getElementById('habit-list');
    const $empty = document.getElementById('habit-empty');

    if (habits.length === 0) {
      $list.innerHTML = '';
      $empty.classList.remove('hidden');
      return;
    }
    $empty.classList.add('hidden');
    $list.innerHTML = '';

    habits.forEach(h => {
      const done = isCompletedToday(h);
      const el   = document.createElement('div');
      el.className = 'habit-item';
      el.dataset.id = h.id;

      el.innerHTML = `
        <button class="habit-check-btn${done ? ' done' : ''}" aria-label="Toggle kebiasaan">
          ${done ? '✓' : ''}
        </button>
        <div class="habit-info">
          <div class="habit-name">${Utils.escHtml(h.name)}</div>
          <div class="habit-streak">${h.streak} hari streak</div>
        </div>
        ${h.streak > 0 ? `<span class="habit-badge">🔥 ${h.streak}</span>` : ''}
        <button class="habit-del" aria-label="Hapus kebiasaan" title="Hapus">×</button>
      `;

      el.querySelector('.habit-check-btn').addEventListener('click', () => toggle(h.id));
      el.querySelector('.habit-del').addEventListener('click',       () => deleteHabit(h.id));

      $list.appendChild(el);
    });
  }

  function toggle(id) {
    const h = habits.find(h => h.id === id);
    if (!h) return;
    const t = today();
    h.datesCompleted = h.datesCompleted || [];

    if (h.datesCompleted.includes(t)) {
      h.datesCompleted = h.datesCompleted.filter(d => d !== t);
      h.streak = Math.max(0, h.streak - 1);
      Utils.toast(`"${h.name}" dibatalkan`);
    } else {
      h.datesCompleted.push(t);
      h.streak = (h.streak || 0) + 1;
      Utils.toast(`"${h.name}" selesai! 🎉`);
      Utils.vibrate([30]);
    }

    save();
    render();
  }

  function addHabit() {
    const input = document.getElementById('habit-input');
    const name  = input.value.trim();
    if (!name) { input.focus(); Utils.toast('Tulis nama kebiasaan dulu!'); return; }

    habits.push({ id: Utils.uid(), name, streak:0, datesCompleted:[] });
    input.value = '';
    save();
    render();
    Utils.toast('Kebiasaan ditambahkan ✓');
  }

  function deleteHabit(id) {
    habits = habits.filter(h => h.id !== id);
    save();
    render();
    Utils.toast('Kebiasaan dihapus');
  }

  function init() {
    load();

    document.getElementById('btn-add-habit').addEventListener('click', addHabit);
    document.getElementById('habit-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') addHabit();
    });

    render();
  }

  return { init, render };
})();

/* ─────────────────────────────────────────────────────────────
   9. INSIGHTS — Statistik dan visualisasi
───────────────────────────────────────────────────────────── */
const Insights = (() => {
  let period = 7; /* hari yang ditampilkan */

  const DAYS_ID = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];

  /* Ambil semua sesi dalam N hari terakhir */
  function getSessions(days) {
    const sessions = Storage.getSessions();
    if (days === 'all') return sessions;
    const cutoff = Date.now() - days * 86400000;
    return sessions.filter(s => s.ts > cutoff);
  }

  /* ── Refresh seluruh tampilan insights ── */
  function refresh() {
    const sessions  = getSessions(period);
    const focusSess = sessions.filter(s => s.type === 'focus' && s.completed);
    const tasks     = Tasks.getTasks();
    const streak    = Streak.get();

    /* Stat tiles */
    const totalMin = focusSess.reduce((a,s) => a + (s.minutes || 25), 0);
    document.getElementById('ins-total-time').textContent = Utils.fmtDuration(totalMin);
    document.getElementById('ins-sessions').textContent   = focusSess.length;
    document.getElementById('ins-streak').textContent     = streak.count || 0;
    document.getElementById('ins-longest').textContent    = streak.longest || 0;

    renderBarChart(focusSess);
    renderCompletion(tasks);
    renderPeakHour(sessions);
    renderHeatmap();
    renderSessionLog(sessions);
  }

  /* ── Bar chart mingguan ── */
  function renderBarChart(focusSess) {
    const $chart = document.getElementById('bar-chart');
    const $total = document.getElementById('chart-total');
    $chart.innerHTML = '';

    /* Hitung per hari (7 hari terakhir) */
    const counts = [];
    const labels = [];
    const todayDate = new Date().toISOString().slice(0,10);

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0,10);
      const count = focusSess.filter(s => s.date === key).length;
      counts.push({ key, count, isToday: key === todayDate });
      labels.push(DAYS_ID[d.getDay()]);
    }

    const max = Math.max(...counts.map(c => c.count), 1);
    $total.textContent = `${counts.reduce((a,c) => a+c.count,0)} sesi`;

    counts.forEach((c, i) => {
      const pct  = (c.count / max) * 100;
      const h    = Math.max(4, Math.round(pct * 1.1));

      const col  = document.createElement('div');
      col.className = 'bc-col';
      col.innerHTML = `
        <div class="bc-bar${c.isToday ? ' today' : ''}"
          style="height:${h}px" data-val="${c.count || ''}">
        </div>
        <span class="bc-label">${labels[i]}</span>
      `;
      $chart.appendChild(col);
    });
  }

  /* ── Donut penyelesaian tugas ── */
  function renderCompletion(tasks) {
    const done   = tasks.filter(t => t.done).length;
    const total  = tasks.length;
    const rate   = total > 0 ? done / total : 0;
    const circ   = 238.8;
    const offset = circ * (1 - rate);

    document.getElementById('comp-ring').style.strokeDashoffset = offset;
    document.getElementById('comp-pct').textContent    = `${Math.round(rate * 100)}%`;
    document.getElementById('comp-done').textContent   = done;
    document.getElementById('comp-active').textContent = total - done;

    const msgs = rate >= 0.9 ? 'Luar biasa! 🏆' :
                 rate >= 0.7 ? 'Kerja bagus! 💪' :
                 rate >= 0.5 ? 'Terus semangat! ⚡' : 'Kamu bisa! 🎯';
    document.getElementById('comp-msg').textContent = msgs;
  }

  /* ── Jam fokus puncak ── */
  function renderPeakHour(sessions) {
    const focus  = sessions.filter(s => s.type === 'focus' && s.completed && s.ts);
    const $time  = document.getElementById('peak-time');
    const $sub   = document.getElementById('peak-sub');

    if (focus.length === 0) {
      $time.textContent = '—';
      $sub.textContent  = 'Selesaikan lebih banyak sesi untuk mengetahui waktu terbaikmu';
      return;
    }

    const hours = new Array(24).fill(0);
    focus.forEach(s => { hours[new Date(s.ts).getHours()]++; });
    const peak = hours.indexOf(Math.max(...hours));

    const ampm = peak < 12 ? 'pagi' : peak < 15 ? 'siang' : peak < 19 ? 'sore' : 'malam';
    $time.textContent = `${Utils.fmt2(peak)}:00 ${ampm}`;
    $sub.textContent  = `Kamu paling produktif di jam ini (${hours[peak]} sesi)`;
  }

  /* ── Heatmap 35 hari ── */
  function renderHeatmap() {
    const $hm       = document.getElementById('heatmap');
    const sessions  = Storage.getSessions().filter(s => s.type==='focus' && s.completed);
    const countByDay= {};

    sessions.forEach(s => {
      countByDay[s.date] = (countByDay[s.date] || 0) + 1;
    });

    $hm.innerHTML = '';

    /* 5 minggu × 7 hari */
    for (let week = 4; week >= 0; week--) {
      const col = document.createElement('div');
      col.className = 'hm-week';
      for (let day = 0; day < 7; day++) {
        const d = new Date();
        d.setDate(d.getDate() - (week * 7 + (6 - day)));
        const key   = d.toISOString().slice(0,10);
        const count = countByDay[key] || 0;
        const lv    = count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;

        const cell = document.createElement('div');
        cell.className = `hm-cell lv${lv}`;
        cell.title     = `${key}: ${count} sesi`;
        col.appendChild(cell);
      }
      $hm.appendChild(col);
    }
  }

  /* ── Log sesi ── */
  function renderSessionLog(sessions) {
    const $log = document.getElementById('session-log');
    $log.innerHTML = '';

    const latest = [...sessions].reverse().slice(0, 15);

    if (latest.length === 0) {
      $log.innerHTML = '<div class="log-empty">Belum ada sesi tercatat</div>';
      return;
    }

    latest.forEach(s => {
      const isBreak = s.type !== 'focus';
      const label   = isBreak ? 'Istirahat' : `Fokus ${s.minutes || 25} menit`;
      const time    = s.ts ? Utils.fmtTimeShort(s.ts) : '';
      const dateStr = s.date ? s.date.slice(5) : '';

      const el = document.createElement('div');
      el.className = 'log-item';
      el.innerHTML = `
        <span class="log-dot ${isBreak ? 'break' : 'focus'}"></span>
        <span class="log-label">${label}</span>
        <span class="log-time">${dateStr} ${time}</span>
      `;
      $log.appendChild(el);
    });
  }

  /* ── Hapus semua sesi ── */
  function clearSessions() {
    if (!confirm('Hapus semua riwayat sesi? Tindakan ini tidak bisa dibatalkan.')) return;
    Storage.saveSessions([]);
    refresh();
    Utils.toast('Riwayat sesi dihapus');
  }

  function init() {
    /* Period tabs */
    document.querySelectorAll('.period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const val = tab.dataset.period;
        period = val === 'all' ? 'all' : parseInt(val);
        document.querySelectorAll('.period-tab').forEach(x => x.classList.remove('active'));
        tab.classList.add('active');
        refresh();
      });
    });

    document.getElementById('btn-clear-sessions').addEventListener('click', clearSessions);
  }

  return { init, refresh };
})();

/* ─────────────────────────────────────────────────────────────
   10. HOME — Dashboard utama
───────────────────────────────────────────────────────────── */
const Home = (() => {
  function refresh() {
    const name     = Storage.get(Storage.K.USER_NAME, '') || 'Pengguna';
    const streak   = Streak.get();
    const settings = Storage.getSettings();
    const sessToday= Storage.sessionsToday().length;
    const tasks    = Tasks.getTasks();
    const done     = tasks.filter(t => t.done).length;

    /* Greeting */
    document.getElementById('greeting-sub').textContent  = Utils.greetingText();
    document.getElementById('greeting-main').textContent = `Halo, ${name} 👋`;
    document.getElementById('greeting-date').textContent = Utils.fmtDateLong();

    /* Quick stats */
    document.getElementById('qs-streak-val').textContent  = streak.count || 0;
    document.getElementById('qs-session-val').textContent = sessToday;
    document.getElementById('qs-task-val').textContent    = done;

    /* Timer banner */
    const banner = document.getElementById('home-timer-banner');
    if (banner) banner.classList.toggle('hidden', !Timer.isRunning());

    /* Task preview (3 tugas pertama) */
    const $list = document.getElementById('home-task-list');
    const badge = document.getElementById('home-task-badge');
    badge.textContent = `${done}/${tasks.length}`;

    if (tasks.length === 0) {
      $list.innerHTML = '<div class="empty-mini">Belum ada tugas — tambahkan di tab Tugas</div>';
    } else {
      $list.innerHTML = '';
      tasks.slice(0,4).forEach(t => {
        const row = document.createElement('div');
        row.className = 'ht-row';
        row.innerHTML = `
          <svg class="ht-check" viewBox="0 0 24 24" fill="none">
            ${t.done
              ? `<circle cx="12" cy="12" r="10" fill="#30D158"/>
                 <path d="M7.5 12l3.5 3.5 5.5-5.5" stroke="white" stroke-width="2" stroke-linecap="round"/>`
              : `<circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.22)" stroke-width="1.8"/>`
            }
          </svg>
          <span class="ht-text${t.done ? ' done' : ''}">${Utils.escHtml(t.text)}</span>
        `;
        $list.appendChild(row);
      });
      if (tasks.length > 4) {
        const more = document.createElement('div');
        more.className = 'empty-mini';
        more.textContent = `+${tasks.length - 4} tugas lainnya`;
        $list.appendChild(more);
      }
    }

    refreshGoal();
    refreshQuote();
  }

  function refreshGoal() {
    const settings  = Storage.getSettings();
    const sessToday = Storage.sessionsToday().length;
    const goal      = settings.dailyGoal;
    const pct       = Math.min(sessToday / goal, 1);
    const circ      = 264; /* 2π × 42 */
    const offset    = circ * (1 - pct);

    const ring  = document.getElementById('home-goal-ring');
    const num   = document.getElementById('home-goal-num');
    const denom = document.getElementById('home-goal-denom');
    const desc  = document.getElementById('home-goal-desc');
    const cta   = document.getElementById('home-goal-cta');
    const bar   = document.getElementById('home-goal-bar');

    if (ring)  ring.style.strokeDashoffset = offset;
    if (num)   num.textContent = sessToday;
    if (denom) denom.textContent = `/${goal}`;
    if (desc)  desc.textContent = `${sessToday} dari ${goal} sesi selesai`;
    if (cta)   cta.textContent  = pct >= 1 ? '🎉 Target tercapai!' : `${goal - sessToday} sesi lagi`;
    if (bar)   bar.style.width  = `${pct * 100}%`;
  }

  function refreshQuote() {
    const dayIdx   = new Date().getDay();
    const q        = QUOTES[dayIdx % QUOTES.length];
    const $text    = document.getElementById('quote-text');
    const $author  = document.getElementById('quote-author');
    if ($text)   $text.textContent   = `"${q.text}"`;
    if ($author) $author.textContent = `— ${q.author}`;
  }

  function init() {
    /* Klik CTA goal → buka timer */
    document.getElementById('home-goal-cta')?.addEventListener('click', () => Nav.go('timer'));
    refresh();
  }

  return { init, refresh, refreshGoal };
})();

/* ─────────────────────────────────────────────────────────────
   11. ONBOARDING
───────────────────────────────────────────────────────────── */
const Onboarding = (() => {
  let current = 0;
  const total = 3;

  const $slider  = document.getElementById('ob-slider');
  const $dots    = document.querySelectorAll('.ob-dot');
  const $btnNext = document.getElementById('ob-next');
  const $btnSkip = document.getElementById('ob-skip');
  const $nameWrap= document.getElementById('ob-name-wrap');
  const $nameInput = document.getElementById('ob-name');

  function goTo(idx) {
    current = Math.max(0, Math.min(idx, total - 1));
    $slider.style.transform = `translateX(-${current * 100}%)`;
    $dots.forEach((d,i) => d.classList.toggle('active', i === current));

    const isLast = current === total - 1;
    $btnNext.textContent = isLast ? 'Mulai FocusFlow' : 'Lanjut';

    if (isLast) {
      $nameWrap.classList.remove('hidden');
    }
  }

  function finish() {
    const name = $nameInput?.value.trim() || '';
    if (name) Storage.set(Storage.K.USER_NAME, name);
    Storage.set(Storage.K.ONBOARDED, true);
    showApp();
  }

  function next() {
    if (current < total - 1) goTo(current + 1);
    else finish();
  }

  /* Swipe support */
  let startX = 0;
  $slider.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive:true });
  $slider.addEventListener('touchend',   e => {
    const dx = e.changedTouches[0].clientX - startX;
    if (dx < -40) next();
    else if (dx > 40 && current > 0) goTo(current - 1);
  });

  /* Keyboard */
  document.addEventListener('keydown', e => {
    if (document.getElementById('onboarding').classList.contains('hidden')) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter') next();
    if (e.key === 'ArrowLeft' && current > 0) goTo(current - 1);
  });

  $btnNext.addEventListener('click', next);
  $btnSkip.addEventListener('click', finish);
  $dots.forEach((d,i) => d.addEventListener('click', () => goTo(i)));

  return { start: () => goTo(0) };
})();

/* ─────────────────────────────────────────────────────────────
   12. NAV — Navigasi tab
───────────────────────────────────────────────────────────── */
const Nav = (() => {
  const titles = { home:'Home', timer:'Fokus', tasks:'Tugas', insights:'Insights' };
  let current  = 'home';

  function go(page) {
    if (current === page) return;
    current = page;

    /* Pages */
    document.querySelectorAll('.page').forEach(p => {
      p.classList.toggle('active', p.id === `page-${page}`);
    });

    /* Tabs */
    document.querySelectorAll('.tab').forEach(t => {
      t.classList.toggle('active', t.dataset.page === page);
    });

    /* Header title */
    const $title = document.getElementById('header-title');
    if ($title) $title.textContent = titles[page] || page;

    /* Refresh data saat buka halaman */
    if (page === 'home')     Home.refresh();
    if (page === 'insights') Insights.refresh();
  }

  function init() {
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => go(tab.dataset.page));
    });
    go('home');
  }

  return { init, go };
})();

/* ─────────────────────────────────────────────────────────────
   13. NOTIFICATIONS — Notifikasi browser (opsional)
───────────────────────────────────────────────────────────── */
const Notif = (() => {
  let permitted = false;

  async function request() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') { permitted = true; return; }
    if (Notification.permission !== 'denied') {
      const result = await Notification.requestPermission();
      permitted = result === 'granted';
    }
  }

  function send(title, body, icon = '⏱') {
    if (!permitted) return;
    try { new Notification(title, { body, icon: '/favicon.ico' }); } catch {}
  }

  return { request, send };
})();

/* ─────────────────────────────────────────────────────────────
   14. KEYBOARD SHORTCUTS
───────────────────────────────────────────────────────────── */
function setupKeyboard() {
  document.addEventListener('keydown', e => {
    /* Jangan proses saat di input field */
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;

    switch (e.key) {
      case ' ':
        e.preventDefault();
        if (Nav.current === 'timer' || document.getElementById('page-timer').classList.contains('active')) {
          Timer.isRunning() ? Timer.pause() : Timer.start();
        }
        break;
      case '1': Nav.go('home');     break;
      case '2': Nav.go('timer');    break;
      case '3': Nav.go('tasks');    break;
      case '4': Nav.go('insights'); break;
    }
  });
}

/* ─────────────────────────────────────────────────────────────
   15. APP BOOT — Inisialisasi seluruh aplikasi
───────────────────────────────────────────────────────────── */
function showApp() {
  document.getElementById('onboarding').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  initApp();
}

function initApp() {
  Timer.init();
  Tasks.init();
  Habits.init();
  Insights.init();
  Home.init();
  Nav.init();
  setupKeyboard();
  Notif.request();

  /* Refresh home setiap menit */
  setInterval(Home.refresh, 60000);

  /* Notif button */
  document.getElementById('btn-notif')?.addEventListener('click', () => {
    Notif.request();
    Utils.toast('Notifikasi diaktifkan 🔔');
    document.getElementById('notif-dot')?.classList.add('hidden');
  });
}

/* ── BOOT ── */
window.addEventListener('DOMContentLoaded', () => {
  /* Hilangkan splash setelah 1.4 detik */
  setTimeout(() => {
    const splash = document.getElementById('splash');
    splash.classList.add('exit');
    setTimeout(() => splash.classList.add('hidden'), 650);

    /* Cek onboarding */
    if (Storage.get(Storage.K.ONBOARDED)) {
      document.getElementById('onboarding').classList.add('hidden');
      document.getElementById('app').classList.remove('hidden');
      initApp();
    } else {
      document.getElementById('onboarding').classList.remove('hidden');
      Onboarding.start();
    }
  }, 1400);
});

/* ── PWA Service Worker (opsional, aktifkan jika deploy ke HTTPS) ──
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
*/
