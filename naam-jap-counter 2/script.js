(() => {
  'use strict';

  /* ============================================================
     Constants
  ============================================================ */
  const MALA_SIZE = 108;
  const STORAGE_KEY = 'naamJap_state_v1';
  const RESET_HOLD_MS = 1100;
  const MAX_HISTORY = 500;

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const yesterdayOf = (dateStr) => {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  /* ============================================================
     State
  ============================================================ */
  const defaultState = () => ({
    total: 0,
    cycleCount: 0,          // 0..107, progress in current mala
    malas: 0,                // full malas completed all-time
    todayDate: todayStr(),
    todayCount: 0,
    lastSessionCount: 0,
    streak: 0,
    streakDate: null,        // last date streak counter was bumped
    soundEnabled: true,
    vibrationEnabled: true,
    history: []               // snapshots for undo
  });

  let state = loadState();
  checkNewDay();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      // Cap history size before persisting
      if (state.history.length > MAX_HISTORY) {
        state.history = state.history.slice(-MAX_HISTORY);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage unavailable — app still works in-memory for this session */
    }
  }

  function checkNewDay() {
    const today = todayStr();
    if (state.todayDate !== today) {
      state.lastSessionCount = state.todayCount;
      state.todayCount = 0;
      state.todayDate = today;
      saveState();
    }
  }

  function bumpStreak() {
    const today = todayStr();
    if (state.streakDate === today) return; // already counted today
    if (state.streakDate && yesterdayOf(today) === state.streakDate) {
      state.streak += 1;
    } else {
      state.streak = 1;
    }
    state.streakDate = today;
  }

  /* ============================================================
     DOM references
  ============================================================ */
  const el = {
    tapButton: document.getElementById('tapButton'),
    countValue: document.getElementById('countValue'),
    malaWrap: document.querySelector('.mala-wrap'),
    beadRing: document.getElementById('beadRing'),
    cycleCurrent: document.getElementById('cycleCurrent'),
    malaOrdinal: document.getElementById('malaOrdinal'),
    undoBtn: document.getElementById('undoBtn'),
    resetBtn: document.getElementById('resetBtn'),
    resetFill: document.getElementById('resetFill'),
    resetLabel: document.getElementById('resetLabel'),
    statToday: document.getElementById('statToday'),
    statTotal: document.getElementById('statTotal'),
    statMalas: document.getElementById('statMalas'),
    statStreak: document.getElementById('statStreak'),
    statLastSession: document.getElementById('statLastSession'),
    soundToggle: document.getElementById('soundToggle'),
    vibrateToggle: document.getElementById('vibrateToggle'),
    toast: document.getElementById('toast'),
    confettiCanvas: document.getElementById('confettiCanvas')
  };

  /* ============================================================
     Bead ring (108 dots) — the mala string
  ============================================================ */
  const BEAD_COUNT = MALA_SIZE;
  const RING_CENTER = 160;
  const RING_RADIUS = 142;
  let beadEls = [];

  function buildBeadRing() {
    const frag = document.createDocumentFragment();
    beadEls = [];
    for (let i = 0; i < BEAD_COUNT; i++) {
      const angle = (i / BEAD_COUNT) * Math.PI * 2 - Math.PI / 2;
      const cx = RING_CENTER + RING_RADIUS * Math.cos(angle);
      const cy = RING_CENTER + RING_RADIUS * Math.sin(angle);
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', cx.toFixed(2));
      circle.setAttribute('cy', cy.toFixed(2));
      circle.setAttribute('r', i % 9 === 0 ? 4.4 : 3.2); // slightly bigger "marker" bead every 9th
      circle.setAttribute('class', 'bead');
      circle.setAttribute('fill', 'rgba(232,181,77,0.35)');
      frag.appendChild(circle);
      beadEls.push(circle);
    }
    el.beadRing.appendChild(frag);
  }

  function renderBeadRing() {
    const n = state.cycleCount; // beads filled in current cycle (0..107)
    beadEls.forEach((c, i) => {
      c.classList.remove('filled', 'current');
      if (i < n) {
        c.classList.add('filled');
        if (i === n - 1) c.classList.add('current');
      }
    });
  }

  /* ============================================================
     Rendering
  ============================================================ */
  function animateNumber(elNode, from, to) {
    if (from === to) { elNode.textContent = to; return; }
    const duration = 220;
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(from + (to - from) * eased);
      elNode.textContent = val;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  let lastRenderedCount = state.total;

  function render() {
    animateNumber(el.countValue, lastRenderedCount, state.total);
    lastRenderedCount = state.total;

    el.cycleCurrent.textContent = state.cycleCount;
    el.malaOrdinal.textContent = state.malas + 1;
    renderBeadRing();

    el.statToday.textContent = state.todayCount;
    el.statTotal.textContent = state.total;
    el.statMalas.textContent = state.malas;
    el.statStreak.textContent = state.streak;
    el.statLastSession.textContent = state.lastSessionCount;

    el.undoBtn.disabled = state.history.length === 0;

    updateTogglePill(el.soundToggle, state.soundEnabled);
    updateTogglePill(el.vibrateToggle, state.vibrationEnabled);
  }

  function updateTogglePill(button, isOn) {
    button.setAttribute('aria-pressed', String(isOn));
    const icon = button.querySelector('.pill-icon');
    icon.textContent = isOn ? icon.dataset.on : icon.dataset.off;
  }

  /* ============================================================
     Toast
  ============================================================ */
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
  }

  /* ============================================================
     Sound (Web Audio API — no external files, works offline)
  ============================================================ */
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    return audioCtx;
  }

  function playClick() {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t0);
    osc.frequency.exponentialRampToValueAtTime(440, t0 + 0.08);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }

  function playBell() {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const partials = [1, 2.01, 2.99, 4.2];
    partials.forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(432 * mult, t0);
      const peak = 0.22 / (i + 1);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.9);
    });
  }

  function vibrate(pattern) {
    if (!state.vibrationEnabled) return;
    if (navigator.vibrate) navigator.vibrate(pattern);
  }

  /* ============================================================
     Ripple effect
  ============================================================ */
  function spawnRipple(x, y) {
    const rect = el.tapButton.getBoundingClientRect();
    const size = rect.width * 1.1;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${(x ?? rect.width / 2) - size / 2}px`;
    ripple.style.top = `${(y ?? rect.height / 2) - size / 2}px`;
    el.tapButton.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove());
  }

  /* ============================================================
     Confetti (lightweight canvas burst)
  ============================================================ */
  function fireConfetti() {
    const canvas = el.confettiCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.scale(dpr, dpr);

    const colors = ['#FF9A3C', '#E8B54D', '#6B2E2E', '#FFDDA1', '#FFFFFF'];
    const originX = window.innerWidth / 2;
    const originY = window.innerHeight * 0.4;
    const particles = Array.from({ length: 90 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 6;
      return {
        x: originX, y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: 4 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        life: 0
      };
    });

    const maxLife = 80;
    function frame() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      particles.forEach(p => {
        if (p.life > maxLife) return;
        alive = true;
        p.life++;
        p.vy += 0.14; // gravity
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;
        const alpha = Math.max(0, 1 - p.life / maxLife);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      if (alive) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }
    requestAnimationFrame(frame);
  }

  /* ============================================================
     Core actions
  ============================================================ */
  function snapshot() {
    return {
      total: state.total,
      cycleCount: state.cycleCount,
      malas: state.malas,
      todayCount: state.todayCount,
      streak: state.streak,
      streakDate: state.streakDate
    };
  }

  function tap(x, y) {
    checkNewDay();

    state.history.push(snapshot());

    state.total += 1;
    state.todayCount += 1;
    state.cycleCount += 1;
    bumpStreak();

    spawnRipple(x, y);
    el.tapButton.classList.remove('bump');
    void el.tapButton.offsetWidth; // reflow to restart animation
    el.tapButton.classList.add('bump');
    playClick();
    vibrate(15);

    const completedMala = state.cycleCount >= MALA_SIZE;

    if (completedMala) {
      state.cycleCount = 0;
      state.malas += 1;
      celebrateMalaComplete();
    }

    saveState();
    render();
  }

  function celebrateMalaComplete() {
    el.malaWrap.classList.remove('mala-complete');
    void el.malaWrap.offsetWidth;
    el.malaWrap.classList.add('mala-complete');
    playBell();
    vibrate([40, 60, 40, 60, 80]);
    fireConfetti();
    showToast(`🌸 Mala ${state.malas} complete — 108 beads chanted`);
  }

  function undo() {
    if (state.history.length === 0) return;
    const prev = state.history.pop();
    state.total = prev.total;
    state.cycleCount = prev.cycleCount;
    state.malas = prev.malas;
    state.todayCount = prev.todayCount;
    state.streak = prev.streak;
    state.streakDate = prev.streakDate;
    saveState();
    render();
    showToast('Undone');
  }

  function resetCounter() {
    state.cycleCount = 0;
    state.history = [];
    saveState();
    render();
    showToast('Counter reset for a fresh mala');
  }

  /* ============================================================
     Event wiring
  ============================================================ */
  el.tapButton.addEventListener('click', (e) => {
    const rect = el.tapButton.getBoundingClientRect();
    tap(e.clientX - rect.left, e.clientY - rect.top);
  });

  // Keyboard accessibility (Enter / Space triggers click already via button element)

  el.undoBtn.addEventListener('click', undo);

  el.soundToggle.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    saveState();
    render();
  });

  el.vibrateToggle.addEventListener('click', () => {
    state.vibrationEnabled = !state.vibrationEnabled;
    saveState();
    render();
  });

  /* ---- Long-press-to-confirm reset ---- */
  let holdRAF = null;
  let holdStart = 0;
  let holding = false;

  function startHold() {
    if (holding) return;
    holding = true;
    holdStart = performance.now();
    el.resetBtn.classList.add('filling');
    el.resetLabel.textContent = 'Keep holding…';
    tickHold();
  }

  function tickHold() {
    if (!holding) return;
    const elapsed = performance.now() - holdStart;
    const pct = Math.min(100, (elapsed / RESET_HOLD_MS) * 100);
    el.resetFill.style.width = pct + '%';
    if (pct >= 100) {
      finishHold(true);
      return;
    }
    holdRAF = requestAnimationFrame(tickHold);
  }

  function finishHold(completed) {
    holding = false;
    cancelAnimationFrame(holdRAF);
    el.resetBtn.classList.remove('filling');
    el.resetFill.style.width = '0%';
    el.resetLabel.textContent = 'Hold to Reset';
    if (completed) {
      resetCounter();
      vibrate([20, 40, 20]);
    }
  }

  el.resetBtn.addEventListener('pointerdown', startHold);
  el.resetBtn.addEventListener('pointerup', () => finishHold(false));
  el.resetBtn.addEventListener('pointerleave', () => finishHold(false));
  el.resetBtn.addEventListener('pointercancel', () => finishHold(false));
  // prevent context menu on long press (mobile)
  el.resetBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ============================================================
     Init
  ============================================================ */
  buildBeadRing();
  render();

  // Resize confetti canvas lazily on demand only (no continuous listener needed)
})();
