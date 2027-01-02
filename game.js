/* ============================================================================
   COLOR WARDEN · حارس الألوان
   A neon arcade reaction game — single HTML5 canvas + Web Audio, zero deps.

   Design (merged with Muse's game-design brief, 2026-12-31):
     · 4 sigils / colours: Blue●, Red▲, Yellow◆, Green★ (Green unlocks in Stage 2)
     · 5 starting hearts · entering Stage 2 or 3 restores +1 heart if below max
     · Stage 1  AWAKENING  (0:00–0:45)  single waves every 1.85 s, calm pace
     · Stage 2  TEMPEST    (0:45–1:40)  4th colour, twin waves, decoys that shift
                                        hue mid-flight, pace 1.32 s → 1.00 s
     · Stage 3  THE CORE   (1:40–2:30)  rapid triple patterns, +20% speed,
                                        3 s breathers every 20 s
     · Final Wave at 2:30   a huge sigil that changes colour every 1.25 s —
                            match it at impact to WIN (+500). Optional Endless
                            mode continues after victory.
     · Spectrum Pulse       charged by 10 consecutive parries (Perfect = +2),
                            clears the screen, delays incoming waves by 2 s,
                            grants ×2 score for 6 s, once per stage, from 1:00.
     · Scoring              +10 parry · +25 Perfect Parry · streak ×2/×3/×5
                            at 8 / 16 / 24 consecutive parries · mistake =
                            lose a heart and break the streak.
     · Rebalance (2026-12-31, after Azou's playtest "too hard") — every wave
       travels ~25% slower, arrivals ~25–30% calmer, Perfect Parry window
       0.30 s → 0.42 s, 0.12 s shield-edge grace for a late colour switch, 5 hearts.
   ========================================================================== */

(function () {
  'use strict';

  // ==========================================================================
  // 1. Helpers & constants
  // ==========================================================================

  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  const PERFECT_WINDOW = 0.42;   // seconds before impact for a Perfect Parry (was 0.30)
  const SHIELD_GRACE = 0.12;     // seconds after impact a late colour switch is still forgiven
  const MAX_HEARTS = 5;          // was 3
  const STAGE_HEAL = 1;          // hearts restored on entering Stage 2 / Stage 3 (if below max)
  const PULSE_MAX = 10;          // consecutive parry-charge needed for Spectrum Pulse (was 12)
  const DECOY_REACT = 0.78;      // seconds of flight left when a decoy shifts colour (was ~0.5)
  const DECOY_WARN_LEAD = 0.34;  // warning flicker begins this long before the decoy shift
  const FINAL_SWITCH_EVERY = 1.25; // seconds per colour step in the Final Wave (was 1.0)
  const PULSE_DURATION = 6.0;    // ×2 score window after a pulse
  const PULSE_FREEZE = 2.0;      // incoming waves are delayed by 2 s
  const PULSE_UNLOCK_AT = 60;    // ability becomes available at 1:00
  const STAGE1_END = 45;         // 0:45
  const STAGE2_END = 100;        // 1:40
  const FINAL_AT = 150;          // 2:30
  const QUIET_WINDOWS = [[120, 123], [140, 143]]; // 3 s breathers in Stage 3
  const FINAL_BONUS = 500;

  const STAGES = [
    { nameKey: 'stage1Name', subKey: 'stage1Sub', bpm: 98,  dot: '#3fa9ff' },
    { nameKey: 'stage2Name', subKey: 'stage2Sub', bpm: 112, dot: '#ff5a76' },
    { nameKey: 'stage3Name', subKey: 'stage3Sub', bpm: 126, dot: '#ffd23f' },
    { nameKey: 'stage4Name', subKey: 'stage4Sub', bpm: 136, dot: '#3df2a4' },
  ];

  // Colour-blind friendly: every colour has its own shape, luminance & timbre.
  const COLORS = [
    { id: 'blue',   hex: '#3fa9ff', rgb: [63, 169, 255],  light: '#dcf2ff', dark: '#0a3f7a', shape: 'circle',   osc: 'sine',     vol: 1.00, harm: 1.5,   nameKey: 'colorBlue' },
    { id: 'red',    hex: '#ff5a76', rgb: [255, 90, 118],  light: '#ffd6de', dark: '#7e1b33', shape: 'triangle', osc: 'triangle', vol: 0.90, harm: 1.25,  nameKey: 'colorRed' },
    { id: 'yellow', hex: '#ffd23f', rgb: [255, 210, 63],  light: '#fff4c2', dark: '#7d5c0c', shape: 'diamond',  osc: 'square',   vol: 0.50, harm: 2.0,   nameKey: 'colorYellow' },
    { id: 'green',  hex: '#3df2a4', rgb: [61, 242, 164],  light: '#ccffea', dark: '#0b5f40', shape: 'star',     osc: 'sine',     vol: 0.95, harm: 1.665, nameKey: 'colorGreen' },
  ];
  const colA = (i, a) => {
    const c = COLORS[i];
    return 'rgba(' + c.rgb[0] + ',' + c.rgb[1] + ',' + c.rgb[2] + ',' + a + ')';
  };

  const PITCH_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36, 38, 40, 43, 45];

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const fmtTime = (sec) => {
    const s = Math.max(0, Math.floor(sec + 0.0001));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // ==========================================================================
  // 2. Storage + i18n
  // ==========================================================================

  const KEYS = {
    scores: 'colorwarden.scores.v1',
    best: 'colorwarden.best.v1',
    lang: 'colorwarden.lang.v1',
    mute: 'colorwarden.mute.v1',
    beat: 'colorwarden.beat.v1',
  };

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
    },
    set(key, val) {
      try { localStorage.setItem(key, String(val)); } catch (e) { /* ignore */ }
    },
    getJSON(key, fallback) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    },
    setJSON(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
    },
  };

  const I18N = {
    ar: {
      dir: 'rtl',
      title: 'حارس الألوان',
      titleSub: 'COLOR WARDEN',
      kicker: 'لعبة أركيد نيون للسرعة والتركيز',
      howto: 'بدّل الدرع إلى اللون والرمز المطابق قبل أن تصطدم الموجة بالنواة.',
      startPlay: 'ابدأ اللعب',
      best: 'أفضل نتيجة',
      startHints: 'المس الرمز أو اضغط 1 2 3 4 · مسافة تبدّل · E = نبضة الطيف',
      score: 'النقاط',
      streak: 'سلسلة',
      stageWord: 'المرحلة',
      endlessWord: 'اللانهائي',
      endlessLevel: 'المستوى',
      stage1Name: 'الإيقاظ',
      stage1Sub: 'موجات مفردة بإيقاع هادئ — أتقن اللون المطابق.',
      stage2Name: 'العاصفة',
      stage2Sub: 'انفتح اللون الأخضر ★ · موجات مزدوجة وخادعة تتبدّل في منتصف الطريق!',
      stage3Name: 'النواة',
      stage3Sub: 'أنماط ثلاثية متتابعة وسرعة +20% — خذ نفسًا بين كل عاصفتين.',
      stage4Name: 'اللانهائي',
      stage4Sub: 'لا نهاية… كيف تصمد؟',
      finalWave: 'الموجة الأخيرة!',
      finalWaveSub: 'طابق لونها لحظة الاصطدام',
      finalWaveName: 'الموجة الأخيرة',
      finalRetry: 'أعد المحاولة!',
      pulse: 'نبضة الطيف',
      pulseLocked: 'تُفتح عند 1:00',
      pulseReady: 'جاهزة!',
      pulseUsed: 'استُخدمت هذه المرحلة',
      pulseUnlockedToast: 'نبضة الطيف متاحة الآن — اشحنها بصدّ متواصل!',
      pulseReadyToast: 'نبضة الطيف جاهزة! اضغط E أو Shift',
      pulseFired: 'نبضة الطيف!',
      heartRestored: 'قلب إضافي +1 ♥',
      breathe: 'استراحة قصيرة… خذ نفسًا',
      greenUnlocked: 'انفتح اللون الأخضر ★',
      perfect: 'مثالي!',
      parry: 'صدّ',
      miss: 'خطأ!',
      safe: 'آمن',
      comboMilestone: 'مضاعف ',
      pauseLabel: 'إيقاف مؤقت',
      paused: 'إيقاف مؤقت',
      pauseTitle: 'إيقاف مؤقت',
      resume: 'متابعة',
      restart: 'إعادة',
      quit: 'القائمة الرئيسية',
      gameOverTitle: 'انتهت الجولة',
      victoryTitle: 'النصر!',
      newBest: 'رقم قياسي جديد!',
      statScore: 'النتيجة',
      statBestCombo: 'أعلى سلسلة',
      statPerfect: 'صدّ مثالي',
      statStage: 'المرحلة',
      statParried: 'موجات مصدودة',
      statTime: 'مدة الصمود',
      statMisses: 'أخطاء',
      playAgain: 'العب مجددًا',
      continueEndless: 'استمر في الطور اللانهائي',
      shareScore: 'انسخ النتيجة للمشاركة',
      shareCopied: 'تم النسخ ✓',
      shareFailed: 'تعذّر النسخ',
      leaderboardTitle: 'أفضل 5 نتائج محلية',
      emptyBoard: 'لا نتائج بعد — كن الأول!',
      soundOn: 'الصوت: تشغيل',
      soundOff: 'الصوت: إيقاف',
      beatOn: 'الإيقاع: تشغيل',
      beatOff: 'الإيقاع: إيقاف',
      langLabel: 'تغيير اللغة',
      livesLabel: 'القلوب',
      colorBlue: 'أزرق',
      colorRed: 'أحمر',
      colorYellow: 'أصفر',
      colorGreen: 'أخضر',
      locked: 'مقفل',
      boothMode: 'وضع المنصّة',
      boothModeHint: 'للأركيد والفعاليات',
      boothKicker: 'وضع الفعاليات · تحدَّ أصدقاءك',
      boothTapToStart: 'اضغط للبدء',
      boothTapSigil: 'المس الرمز',
      boothKeys: 'مفاتيح الألوان',
      boothSpaceKey: 'مسافة',
      boothCycle: 'تبديل اللون',
      boothPulse: 'نبضة الطيف',
      boothPause: 'إيقاف مؤقت',
      boothExit: 'الخروج من وضع المنصّة',
      boothLeaderboard: 'أفضل 10 نتائج محلية',
      boothRank: 'الترتيب',
      boothInitials: 'الأحرف',
      boothScore: 'النقاط',
      boothStageTime: 'المرحلة / الوقت',
      boothEmpty: 'لا نتائج محفوظة بعد — كن الأول!',
      boothRunComplete: 'انتهى التحدي',
      boothEnterInitials: 'أدخل 3 أحرف لعرض نتيجتك',
      boothInitial1: 'الحرف الأول',
      boothInitial2: 'الحرف الثاني',
      boothInitial3: 'الحرف الثالث',
      boothSave: 'حفظ النتيجة',
      boothSaved: 'حُفظت النتيجة في لوحة الصدارة المحلية',
      boothTapAgain: 'المس في أي مكان أو اختر العب مجددًا',
      boothScreenAttract: 'شاشة جذب وضع المنصّة',
      boothScreenResult: 'نتيجة الجولة في وضع المنصّة',
      boothControlsLabel: 'عناصر التحكم',
    },
    en: {
      dir: 'ltr',
      title: 'Color Warden',
      titleSub: 'ARCADE · REACTION · SPECTRUM',
      kicker: 'A neon reaction arcade',
      howto: 'Switch your shield to the matching colour & sigil before each wave hits the core.',
      startPlay: 'PLAY',
      best: 'Best score',
      startHints: 'Tap a sigil below or press 1 2 3 4 · Space cycles · E / Shift = Spectrum Pulse',
      score: 'Score',
      streak: 'Streak',
      stageWord: 'Stage',
      endlessWord: 'Endless',
      endlessLevel: 'Level',
      stage1Name: 'Awakening',
      stage1Sub: 'Single waves at a calm beat — master the colour match.',
      stage2Name: 'Tempest',
      stage2Sub: 'Green ★ unlocked · twin waves and decoys that shift mid-flight!',
      stage3Name: 'The Core',
      stage3Sub: 'Rapid triple patterns and +20% speed — breathe between the storms.',
      stage4Name: 'Endless',
      stage4Sub: 'No end… how long can you hold?',
      finalWave: 'Final Wave!',
      finalWaveSub: 'Match its colour at the moment of impact',
      finalWaveName: 'Final Wave',
      finalRetry: 'Again!',
      pulse: 'Spectrum Pulse',
      pulseLocked: 'Unlocks at 1:00',
      pulseReady: 'Ready!',
      pulseUsed: 'Used this stage',
      pulseUnlockedToast: 'Spectrum Pulse unlocked — charge it with consecutive parries!',
      pulseReadyToast: 'Spectrum Pulse ready! Press E or Shift',
      pulseFired: 'Spectrum Pulse!',
      heartRestored: 'Heart restored +1 ♥',
      breathe: 'Short breather… take a breath',
      greenUnlocked: 'Green ★ unlocked',
      perfect: 'Perfect!',
      parry: 'Parry',
      miss: 'Miss!',
      safe: 'Safe',
      comboMilestone: 'MULTIPLIER ',
      pauseLabel: 'Pause',
      paused: 'Paused',
      pauseTitle: 'Paused',
      resume: 'Resume',
      restart: 'Restart',
      quit: 'Main menu',
      gameOverTitle: 'Run Complete',
      victoryTitle: 'Victory!',
      newBest: 'New high score!',
      statScore: 'Score',
      statBestCombo: 'Best streak',
      statPerfect: 'Perfect parries',
      statStage: 'Stage reached',
      statParried: 'Waves parried',
      statTime: 'Time survived',
      statMisses: 'Misses',
      playAgain: 'Play again',
      continueEndless: 'Continue: Endless',
      shareScore: 'Copy share score',
      shareCopied: 'Copied ✓',
      shareFailed: 'Copy failed',
      leaderboardTitle: 'Local top 5',
      emptyBoard: 'No runs yet — be the first!',
      soundOn: 'Sound: on',
      soundOff: 'Sound: off',
      beatOn: 'Beat: on',
      beatOff: 'Beat: off',
      langLabel: 'Change language',
      livesLabel: 'Lives',
      colorBlue: 'Blue',
      colorRed: 'Red',
      colorYellow: 'Yellow',
      colorGreen: 'Green',
      locked: 'Locked',
      boothMode: 'Booth Mode',
      boothModeHint: 'For arcade kiosks & events',
      boothKicker: 'ARCADE EVENT MODE · CHALLENGE YOUR CREW',
      boothTapToStart: 'TAP TO START',
      boothTapSigil: 'Tap a sigil',
      boothKeys: 'colour keys',
      boothSpaceKey: 'Space',
      boothCycle: 'cycle colour',
      boothPulse: 'Spectrum Pulse',
      boothPause: 'pause',
      boothExit: 'Exit Booth',
      boothLeaderboard: 'Top 10 Local Leaderboard',
      boothRank: 'RANK',
      boothInitials: 'TAG',
      boothScore: 'SCORE',
      boothStageTime: 'STAGE / TIME',
      boothEmpty: 'No saved scores yet — set the first record!',
      boothRunComplete: 'RUN COMPLETE',
      boothEnterInitials: 'Enter 3 initials for the leaderboard',
      boothInitial1: 'First initial',
      boothInitial2: 'Second initial',
      boothInitial3: 'Third initial',
      boothSave: 'Save score',
      boothSaved: 'Score saved to the local leaderboard',
      boothTapAgain: 'Tap anywhere or choose Play again',
      boothScreenAttract: 'Booth attract screen',
      boothScreenResult: 'Booth run result',
      boothControlsLabel: 'Controls',
    },
  };

  let LANG = 'ar';
  const t = (key) => (I18N[LANG] && I18N[LANG][key] !== undefined ? I18N[LANG][key] : key);

  function initialLang() {
    try {
      const q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
      if (q === 'ar' || q === 'en') return q;
    } catch (e) { /* ignore */ }
    const saved = store.get(KEYS.lang, '');
    if (saved === 'ar' || saved === 'en') return saved;
    const nav = (navigator.language || '').toLowerCase();
    if (nav.indexOf('en') === 0) return 'en';
    return 'ar';
  }

  // ==========================================================================
  // 3. DOM references
  // ==========================================================================

  const $ = (sel) => document.querySelector(sel);
  const el = {
    hud: $('#hud'),
    hearts: $('#hearts'),
    stageDot: $('#stage-dot'),
    stageLabel: $('#stage-label'),
    scoreValue: $('#score-value'),
    comboBadge: $('#combo-badge'),
    comboNum: $('#combo-num'),
    comboMult: $('#combo-mult'),
    pauseBtn: $('#pause-btn'),
    soundBtn: $('#sound-btn'),
    soundBtnIc: $('#sound-btn-ic'),
    langBtn: $('#lang-btn'),
    arena: $('#arena'),
    canvas: $('#stage'),
    bossBar: $('#boss-bar'),
    bossName: $('#boss-name'),
    bossHpText: $('#boss-hp-text'),
    bossPips: $('#boss-pips'),
    banner: $('#banner'),
    bannerTitle: $('#banner-title'),
    bannerSub: $('#banner-sub'),
    toast: $('#toast'),
    controls: $('#controls'),
    pulseBtn: $('#pulse-btn'),
    pulseFill: $('#pulse-fill'),
    pulseState: $('#pulse-state'),
    colorRow: $('#color-row'),
    screenStart: $('#screen-start'),
    screenPause: $('#screen-pause'),
    screenGameover: $('#screen-gameover'),
    boothModeBtn: $('#booth-mode-btn'),
    boothAttract: $('#booth-attract'),
    boothResult: $('#booth-result'),
    boothAttractList: $('#booth-attract-list'),
    boothResultList: $('#booth-result-list'),
    boothResultTitle: $('#booth-result-title'),
    boothResultScore: $('#booth-result-score'),
    boothInitialEntry: $('#booth-initial-entry'),
    boothInitials: Array.from(document.querySelectorAll('.booth-initial')),
    boothSaveBtn: $('#booth-save-btn'),
    boothWaiting: $('#booth-waiting'),
    boothAgainBtn: $('#booth-again-btn'),
    boothStartPrompt: $('#booth-start-prompt'),
    boothExitAttract: $('#booth-exit-attract'),
    boothExitResult: $('#booth-exit-result'),
    beatStart: $('#beat-start'),
    beatStartLabel: $('#beat-start-label'),
    soundStart: $('#sound-start'),
    soundStartIc: $('#sound-start-ic'),
    langStart: $('#lang-start'),
    playBtn: $('#play-btn'),
    startBest: $('#start-best'),
    pauseStats: $('#pause-stats'),
    resumeBtn: $('#resume-btn'),
    restartBtn: $('#restart-btn'),
    quitBtn: $('#quit-btn'),
    beatPause: $('#beat-pause'),
    beatPauseLabel: $('#beat-pause-label'),
    soundPause: $('#sound-pause'),
    soundPauseIc: $('#sound-pause-ic'),
    soundPauseLabel: $('#sound-pause-label'),
    newBest: $('#newbest'),
    overTitle: document.querySelector('#screen-gameover .panel-title'),
    finalScore: $('#final-score'),
    statStage: $('#stat-stage'),
    statCombo: $('#stat-combo'),
    statPerfect: $('#stat-perfect'),
    statParried: $('#stat-parried'),
    statTime: $('#stat-time'),
    statMisses: $('#stat-misses'),
    boardList: $('#board-list'),
    againBtn: $('#again-btn'),
    continueBtn: $('#continue-btn'),
    shareBtn: $('#share-btn'),
    shareLabel: $('#share-label'),
  };
  const ctx = el.canvas.getContext('2d');

  const BoothCore = window.BoothCore;
  let boothActive = false;
  let boothScreen = 'off'; // off | attract | playing | result
  let boothLastActivityAt = 0;
  let boothPendingEntry = null;
  let boothSavedRunId = null;
  let boothScores = BoothCore ? BoothCore.loadBoothScores() : [];

  // Reduced-motion preference
  const motion = { reduced: false };
  try {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    motion.reduced = mq.matches;
    const onChange = (e) => { motion.reduced = e.matches; };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) { /* ignore */ }

  // ==========================================================================
  // 4. View / canvas geometry
  // ==========================================================================

  const view = {
    w: 1, h: 1, dpr: 1, cx: 0, cy: 0, S: 100,
    coreR: 24, shieldR: 64, spawnR: 200,
    stars: [],
  };

  // Radius where a wave is born: just inside the visible edge along its angle
  // (so every wave is fully visible for its whole approach), capped so wide
  // screens stay lively.
  function spawnRadiusFor(angle) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const halfW = view.w / 2, halfH = view.h / 2;
    const tx = Math.abs(dx) < 1e-6 ? 1e9 : halfW / Math.abs(dx);
    const ty = Math.abs(dy) < 1e-6 ? 1e9 : halfH / Math.abs(dy);
    const edge = Math.min(tx, ty);
    const maxR = view.shieldR + view.S * 1.08;
    return Math.max(view.shieldR + view.S * 0.16, Math.min(edge, maxR) - view.S * 0.11);
  }
  // The Final Wave spawns high above the core but fully on-screen (the countdown
  // bar sits at the bottom of the arena so it never covers the badge).
  function finalSpawnRadius() {
    const br = view.S * 0.17;
    const freeTop = view.h / 2 - br * 1.2 - view.S * 0.03;
    const want = view.shieldR + view.S * 0.36;
    return Math.max(view.shieldR + view.S * 0.12, Math.min(want, freeTop));
  }

  function resizeCanvas() {
    const rect = el.arena.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = w; view.h = h; view.dpr = dpr;
    el.canvas.width = Math.round(w * dpr);
    el.canvas.height = Math.round(h * dpr);
    view.cx = w / 2;
    view.cy = h / 2;
    view.S = Math.min(w, h) * 0.5;
    view.coreR = view.S * 0.235;
    view.shieldR = view.S * 0.64;
    view.spawnR = Math.hypot(w, h) / 2 * 1.04 + view.S * 0.06;

    // Starfield (CSS px)
    const count = Math.round(clamp((w * h) / 9000, 46, 150));
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand(0, w), y: rand(0, h),
        r: rand(0.6, 1.9) * Math.max(0.8, view.S / 240),
        ph: rand(0, TAU), sp: rand(0.5, 2.1),
        dx: rand(6, 24), dy: rand(-6, 6),
        tint: Math.random() < 0.22 ? (Math.random() < 0.5 ? 'rgba(140,220,255,' : 'rgba(220,180,255,') : 'rgba(255,255,255,',
      });
    }
    view.stars = stars;
  }

  // ==========================================================================
  // 5. Audio engine (Web Audio API — everything synthesised locally)
  // ==========================================================================

  const audio = {
    ctx: null, master: null, comp: null, noiseBuf: null,
    muted: store.get(KEYS.mute, '0') === '1',
    beatOn: store.get(KEYS.beat, '1') !== '0',
    bpm: 100, intensity: 0.5,
    beatTimer: null, beatNext: 0, beatStep: 0, beatRunning: false,

    ensure() {
      if (this.ctx) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -16;
        this.comp.knee.value = 22;
        this.comp.ratio.value = 6;
        this.comp.attack.value = 0.003;
        this.comp.release.value = 0.22;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.comp.connect(this.master);
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return true;
      } catch (e) {
        this.ctx = null;
        return false;
      }
    },
    unlock() {
      if (!this.ensure()) return;
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    },
    setMuted(m) {
      this.muted = !!m;
      store.set(KEYS.mute, this.muted ? '1' : '0');
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.02);
      }
    },
    setBeatOn(b) {
      this.beatOn = !!b;
      store.set(KEYS.beat, this.beatOn ? '1' : '0');
      if (this.ctx && this.beatRunning) this.beatNext = this.ctx.currentTime + 0.05;
    },

    startBeat(bpm, intensity) {
      if (!this.ensure()) return;
      this.bpm = bpm || 100;
      this.intensity = intensity === undefined ? 0.5 : intensity;
      this.beatRunning = true;
      this.beatStep = 0;
      this.beatNext = this.ctx.currentTime + 0.08;
      if (!this.beatTimer) this.beatTimer = setInterval(() => this._schedule(), 45);
    },
    setBeat(bpm, intensity) {
      this.bpm = bpm || this.bpm;
      if (intensity !== undefined) this.intensity = intensity;
    },
    stopBeat() {
      this.beatRunning = false;
      if (this.beatTimer) { clearInterval(this.beatTimer); this.beatTimer = null; }
    },
    _schedule() {
      if (!this.ctx || !this.beatRunning) return;
      if (!this.beatOn || this.muted) { this.beatNext = Math.max(this.beatNext, this.ctx.currentTime + 0.05); return; }
      const stepDur = 60 / this.bpm / 2; // eighth notes
      let guard = 0;
      while (this.beatNext < this.ctx.currentTime + 0.16 && guard++ < 16) {
        const delay = Math.max(0, this.beatNext - this.ctx.currentTime);
        const s = this.beatStep % 8;
        if (s === 0 || s === 4) this._tone(118, { type: 'sine', dur: 0.17, vol: 0.17 + 0.10 * this.intensity, slideTo: 42, attack: 0.002, delay });
        if (s === 2 || s === 6) this._noise({ dur: 0.035, vol: 0.028 + 0.016 * this.intensity, type: 'highpass', freq: 8200, delay });
        if (s === 0) {
          const bass = (Math.floor(this.beatStep / 8) % 2 === 0) ? 110 : 98;
          this._tone(bass, { type: 'triangle', dur: 0.55, vol: 0.055, attack: 0.02, delay });
        }
        if (s === 3 || s === 6) {
          const notes = [523.25, 659.25, 783.99, 987.77];
          this._tone(notes[(this.beatStep >> 1) % 4], { type: 'sine', dur: 0.15, vol: 0.022 + 0.012 * this.intensity, delay });
        }
        this.beatStep++;
        this.beatNext += stepDur;
      }
    },

    _tone(freq, o) {
      if (!this.ctx || !this.comp) return;
      o = o || {};
      try {
        const t0 = this.ctx.currentTime + (o.delay || 0);
        const dur = o.dur || 0.2;
        const vol = Math.max(0.0002, o.vol || 0.1);
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack || 0.005));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(this.comp);
        osc.start(t0);
        osc.stop(t0 + dur + 0.04);
      } catch (e) { /* ignore audio errors */ }
    },
    _noise(o) {
      if (!this.ctx || !this.noiseBuf || !this.comp) return;
      o = o || {};
      try {
        const t0 = this.ctx.currentTime + (o.delay || 0);
        const dur = o.dur || 0.2;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        const f = this.ctx.createBiquadFilter();
        f.type = o.type || 'highpass';
        f.frequency.setValueAtTime(Math.max(20, o.freq || 4000), t0);
        if (o.freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqTo), t0 + dur);
        f.Q.value = o.q || 0.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.1), t0 + (o.attack || 0.005));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(this.comp);
        src.start(t0); src.stop(t0 + dur + 0.05);
      } catch (e) { /* ignore audio errors */ }
    },

    click() { this._tone(680, { type: 'sine', dur: 0.06, vol: 0.07, attack: 0.002 }); },
    switchColor(i) {
      this._tone(500 + i * 110, { type: 'sine', dur: 0.07, vol: 0.055, attack: 0.003 });
      this._noise({ dur: 0.025, vol: 0.02, type: 'highpass', freq: 6200 });
    },
    block(streak, perfect, colorIdx) {
      const c = COLORS[colorIdx];
      const n = Math.max(1, streak);
      const cycle = (n - 1) % 20;
      const semi = PITCH_STEPS[cycle] + (n > 20 ? 12 : 0);
      const freq = 261.63 * Math.pow(2, semi / 12);
      this._tone(freq, { type: c.osc, dur: perfect ? 0.34 : 0.2, vol: (perfect ? 0.24 : 0.19) * c.vol, attack: 0.004 });
      this._tone(freq * c.harm, { type: 'sine', dur: 0.24, vol: 0.06, delay: 0.008 });
      if (perfect) {
        this._tone(freq * 2, { type: 'sine', dur: 0.42, vol: 0.11, delay: 0.03 });
        this._tone(freq * 3, { type: 'triangle', dur: 0.34, vol: 0.045, delay: 0.05 });
        this._tone(freq * 0.5, { type: 'sine', dur: 0.3, vol: 0.11 });
        this._noise({ dur: 0.26, vol: 0.075, type: 'highpass', freq: 5400, delay: 0.01 });
      }
    },
    miss() {
      this._tone(150, { type: 'sawtooth', dur: 0.42, vol: 0.2, slideTo: 48, attack: 0.004 });
      this._tone(104, { type: 'square', dur: 0.3, vol: 0.1, slideTo: 38, delay: 0.02 });
      this._noise({ dur: 0.36, vol: 0.2, type: 'lowpass', freq: 430, q: 1.2 });
    },
    pulse() {
      this._tone(110, { type: 'sine', dur: 0.9, vol: 0.3, slideTo: 42, attack: 0.005 });
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => {
        this._tone(f, { type: 'triangle', dur: 0.55, vol: 0.11, delay: 0.05 + i * 0.055, attack: 0.004 });
      });
      this._tone(130.81, { type: 'sine', dur: 1.2, vol: 0.1, attack: 0.03 });
      this._noise({ dur: 0.8, vol: 0.11, type: 'highpass', freq: 300, freqTo: 7200, delay: 0.02, attack: 0.05 });
    },
    stageStart(idx) {
      const semis = [0, 2, 5, 7, 12];
      const tr = Math.pow(2, (semis[idx] || 0) / 12);
      [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
        this._tone(f * tr, { type: 'triangle', dur: 0.5, vol: 0.1, delay: i * 0.08, attack: 0.004 });
      });
      this._noise({ dur: 0.6, vol: 0.055, type: 'highpass', freq: 1200, freqTo: 6000, delay: 0.05, attack: 0.1 });
    },
    milestone(mult) {
      const base = 392 * Math.pow(2, Math.min(mult, 5) / 12);
      [1, 1.25, 1.5, 2].forEach((r, i) => {
        this._tone(base * r, { type: 'sine', dur: 0.42, vol: 0.11, delay: i * 0.045, attack: 0.004 });
      });
      this._noise({ dur: 0.24, vol: 0.06, type: 'highpass', freq: 5200, delay: 0.03 });
    },
    readyChime() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._tone(f, { type: 'sine', dur: 0.45, vol: 0.1, delay: i * 0.07, attack: 0.004 });
      });
    },
    heartRestore() {
      this._tone(523.25, { type: 'sine', dur: 0.3, vol: 0.11, attack: 0.006 });
      this._tone(783.99, { type: 'sine', dur: 0.42, vol: 0.1, delay: 0.1, attack: 0.006 });
      this._tone(1046.5, { type: 'triangle', dur: 0.36, vol: 0.05, delay: 0.19, attack: 0.006 });
    },
    decoyWarn() {
      this._tone(880, { type: 'sine', dur: 0.09, vol: 0.06, attack: 0.004 });
      this._tone(880, { type: 'sine', dur: 0.09, vol: 0.06, delay: 0.12, attack: 0.004 });
    },
    decoyShift(colorIdx) {
      const c = COLORS[colorIdx];
      this._tone(1000, { type: 'triangle', dur: 0.18, vol: 0.11, slideTo: 1500 });
      this._tone(1000 * c.harm, { type: 'sine', dur: 0.2, vol: 0.06, delay: 0.02 });
      this._noise({ dur: 0.16, vol: 0.07, type: 'highpass', freq: 4600 });
    },
    finalWarn() {
      this._tone(82, { type: 'sawtooth', dur: 1.3, vol: 0.18, attack: 0.05 });
      this._tone(110, { type: 'square', dur: 1.2, vol: 0.08, delay: 0.1 });
      this._noise({ dur: 1.2, vol: 0.09, type: 'lowpass', freq: 520 });
    },
    finalSwitch(colorIdx) {
      const c = COLORS[colorIdx];
      this._tone(440 * Math.pow(2, (colorIdx * 3) / 12), { type: c.osc, dur: 0.22, vol: 0.12 * c.vol + 0.03 });
      this._tone(660, { type: 'sine', dur: 0.12, vol: 0.045, delay: 0.04 });
    },
    victory() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
      seq.forEach((f, i) => this._tone(f, { type: 'triangle', dur: 0.6, vol: 0.14, delay: i * 0.085, attack: 0.004 }));
      [130.81, 196, 261.63].forEach((f, i) => this._tone(f, { type: 'sine', dur: 2.2, vol: 0.09, delay: 0.1 + i * 0.02, attack: 0.06 }));
      this._noise({ dur: 1.4, vol: 0.09, type: 'highpass', freq: 500, freqTo: 8000, delay: 0.1, attack: 0.1 });
    },
    gameOver() {
      [392, 349.23, 293.66, 196].forEach((f, i) => {
        this._tone(f, { type: 'triangle', dur: 0.62, vol: 0.15, delay: i * 0.16, attack: 0.01 });
      });
      this._tone(65, { type: 'sine', dur: 1.2, vol: 0.2, slideTo: 40 });
    },
  };

  // ==========================================================================
  // 6. Game state
  // ==========================================================================

  const G = {
    state: 'menu', // menu | playing | paused | victory | gameover
    gameTime: 0,
    timeSurvived: 0,
    score: 0,
    displayScore: 0,
    streak: 0,
    maxStreak: 0,
    parries: 0,
    perfects: 0,
    misses: 0,
    hearts: MAX_HEARTS,
    maxHearts: MAX_HEARTS,
    charge: 0,
    pulseUnlocked: false,
    pulseUsedThisStage: false,
    pulseActiveUntil: 0,
    pulseFreezeUntil: 0,
    pulseFx: null,
    activeColor: 0,
    unlocked: 3,
    lastSwitchAt: -99,
    lastSwitchColor: -1,
    waves: [],
    latePending: [],
    particles: [],
    floaters: [],
    ripples: [],
    schedule: [],
    spawnCursor: 0,
    nextId: 1,
    stageIndex: 0,
    stageStart: 0,
    endless: false,
    endlessStart: 0,
    endlessCursor: 0,
    endlessLevel: 1,
    endlessPrevColor: -1,
    endlessPrevAngle: null,
    finalPhase: false,
    final: null,
    finalPendingAt: 0,
    finalIteration: 0,
    victory: false,
    quietShown: {},
    shake: 0,
    hitstop: 0,
    coreFlash: 0,
    damageFlash: 0,
    shieldFlash: 0,
    perfectFlash: 0,
    bannerHideAt: 0,
    toastHideAt: 0,
    lastEntry: null,
    lastWon: false,
    lastIsNewBest: false,
    lastFinalBonus: 0,
    hud: {
      scoreTxt: '', streakTxt: '', multTxt: '', multCls: '', comboVisible: null,
      stageTxt: '', pulseCls: '', pulseFill: -1, pulseText: '', readyAnnounced: false,
      finalBarShown: null, finalPipOn: -1, finalBarColor: -1, finalTxt: '', finalName: '',
      bannerShown: false, toastShown: false,
    },
  };

  function isPulseActive() { return G.state === 'playing' && G.pulseActiveUntil > G.gameTime; }
  function pulseMult() { return G.pulseActiveUntil > G.gameTime ? 2 : 1; }
  function streakMult(streak) {
    if (streak >= 24) return 5;
    if (streak >= 16) return 3;
    if (streak >= 8) return 2;
    return 1;
  }
  function currentBpm() {
    if (G.endless) return 136;
    if (G.finalPhase && !G.victory) return 142;
    return STAGES[Math.min(G.stageIndex, 3)].bpm;
  }
  function currentIntensity() {
    if (G.endless) return Math.min(1, 0.7 + G.endlessLevel * 0.06);
    if (G.finalPhase) return 1;
    return 0.35 + Math.min(G.stageIndex, 2) * 0.22;
  }

  // ==========================================================================
  // 7. Wave schedule & patterns
  // ==========================================================================

  function mkItem(hitAt, color, travel, angle, extra) {
    const it = {
      hitAt, color, travel, angle: angle,
      kind: 'normal', arc: 0.165, weight: 1,
      spawnAt: hitAt - travel, decoy: null,
    };
    if (extra) Object.assign(it, extra);
    return it;
  }

  function pickColor(avail, prev, allowSame) {
    const pool = avail.filter((c) => c !== prev);
    if (pool.length === 0 || Math.random() < (allowSame || 0)) return pick(avail);
    return pick(pool);
  }

  function buildPattern(kind, t, travel, avail, prevColor, prevAngle) {
    const items = [];
    let lastColor = prevColor, lastAngle = prevAngle, duration = 0;

    if (kind === 'twin') {
      const c = pickColor(avail, prevColor, 0.08);
      const a = rand(0, TAU);
      items.push(mkItem(t, c, travel, a, { kind: 'twin' }));
      items.push(mkItem(t, c, travel, a + Math.PI, { kind: 'twin' }));
      lastColor = c; lastAngle = a + Math.PI; duration = 0;
    } else if (kind === 'pair') {
      const c1 = pickColor(avail, prevColor, 0.05);
      const c2 = pickColor(avail, c1, 0);
      const a1 = rand(0, TAU);
      const dir = Math.random() < 0.5 ? -1 : 1;
      const a2 = a1 + dir * rand(0.9, 2.2);
      const gap = rand(0.52, 0.60);
      items.push(mkItem(t, c1, travel, a1, { kind: 'pair' }));
      items.push(mkItem(t + gap, c2, travel, a2, { kind: 'pair' }));
      lastColor = c2; lastAngle = a2; duration = gap;
    } else if (kind === 'triple') {
      const gap = rand(0.55, 0.62);
      const dir = Math.random() < 0.5 ? -1 : 1;
      const a = rand(0, TAU);
      let prev = prevColor;
      for (let i = 0; i < 3; i++) {
        const c = pickColor(avail, prev, 0);
        const ai = a + i * 0.72 * dir;
        items.push(mkItem(t + i * gap, c, travel, ai, { kind: 'triple' }));
        prev = c; lastAngle = ai;
      }
      lastColor = prev; duration = gap * 2;
    } else if (kind === 'quad') {
      const gap = rand(0.50, 0.58);
      const dir = Math.random() < 0.5 ? -1 : 1;
      const a = rand(0, TAU);
      let prev = prevColor;
      for (let i = 0; i < 4; i++) {
        const c = pickColor(avail, prev, 0);
        const ai = a + i * 0.62 * dir;
        items.push(mkItem(t + i * gap, c, travel, ai, { kind: 'quad' }));
        prev = c; lastAngle = ai;
      }
      lastColor = prev; duration = gap * 3;
    } else if (kind === 'decoy') {
      const c1 = pickColor(avail, prevColor, 0.08);
      const c2 = pickColor(avail, c1, 0);
      const a = rand(0, TAU);
      const spawnAt = t - travel;
      const w = mkItem(t, c1, travel, a, { kind: 'decoy', arc: 0.18 });
      // Shift late enough that the player always keeps DECOY_REACT seconds of
      // read time after the colour flips (never earlier than 34% of the flight).
      const switchAt = Math.max(spawnAt + travel * 0.34, t - DECOY_REACT);
      const warnAt = Math.max(spawnAt + travel * 0.08, switchAt - DECOY_WARN_LEAD);
      w.decoy = {
        toColor: c2,
        warnAt: warnAt,
        switchAt: switchAt,
        switched: false,
        warned: false,
      };
      items.push(w);
      lastColor = c2; lastAngle = a; duration = 0;
    } else { // single
      const c = pickColor(avail, prevColor, 0.12);
      const a = rand(0, TAU);
      items.push(mkItem(t, c, travel, a));
      lastColor = c; lastAngle = a; duration = 0;
    }
    return { items, duration, lastColor, lastAngle };
  }

  // Whole-run schedule for Stages 1–3 (times are run-clock seconds).
  function buildRunSchedule() {
    const items = [];
    let prevColor = -1, prevAngle = null;

    // ---- Stage 1 · AWAKENING (0:00 – 0:45) — one wave every 1.85 s, 3 colours ----
    {
      const first = 3.2, step = 1.85, last = 43.0;
      const n = Math.floor((last - first) / step) + 1;
      for (let i = 0; i < n; i++) {
        const tm = first + i * step;
        const k = clamp(tm / STAGE1_END);
        const travel = lerp(2.10, 1.70, k);
        let c;
        if (i === 0) c = 0; else if (i === 1) c = 1; else if (i === 2) c = 2;
        else c = pickColor([0, 1, 2], prevColor, 0.10);
        const a = rand(0, TAU);
        items.push(mkItem(tm, c, travel, a));
        prevColor = c; prevAngle = a;
      }
    }

    // ---- Stage 2 · TEMPEST (0:45 – 1:40) — 4th colour, twins, decoys, 1.32→1.00 s ----
    {
      let tm = 47.6, idx = 0;
      while (tm <= 98.3) {
        const rel = tm - STAGE1_END;
        const k = clamp(rel / (STAGE2_END - STAGE1_END));
        const travel = lerp(1.62, 1.31, k);
        let kind = 'single';
        if (idx >= 2) {
          const r = Math.random();
          if (rel < 16) kind = r < 0.32 ? 'twin' : r < 0.52 ? 'decoy' : r < 0.78 ? 'pair' : 'single';
          else kind = r < 0.27 ? 'twin' : r < 0.48 ? 'decoy' : r < 0.78 ? 'pair' : 'single';
        }
        const pat = buildPattern(kind, tm, travel, [0, 1, 2, 3], prevColor, prevAngle);
        const lastHit = pat.items[pat.items.length - 1].hitAt;
        if (lastHit > 99.25) break;
        for (let i = 0; i < pat.items.length; i++) items.push(pat.items[i]);
        prevColor = pat.lastColor; prevAngle = pat.lastAngle;
        const gap = lerp(1.32, 1.00, k);
        tm += pat.duration + gap;
        idx++;
      }
    }

    // ---- Stage 3 · THE CORE (1:40 – 2:30) — triples, +20% speed, 3 s breathers ----
    {
      let tm = 102.4, idx = 0;
      while (tm <= 148.2) {
        let jumped = false;
        for (let i = 0; i < QUIET_WINDOWS.length; i++) {
          const q = QUIET_WINDOWS[i];
          if (tm >= q[0] && tm < q[1]) { tm = q[1]; jumped = true; }
        }
        if (jumped) continue;
        const rel = tm - STAGE2_END;
        const k = clamp(rel / (FINAL_AT - STAGE2_END));
        const travel = lerp(1.20, 0.975, k);
        const r = Math.random();
        let kind;
        if (idx === 0) kind = 'pair';
        else if (r < 0.40) kind = 'triple';
        else if (r < 0.58) kind = 'pair';
        else if (r < 0.72) kind = 'twin';
        else if (r < 0.86) kind = 'decoy';
        else kind = 'single';
        const pat = buildPattern(kind, tm, travel, [0, 1, 2, 3], prevColor, prevAngle);
        const lastHit = pat.items[pat.items.length - 1].hitAt;
        let conflict = -1;
        for (let i = 0; i < QUIET_WINDOWS.length; i++) {
          const q = QUIET_WINDOWS[i];
          if (tm < q[0] && lastHit >= q[0] - 0.12) conflict = q[0];
        }
        if (conflict >= 0) { tm = conflict + 3.0; continue; }
        if (lastHit > 148.6) break;
        for (let i = 0; i < pat.items.length; i++) items.push(pat.items[i]);
        prevColor = pat.lastColor; prevAngle = pat.lastAngle;
        tm += pat.duration + lerp(0.92, 0.72, k);
        idx++;
      }
    }

    items.sort((a, b) => a.spawnAt - b.spawnAt);
    return items;
  }

  // Endless mode: steady stream of mixed patterns with rising speed.
  function ensureEndlessSchedule() {
    const elapsed = Math.max(0, G.gameTime - G.endlessStart);
    const level = 1 + Math.floor(elapsed / 20);
    if (level !== G.endlessLevel) {
      G.endlessLevel = level;
      updateStagePill();
      showToast(t('endlessWord') + ' · ' + t('endlessLevel') + ' ' + level);
    }
    const k = clamp(elapsed / 100);
    const travel = lerp(0.94, 0.72, k);
    const gapBase = lerp(1.0, 0.62, k);
    let guard = 0;
    while (G.endlessCursor < G.gameTime + 3.8 && guard++ < 12) {
      const r = Math.random();
      let kind;
      if (r < 0.30) kind = 'triple';
      else if (r < 0.50) kind = 'pair';
      else if (r < 0.64) kind = 'twin';
      else if (r < 0.79) kind = 'decoy';
      else if (r < 0.90) kind = 'quad';
      else kind = 'single';
      const pat = buildPattern(kind, G.endlessCursor, travel, [0, 1, 2, 3], G.endlessPrevColor, G.endlessPrevAngle);
      for (let i = 0; i < pat.items.length; i++) G.schedule.push(pat.items[i]);
      G.endlessPrevColor = pat.lastColor;
      G.endlessPrevAngle = pat.lastAngle;
      G.endlessCursor += pat.duration + gapBase + (kind === 'single' ? 0.05 : 0);
    }
  }

  // ==========================================================================
  // 8. Gameplay flow
  // ==========================================================================

  function resetRun() {
    G.gameTime = 0; G.timeSurvived = 0; G.score = 0; G.displayScore = 0;
    G.streak = 0; G.maxStreak = 0; G.parries = 0; G.perfects = 0; G.misses = 0;
    G.hearts = MAX_HEARTS; G.charge = 0;
    G.pulseUnlocked = false; G.pulseUsedThisStage = false;
    G.pulseActiveUntil = 0; G.pulseFreezeUntil = 0; G.pulseFx = null;
    G.activeColor = 0; G.unlocked = 3; G.lastSwitchAt = -99; G.lastSwitchColor = -1;
    G.waves.length = 0; G.latePending.length = 0; G.particles.length = 0; G.floaters.length = 0; G.ripples.length = 0;
    G.schedule = []; G.spawnCursor = 0; G.nextId = 1;
    G.stageIndex = 0; G.stageStart = 0;
    G.endless = false; G.endlessStart = 0; G.endlessCursor = 0; G.endlessLevel = 1;
    G.endlessPrevColor = -1; G.endlessPrevAngle = null;
    G.finalPhase = false; G.final = null; G.finalPendingAt = 0; G.finalIteration = 0; G.victory = false;
    G.quietShown = {};
    G.shake = 0; G.hitstop = 0; G.coreFlash = 0; G.damageFlash = 0; G.shieldFlash = 0; G.perfectFlash = 0;
    G.bannerHideAt = 0; G.toastHideAt = 0;
    G.lastFinalBonus = 0;
    G.hud.scoreTxt = ''; G.hud.streakTxt = ''; G.hud.multTxt = ''; G.hud.multCls = '';
    G.hud.comboVisible = null; G.hud.stageTxt = ''; G.hud.pulseCls = ''; G.hud.pulseFill = -1; G.hud.pulseText = '';
    G.hud.readyAnnounced = false; G.hud.finalBarShown = null; G.hud.finalPipOn = -1; G.hud.finalBarColor = -1;
    G.hud.finalTxt = ''; G.hud.finalName = '';
    el.banner.classList.remove('show', 'danger', 'gold');
    el.toast.classList.remove('show');
    el.bossBar.hidden = true;
    el.newBest.hidden = true;
    el.finalScore.classList.remove('gold');
    el.comboBadge.hidden = true;
    el.comboBadge.classList.remove('mult-1', 'mult-2', 'mult-3', 'mult-5', 'pulse', 'pop');
    G.hud.bannerShown = false; G.hud.toastShown = false;
  }

  function stageBannerTitle(idx) {
    return t('stageWord') + ' ' + (idx + 1) + ' · ' + t(STAGES[idx].nameKey);
  }

  function stageLabel() {
    const compact = window.innerWidth < 560;
    if (G.endless) return compact ? (t('endlessWord') + ' ' + G.endlessLevel) : (t('stage4Name') + ' · ' + t('endlessLevel') + ' ' + G.endlessLevel);
    if (G.finalPhase) return t('finalWaveName');
    const names = [t('stage1Name'), t('stage2Name'), t('stage3Name')];
    const idx = Math.min(G.stageIndex, 2);
    if (compact) return (idx + 1) + '/3 · ' + names[idx];
    return t('stageWord') + ' ' + (idx + 1) + '/3 · ' + names[idx];
  }
  function entryStageLabel(e) {
    if (e.won) return t('victoryTitle');
    if (e.endless) return t('stage4Name') + ' ' + e.endlessLevel;
    if (e.reachedFinal) return t('finalWaveName');
    const idx = Math.min(Math.max(0, e.stageIndex), 2);
    return t('stageWord') + ' ' + (idx + 1) + '/3';
  }

  function currentStageDot() {
    if (G.endless) return STAGES[3].dot;
    if (G.finalPhase) return '#ff5a76';
    return STAGES[Math.min(G.stageIndex, 2)].dot;
  }
  function updateStagePill() {
    el.stageLabel.textContent = stageLabel();
    G.hud.stageTxt = stageLabel();
    el.stageDot.style.background = currentStageDot();
    el.stageDot.style.color = currentStageDot();
    el.stageDot.style.boxShadow = '0 0 8px ' + currentStageDot();
  }

  function startGame() {
    audio.unlock();
    audio.click();
    if (boothActive) {
      boothScreen = 'playing';
      boothLastActivityAt = 0;
      boothPendingEntry = null;
      boothSavedRunId = null;
    }
    resetRun();
    G.state = 'playing';
    G.schedule = buildRunSchedule();
    G.spawnCursor = 0;
    G.stageIndex = 0; G.stageStart = 0;
    G.unlocked = 3; G.activeColor = 0;
    G.lastSwitchAt = -99; G.lastSwitchColor = -1;
    hideScreens();
    el.hud.hidden = false;
    el.controls.hidden = false;
    document.body.dataset.state = 'playing';
    syncColorButtons(false);
    updateHearts(false);
    updateStagePill();
    el.scoreValue.textContent = '0';
    G.hud.scoreTxt = '0';
    updatePulseUI(true);
    showBanner(stageBannerTitle(0), t(STAGES[0].subKey), 2.0, false);
    audio.stageStart(0);
    audio.setBeat(STAGES[0].bpm, currentIntensity());
    audio.startBeat(STAGES[0].bpm, currentIntensity());
    focusGame();
  }

  function goMenu() {
    if (boothActive) {
      returnToBoothAttract();
      return;
    }
    audio.stopBeat();
    resetRun();
    G.state = 'menu';
    document.body.dataset.state = 'menu';
    el.hud.hidden = true;
    el.controls.hidden = true;
    syncColorButtons(false);
    updateHearts(false);
    updateStartBest();
    showOnlyScreen(el.screenStart);
  }

  function enterStage(idx) {
    G.stageIndex = idx;
    G.stageStart = G.gameTime;
    G.pulseUsedThisStage = false;
    // Stage-clear recovery: arriving at Stage 2 or Stage 3 below full hearts
    // restores +1 heart (never banks more than the maximum).
    if ((idx === 1 || idx === 2) && G.hearts < G.maxHearts) {
      G.hearts = Math.min(G.maxHearts, G.hearts + STAGE_HEAL);
      updateHearts(true);
      flashHeartsHeal();
      addFloater(view.cx, view.cy + view.coreR * 2.5, '+' + STAGE_HEAL + ' ♥', 1, 20, 1.6);
      showToast(t('heartRestored'));
      audio.heartRestore();
    }
    if (idx === 1) {
      G.unlocked = 4;
      syncColorButtons(true);
      addFloater(view.cx, view.cy - view.coreR * 2.6, t('greenUnlocked'), 3, 19, 1.8);
      addBurst(view.cx, view.cy, 3, { count: 26, power: 1.2 });
    }
    showBanner(stageBannerTitle(idx), t(STAGES[idx].subKey), 2.1, idx === 2);
    audio.stageStart(idx);
    audio.setBeat(STAGES[idx].bpm, currentIntensity());
    updateStagePill();
    updatePulseUI(true);
  }

  function beginFinalPhase() {
    G.finalPhase = true;
    G.finalPendingAt = G.gameTime + 0.9;
    G.schedule.length = 0;
    G.spawnCursor = 0;
    G.finalIteration = 0;
    showBanner(t('finalWave'), t('finalWaveSub'), 2.3, true);
    audio.finalWarn();
    audio.setBeat(142, 1);
    updateStagePill();
    updatePulseUI(true);
  }

  function startFinalWave(reattempt) {
    const travel = reattempt ? 5.5 : 8.0;
    const color = pickColor([0, 1, 2, 3], G.activeColor, 0);
    G.final = {
      travel, spawnAt: G.gameTime, hitAt: G.gameTime + travel,
      color, nextSwitchAt: G.gameTime + 0.9, switchEvery: FINAL_SWITCH_EVERY,
      angle: -Math.PI / 2, flash: 0, switched: 0,
    };
    G.finalIteration++;
    if (reattempt) showToast(t('finalRetry'));
    audio.finalSwitch(color);
    updateStagePill();
  }

  function updateFinal(dt) {
    const f = G.final;
    if (!f) return;
    f.flash *= Math.exp(-dt * 5);
    f.switched *= Math.exp(-dt * 5);
    if (G.gameTime >= f.nextSwitchAt) {
      f.nextSwitchAt += f.switchEvery;
      if (f.hitAt - G.gameTime > 0.55) {
        f.color = pickColor([0, 1, 2, 3], f.color, 0);
        f.flash = 1; f.switched = 1;
        audio.finalSwitch(f.color);
        const p = clamp((G.gameTime - f.spawnAt) / f.travel);
        const r = lerp(spawnRadiusFor(f.angle), view.shieldR, p);
        const bx = view.cx + Math.cos(f.angle) * r, by = view.cy + Math.sin(f.angle) * r;
        addBurst(bx, by, f.color, { count: 14, power: 1.0 });
      }
    }
    if (G.gameTime >= f.hitAt) resolveFinalWave();
  }

  function resolveFinalWave() {
    const f = G.final;
    if (!f) return;
    const match = G.activeColor === f.color;
    const bx = view.cx + Math.cos(f.angle) * view.shieldR;
    const by = view.cy + Math.sin(f.angle) * view.shieldR;
    if (match) {
      const perfect = (G.gameTime - G.lastSwitchAt <= PERFECT_WINDOW) && G.lastSwitchColor === f.color;
      G.streak++;
      G.maxStreak = Math.max(G.maxStreak, G.streak);
      G.parries++;
      if (perfect) G.perfects++;
      const pts = Math.round(FINAL_BONUS * streakMult(G.streak) * pulseMult());
      G.score += pts;
      G.lastFinalBonus = pts;
      G.final = null;
      G.victory = true;
      G.coreFlash = 1; G.perfectFlash = 1; G.shieldFlash = 1;
      G.shake = motion.reduced ? 0 : 16;
      addRipple(f.angle, f.color, true);
      addRipple(f.angle, f.color, true);
      addBurst(bx, by, f.color, { count: 70, power: 2.6, shards: true });
      addBurst(view.cx, view.cy, f.color, { count: 44, power: 2.1, shards: true });
      addFloater(bx, by + 38, '+' + fmt(pts), f.color, 30, 1.7);
      addFloater(view.cx, view.cy - view.coreR * 2.2, t('victoryTitle'), f.color, 26, 1.7);
      stopRun(true);
    } else {
      G.misses++;
      G.streak = 0; G.charge = 0;
      G.hearts = Math.max(0, G.hearts - 1);
      G.damageFlash = 1;
      G.shake = motion.reduced ? 0 : 16;
      G.hitstop = motion.reduced ? 0 : 0.04;
      addRipple(f.angle, f.color, false);
      addBurst(bx, by, f.color, { count: 26, power: 1.5 });
      addFloater(bx, by + 26, '−1 ♥', 1, 24, 1.2);
      audio.miss();
      updateHearts(true);
      G.final = null;
      if (G.hearts <= 0) {
        stopRun(false);
      } else {
        G.finalPendingAt = G.gameTime + 1.5;
        showToast(t('finalRetry'));
      }
    }
  }

  // Called whenever the playable run ends (death or victory).
  function stopRun(won) {
    if (G.state !== 'playing') return;
    G.state = won ? 'victory' : 'gameover';
    audio.stopBeat();
    if (won) audio.victory(); else audio.gameOver();
    if (won) audio.stopBeat();
    finishRun(!!won);
  }

  function finishRun(won) {
    const prevBest = parseInt(store.get(KEYS.best, '0'), 10) || 0;
    const isNewBest = G.score > prevBest;
    if (isNewBest) store.set(KEYS.best, G.score);
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      score: G.score,
      stageIndex: G.stageIndex,
      endless: G.endless,
      endlessLevel: G.endlessLevel,
      reachedFinal: G.finalPhase,
      won: !!won,
      maxStreak: G.maxStreak,
      perfects: G.perfects,
      parries: G.parries,
      misses: G.misses,
      time: Math.round(G.timeSurvived * 10) / 10,
      date: Date.now(),
    };
    let scores = store.getJSON(KEYS.scores, []);
    if (!Array.isArray(scores)) scores = [];
    scores.push(entry);
    scores.sort((a, b) => (b.score - a.score) || (b.date - a.date));
    store.setJSON(KEYS.scores, scores.slice(0, 5));
    G.lastEntry = entry;
    G.lastWon = !!won;
    G.lastIsNewBest = isNewBest;
    updateStartBest();
    document.body.dataset.state = won ? 'victory' : 'gameover';
    if (boothActive) {
      boothPendingEntry = entry;
      showBoothRunResult();
    } else {
      renderResultScreen();
      showOnlyScreen(el.screenGameover);
    }
  }

  function continueEndless() {
    if (G.state !== 'victory') return;
    audio.unlock();
    audio.click();
    G.state = 'playing';
    G.victory = false;
    G.endless = true;
    G.endlessStart = G.gameTime;
    G.endlessCursor = G.gameTime + 2.0;
    G.endlessLevel = 1;
    G.endlessPrevColor = -1; G.endlessPrevAngle = null;
    G.stageIndex = 3;
    G.pulseUsedThisStage = false;
    G.schedule = [];
    G.spawnCursor = 0;
    G.final = null; G.finalPhase = false;
    G.hearts = Math.max(1, G.hearts);
    G.charge = 0;
    el.hud.hidden = false; el.controls.hidden = false;
    hideScreens();
    document.body.dataset.state = 'playing';
    showBanner(stageBannerTitle(3), t(STAGES[3].subKey), 1.9, false);
    audio.stageStart(3);
    audio.setBeat(136, currentIntensity());
    audio.startBeat(136, currentIntensity());
    updateStagePill();
    updatePulseUI(true);
    focusGame();
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    audio.stopBeat();
    el.banner.classList.remove('show');
    el.toast.classList.remove('show');
    G.bannerHideAt = 0; G.toastHideAt = 0;
    G.hud.bannerShown = false; G.hud.toastShown = false;
    renderPauseStats();
    document.body.dataset.state = 'paused';
    showOnlyScreen(el.screenPause);
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    hideScreens();
    document.body.dataset.state = 'playing';
    audio.unlock();
    audio.setBeat(currentBpm(), currentIntensity());
    audio.startBeat(currentBpm(), currentIntensity());
    focusGame();
  }

  // ==========================================================================
  // 9. Input actions
  // ==========================================================================

  function setColor(i) {
    if (G.state !== 'playing') return;
    if (i < 0 || i >= 4 || i >= G.unlocked) return;
    if (i === G.activeColor) return;
    G.activeColor = i;
    G.lastSwitchAt = G.gameTime;
    G.lastSwitchColor = i;
    G.coreFlash = Math.max(G.coreFlash, 0.6);
    G.shieldFlash = 1;
    syncColorButtons(false);
    audio.switchColor(i);
    addBurst(view.cx, view.cy, i, { count: 6, power: 0.5 });
    // Shield-edge grace: a wave that just grazed the core can still be parried
    // by a colour switch made within SHIELD_GRACE seconds after its impact.
    for (let k = G.latePending.length - 1; k >= 0; k--) {
      const p = G.latePending[k];
      if (p.w.color === i) {
        G.latePending.splice(k, 1);
        parrySuccess(p.w, false, p.hx, p.hy);
      }
    }
  }
  function cycleColor(dir) {
    if (G.state !== 'playing') return;
    const n = G.unlocked;
    const next = (G.activeColor + dir + n) % n;
    setColor(next);
  }

  function activatePulse() {
    if (G.state !== 'playing') return;
    if (isPulseActive() || G.pulseUsedThisStage) return;
    if (!G.pulseUnlocked || G.charge < PULSE_MAX) return;
    G.pulseUsedThisStage = true;
    G.charge = 0;
    G.hud.readyAnnounced = false;
    G.pulseActiveUntil = G.gameTime + PULSE_DURATION;
    G.pulseFreezeUntil = G.gameTime + PULSE_FREEZE;
    G.coreFlash = 1; G.shieldFlash = 1; G.perfectFlash = 1;
    G.shake = motion.reduced ? 0 : 12;
    const mult = streakMult(G.streak);
    let bonus = 0, purged = 0;
    // Purge every wave on screen (the Final Wave is immune — it is the final boss).
    for (let i = 0; i < G.waves.length; i++) {
      const w = G.waves[i];
      if (G.gameTime < w.hitAt - 0.02) {
        const pts = 5 * mult;
        G.score += pts; bonus += pts; purged++;
        const p = clamp((G.gameTime - w.spawnAt) / w.travel);
        const r = lerp(spawnRadiusFor(w.angle), view.shieldR, p);
        const x = view.cx + Math.cos(w.angle) * r, y = view.cy + Math.sin(w.angle) * r;
        addBurst(x, y, w.color, { count: 16, power: 1.3, shards: true });
      }
    }
    G.waves.length = 0;
    // Freeze incoming waves for 2 s (shift every not-yet-spawned schedule item).
    for (let i = G.spawnCursor; i < G.schedule.length; i++) {
      const it = G.schedule[i];
      it.spawnAt += PULSE_FREEZE;
      it.hitAt += PULSE_FREEZE;
      if (it.decoy) { it.decoy.warnAt += PULSE_FREEZE; it.decoy.switchAt += PULSE_FREEZE; }
    }
    if (G.endless) G.endlessCursor += PULSE_FREEZE;
    if (G.final) {
      G.final.hitAt += PULSE_FREEZE;
      G.final.nextSwitchAt += PULSE_FREEZE;
    }
    G.pulseFx = { t: 0, dur: 1.15 };
    addFloater(view.cx, view.cy - view.coreR * 1.6, t('pulseFired'), 2, 26, 1.3);
    if (bonus > 0) addFloater(view.cx, view.cy + view.coreR * 1.4, '+' + fmt(bonus), 2, 22, 1.2);
    audio.pulse();
    updatePulseUI(true);
  }

  // ==========================================================================
  // 10. Wave spawning, resolution & per-frame update
  // ==========================================================================

  function spawnWave(it) {
    const w = {
      id: G.nextId++,
      color: it.color,
      kind: it.kind,
      arc: it.arc,
      weight: it.weight,
      angle: it.angle,
      hitAt: it.hitAt,
      travel: it.travel,
      spawnAt: it.spawnAt,
      decoy: it.decoy ? {
        toColor: it.decoy.toColor, warnAt: it.decoy.warnAt, switchAt: it.decoy.switchAt,
        switched: !!it.decoy.switched, warned: !!it.decoy.warned,
      } : null,
    };
    G.waves.push(w);
  }

  function updateDecoy(w) {
    if (!w.decoy || w.decoy.switched) return;
    if (!w.decoy.warned && G.gameTime >= w.decoy.warnAt) {
      w.decoy.warned = true;
      audio.decoyWarn();
    }
    if (G.gameTime >= w.decoy.switchAt) {
      w.decoy.switched = true;
      w.color = w.decoy.toColor;
      const p = clamp((G.gameTime - w.spawnAt) / w.travel);
      const r = lerp(spawnRadiusFor(w.angle), view.shieldR, p);
      const x = view.cx + Math.cos(w.angle) * r, y = view.cy + Math.sin(w.angle) * r;
      addBurst(x, y, w.color, { count: 14, power: 1.0 });
      audio.decoyShift(w.color);
    }
  }

  function resolveWave(w) {
    const hx = view.cx + Math.cos(w.angle) * view.shieldR;
    const hy = view.cy + Math.sin(w.angle) * view.shieldR;
    const match = G.activeColor === w.color;
    const safe = G.gameTime < G.pulseFreezeUntil;

    if (match) {
      const perfect = (G.gameTime - G.lastSwitchAt <= PERFECT_WINDOW) && G.lastSwitchColor === w.color;
      parrySuccess(w, perfect, hx, hy);
    } else if (safe) {
      // Frozen shield absorbs the hit harmlessly.
      const pts = 5 * streakMult(G.streak);
      G.score += pts;
      addRipple(w.angle, w.color, false);
      addBurst(hx, hy, w.color, { count: 8, power: 0.8 });
      addFloater(hx, hy - view.S * 0.07, '+' + fmt(pts), w.color, 16, 0.7);
      audio.block(Math.max(1, G.streak), false, w.color);
    } else if (SHIELD_GRACE > 0) {
      // Not matched yet — hold the verdict for SHIELD_GRACE seconds so a very
      // late (but human) colour switch still counts as a Parry.
      G.latePending.push({ w: w, hx: hx, hy: hy, expiresAt: G.gameTime + SHIELD_GRACE });
    } else {
      missWave(w, hx, hy);
    }
  }

  function parrySuccess(w, perfect, hx, hy) {
    G.streak++;
    G.maxStreak = Math.max(G.maxStreak, G.streak);
    G.parries++;
    if (perfect) G.perfects++;
    const sm = streakMult(G.streak);
    const tm = sm * pulseMult();
    const base = perfect ? 25 : 10;
    const pts = Math.round(base * tm);
    G.score += pts;
    if (!G.pulseUsedThisStage && !isPulseActive()) {
      G.charge = Math.min(PULSE_MAX, G.charge + (perfect ? 2 : 1));
    }
    G.coreFlash = Math.max(G.coreFlash, perfect ? 1 : 0.65);
    G.shieldFlash = 1;
    if (perfect) {
      G.perfectFlash = 1;
      if (!motion.reduced) G.hitstop = Math.max(G.hitstop, 0.05);
      G.shake = Math.max(G.shake, motion.reduced ? 0 : 4.5);
    } else if (!motion.reduced) {
      G.hitstop = Math.max(G.hitstop, 0.016);
      G.shake = Math.max(G.shake, 1.6);
    }
    addRipple(w.angle, w.color, perfect);
    addBurst(hx, hy, w.color, { count: perfect ? 28 : 14, power: perfect ? 1.45 : 1, shards: perfect });
    addFloater(hx, hy - view.S * 0.085, '+' + fmt(pts), perfect ? -1 : w.color, perfect ? 25 : 18, 0.85);
    if (perfect) addFloater(hx, hy - view.S * 0.19, t('perfect'), w.color, 15, 0.95);
    audio.block(G.streak, perfect, w.color);

    if (G.streak % 8 === 0) {
      const mult = streakMult(G.streak);
      audio.milestone(mult);
      addFloater(view.cx, view.cy - view.coreR * 2.05, t('comboMilestone') + '×' + mult, w.color, 19, 1.25);
      G.shake = Math.max(G.shake, motion.reduced ? 0 : 6);
    }
  }

  function missWave(w, hx, hy) {
    G.misses++;
    G.streak = 0;
    G.charge = 0;
    G.hearts = Math.max(0, G.hearts - 1);
    G.damageFlash = 1;
    G.shake = Math.max(G.shake, motion.reduced ? 0 : 14);
    if (!motion.reduced) G.hitstop = Math.max(G.hitstop, 0.04);
    addRipple(w.angle, w.color, false);
    addBurst(hx, hy, w.color, { count: 18, power: 1.25 });
    addFloater(hx, hy - view.S * 0.075, '−1 ♥', 1, 21, 1.05);
    audio.miss();
    updateHearts(true);
    if (G.hearts <= 0) stopRun(false);
  }

  function updateTimeline() {
    if (!G.endless) {
      if (G.stageIndex === 0 && G.gameTime >= STAGE1_END) enterStage(1);
      else if (G.stageIndex === 1 && G.gameTime >= STAGE2_END) enterStage(2);
      if (G.stageIndex === 2 && !G.finalPhase && G.gameTime >= FINAL_AT) beginFinalPhase();
      if (G.finalPhase && !G.final && !G.victory && G.gameTime >= G.finalPendingAt) {
        startFinalWave(G.finalIteration > 0);
      }
      if (G.stageIndex === 2) {
        for (let i = 0; i < QUIET_WINDOWS.length; i++) {
          const qs = QUIET_WINDOWS[i][0];
          if (!G.quietShown[qs] && G.gameTime >= qs && G.gameTime < qs + 3) {
            G.quietShown[qs] = true;
            showToast(t('breathe'));
          }
        }
      }
    }
    if (!G.pulseUnlocked && G.gameTime >= PULSE_UNLOCK_AT) {
      G.pulseUnlocked = true;
      if (G.charge >= PULSE_MAX && !G.pulseUsedThisStage) {
        G.hud.readyAnnounced = true;
        showToast(t('pulseReadyToast'));
        audio.readyChime();
      } else {
        showToast(t('pulseUnlockedToast'));
        G.hud.readyAnnounced = false;
      }
      updatePulseUI(true);
    }
  }

  function checkPulseReady() {
    if (G.pulseUnlocked && !G.pulseUsedThisStage && !isPulseActive() && G.charge >= PULSE_MAX) {
      if (!G.hud.readyAnnounced) {
        G.hud.readyAnnounced = true;
        showToast(t('pulseReadyToast'));
        audio.readyChime();
      }
    } else if (G.charge < PULSE_MAX) {
      G.hud.readyAnnounced = false;
    }
  }

  function updateGame(dt, rawDt) {
    G.gameTime += dt;
    G.timeSurvived = G.gameTime;
    G.coreFlash *= Math.exp(-dt * 9);
    G.shieldFlash *= Math.exp(-dt * 8);
    G.damageFlash *= Math.exp(-dt * 4.5);
    G.perfectFlash *= Math.exp(-dt * 8);
    G.shake *= Math.exp(-rawDt * 10);

    updateTimeline();
    if (G.state !== 'playing') return;

    if (G.endless) ensureEndlessSchedule();

    while (G.spawnCursor < G.schedule.length && G.gameTime >= G.schedule[G.spawnCursor].spawnAt) {
      const it = G.schedule[G.spawnCursor++];
      spawnWave(it);
    }
    if (G.spawnCursor > 70) {
      G.schedule.splice(0, G.spawnCursor - 10);
      G.spawnCursor = 10;
    }

    for (let i = 0; i < G.waves.length; i++) updateDecoy(G.waves[i]);

    for (let i = G.waves.length - 1; i >= 0; i--) {
      const w = G.waves[i];
      if (G.gameTime >= w.hitAt) {
        G.waves.splice(i, 1);
        resolveWave(w);
        if (G.state !== 'playing') return;
      }
    }

    // Shield-edge grace: unresolved grazes expire into a miss.
    for (let i = G.latePending.length - 1; i >= 0; i--) {
      const p = G.latePending[i];
      if (G.gameTime >= p.expiresAt) {
        G.latePending.splice(i, 1);
        missWave(p.w, p.hx, p.hy);
        if (G.state !== 'playing') return;
      }
    }

    updateFinal(dt);
    if (G.state !== 'playing') return;

    checkPulseReady();
    updateParticles(dt);
  }

  function updateAmbient(dt) {
    G.coreFlash *= Math.exp(-dt * 8);
    G.shieldFlash *= Math.exp(-dt * 8);
    G.damageFlash *= Math.exp(-dt * 4);
    G.perfectFlash *= Math.exp(-dt * 7);
    G.shake *= Math.exp(-dt * 9);
    updateParticles(dt);
  }

  function updateParticles(dt) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag; p.vy *= drag;
      p.rot += p.vr * dt;
    }
    for (let i = G.floaters.length - 1; i >= 0; i--) {
      const f = G.floaters[i];
      f.life -= dt;
      if (f.life <= 0) { G.floaters.splice(i, 1); continue; }
      f.y += f.vy * dt;
    }
    for (let i = G.ripples.length - 1; i >= 0; i--) {
      const r = G.ripples[i];
      r.t += dt;
      if (r.t >= r.dur) G.ripples.splice(i, 1);
    }
    if (G.pulseFx) {
      G.pulseFx.t += dt;
      if (G.pulseFx.t >= G.pulseFx.dur) G.pulseFx = null;
    }
  }

  // ==========================================================================
  // 11. Effects helpers
  // ==========================================================================

  function addBurst(x, y, colorIdx, opts) {
    opts = opts || {};
    const k = Math.max(0.7, view.S / 220);
    const power = opts.power || 1;
    let n = opts.count || 12;
    if (motion.reduced) n = Math.ceil(n / 3);
    if (G.particles.length > 420) n = Math.min(n, 6);
    const baseColor = COLORS[colorIdx].hex;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(70, 330) * k * power;
      const shard = !!opts.shards && i % 3 === 0;
      const life = rand(0.32, 0.8);
      G.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life, maxLife: life,
        size: (shard ? rand(2.4, 4.2) : rand(1.3, 3.6)) * k,
        color: i % 5 === 0 ? '#ffffff' : baseColor,
        kind: shard ? 'shard' : 'spark',
        drag: rand(2.2, 3.6), rot: rand(0, TAU), vr: rand(-9, 9),
      });
    }
  }

  function addFloater(x, y, text, colorIdx, size, dur) {
    const k = Math.max(0.85, Math.min(1.3, view.S / 230));
    G.floaters.push({
      x: clamp(x, view.S * 0.22, Math.max(view.S * 0.22 + 1, view.w - view.S * 0.22)),
      y, text, color: colorIdx,
      size: (size || 18) * k,
      life: dur || 0.9, maxLife: dur || 0.9,
      vy: -44 * k,
    });
    if (G.floaters.length > 26) G.floaters.shift();
  }

  function addRipple(angle, colorIdx, perfect) {
    G.ripples.push({ angle, color: colorIdx, perfect: !!perfect, t: 0, dur: perfect ? 0.5 : 0.38 });
    if (G.ripples.length > 24) G.ripples.shift();
  }

  // ==========================================================================
  // 12. Rendering
  // ==========================================================================

  function beatPulse(T) {
    if (motion.reduced) return 0;
    const bpm = (G.state === 'playing') ? currentBpm() : 100;
    const phase = ((T * bpm) / 60) % 1;
    return Math.exp(-phase * 5);
  }

  function attractColor(T) {
    if (motion.reduced) return 0;
    return Math.floor(T / 1.9) % 4;
  }

  function drawBackdrop(c, T) {
    // Base fill
    c.fillStyle = '#05030f';
    c.fillRect(0, 0, view.w, view.h);
    // Nebula glows
    const g1 = c.createRadialGradient(view.w * 0.18, view.h * 0.2, 0, view.w * 0.18, view.h * 0.2, Math.max(view.w, view.h) * 0.55);
    g1.addColorStop(0, 'rgba(90, 60, 200, 0.18)');
    g1.addColorStop(1, 'rgba(90, 60, 200, 0)');
    c.fillStyle = g1; c.fillRect(0, 0, view.w, view.h);
    const g2 = c.createRadialGradient(view.w * 0.85, view.h * 0.82, 0, view.w * 0.85, view.h * 0.82, Math.max(view.w, view.h) * 0.5);
    g2.addColorStop(0, 'rgba(30, 150, 190, 0.12)');
    g2.addColorStop(1, 'rgba(30, 150, 190, 0)');
    c.fillStyle = g2; c.fillRect(0, 0, view.w, view.h);

    // Stars
    const stars = view.stars;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = motion.reduced ? 0.62 : 0.35 + 0.55 * Math.abs(Math.sin(T * s.sp + s.ph));
      const x = motion.reduced ? s.x : s.x + Math.sin(T * 0.07 + s.ph) * s.dx;
      const y = motion.reduced ? s.y : s.y + Math.cos(T * 0.05 + s.ph * 1.3) * s.dy;
      c.fillStyle = s.tint + tw.toFixed(3) + ')';
      c.beginPath(); c.arc(x, y, s.r, 0, TAU); c.fill();
    }
  }

  function drawArenaBackground(c, T, colorIdx) {
    const cx = view.cx, cy = view.cy, S = view.S;
    const bp = beatPulse(T);
    // Stage halo behind the core
    const halo = c.createRadialGradient(cx, cy, view.coreR * 0.5, cx, cy, S * 1.75);
    halo.addColorStop(0, colA(colorIdx, 0.14 + 0.05 * bp));
    halo.addColorStop(0.55, colA(colorIdx, 0.04));
    halo.addColorStop(1, colA(colorIdx, 0));
    c.fillStyle = halo;
    c.beginPath(); c.arc(cx, cy, S * 1.75, 0, TAU); c.fill();

    // Polar grid
    c.save();
    c.strokeStyle = 'rgba(150, 170, 255, ' + (0.055 + 0.03 * bp).toFixed(3) + ')';
    c.lineWidth = 1;
    const radii = [S * 1.03, S * 1.34, S * 1.68, S * 2.02, S * 2.42];
    for (let i = 0; i < radii.length; i++) {
      if (radii[i] > Math.hypot(view.w, view.h) * 0.62) continue;
      c.beginPath(); c.arc(cx, cy, radii[i], 0, TAU); c.stroke();
    }
    const rot = motion.reduced ? 0 : T * 0.035;
    c.strokeStyle = 'rgba(150, 170, 255, 0.045)';
    for (let i = 0; i < 12; i++) {
      const a = rot + (i * TAU) / 12;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * S * 0.92, cy + Math.sin(a) * S * 0.92);
      c.lineTo(cx + Math.cos(a) * S * 2.3, cy + Math.sin(a) * S * 2.3);
      c.stroke();
    }
    // Outer dashed orbit
    c.strokeStyle = 'rgba(160, 190, 255, 0.08)';
    c.lineWidth = Math.max(1, S * 0.008);
    c.setLineDash([S * 0.05, S * 0.12]);
    c.lineDashOffset = motion.reduced ? 0 : -T * S * 0.03;
    c.beginPath(); c.arc(cx, cy, S * 1.18, 0, TAU); c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  function drawShapePath(c, shape, x, y, r) {
    c.beginPath();
    if (shape === 'circle') {
      c.arc(x, y, r * 0.86, 0, TAU);
    } else if (shape === 'triangle') {
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const px = x + Math.cos(a) * r * 1.1, py = y + Math.sin(a) * r * 1.1 + r * 0.06;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    } else if (shape === 'diamond') {
      c.moveTo(x, y - r * 1.14); c.lineTo(x + r * 0.9, y); c.lineTo(x, y + r * 1.14); c.lineTo(x - r * 0.9, y);
      c.closePath();
    } else if (shape === 'star') {
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 4;
        const rr = i % 2 === 0 ? r * 1.2 : r * 0.42;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    }
  }

  function drawBadge(c, colorIdx, x, y, r, T) {
    const col = COLORS[colorIdx];
    c.save();
    c.shadowColor = col.hex;
    c.shadowBlur = r * 1.15;
    c.fillStyle = 'rgba(7, 4, 22, 0.92)';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.shadowBlur = 0;
    c.lineWidth = Math.max(2, r * 0.15);
    c.strokeStyle = col.hex;
    c.beginPath(); c.arc(x, y, r * 0.93, 0, TAU); c.stroke();
    c.fillStyle = col.hex;
    drawShapePath(c, col.shape, x, y, r * 0.56);
    c.fill();
    c.restore();
  }

  function drawShieldTrack(c, T) {
    const cx = view.cx, cy = view.cy, S = view.S;
    // Track ring
    c.save();
    c.strokeStyle = 'rgba(170, 190, 255, 0.09)';
    c.lineWidth = S * 0.06;
    c.beginPath(); c.arc(cx, cy, view.shieldR, 0, TAU); c.stroke();
    // Outer fine dashed ring
    c.strokeStyle = 'rgba(170, 190, 255, 0.14)';
    c.lineWidth = Math.max(1, S * 0.008);
    c.setLineDash([S * 0.02, S * 0.07]);
    c.lineDashOffset = motion.reduced ? 0 : T * S * 0.02;
    c.beginPath(); c.arc(cx, cy, view.shieldR + S * 0.085, 0, TAU); c.stroke();
    c.setLineDash([]);

    // Incoming impact markers on the shield ring
    if (G.state !== 'menu') {
      for (let i = 0; i < G.waves.length; i++) {
        const w = G.waves[i];
        const p = clamp((G.gameTime - w.spawnAt) / w.travel);
        c.globalAlpha = 0.35 + 0.5 * p;
        c.strokeStyle = COLORS[w.color].hex;
        c.lineWidth = S * 0.035;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(cx, cy, view.shieldR, w.angle - 0.05, w.angle + 0.05);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function drawWave(c, w, T) {
    const p = clamp((G.gameTime - w.spawnAt) / w.travel);
    const r = lerp(spawnRadiusFor(w.angle), view.shieldR, p);
    const col = COLORS[w.color];
    const half = w.arc || 0.165;
    const lw = view.S * 0.058 * (w.weight || 1);
    const alpha = clamp(p * 7, 0, 1);
    const cx = view.cx, cy = view.cy;

    c.save();
    c.lineCap = 'round';
    // Trailing arcs
    for (let k = 1; k <= 3; k++) {
      c.globalAlpha = alpha * (0.20 / k);
      c.strokeStyle = col.hex;
      c.lineWidth = lw * (1 - k * 0.12);
      const rr = r + lw * k * 1.55;
      c.beginPath(); c.arc(cx, cy, rr, w.angle - half * 0.86, w.angle + half * 0.86); c.stroke();
    }
    c.globalAlpha = alpha;
    // Main glowing arc
    c.shadowColor = col.hex;
    c.shadowBlur = view.S * 0.11;
    c.strokeStyle = col.hex;
    c.lineWidth = lw;
    c.beginPath(); c.arc(cx, cy, r, w.angle - half, w.angle + half); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    c.lineWidth = lw * 0.26;
    c.beginPath(); c.arc(cx, cy, r, w.angle - half * 0.82, w.angle + half * 0.82); c.stroke();

    // Decoy warning flicker
    if (w.decoy && !w.decoy.switched && w.decoy.warned) {
      const flick = 0.5 + 0.5 * Math.sin(T * 32);
      c.strokeStyle = 'rgba(255, 240, 175, ' + (0.35 + 0.55 * flick).toFixed(3) + ')';
      c.lineWidth = lw * 0.17;
      c.setLineDash([lw * 0.9, lw * 0.65]);
      c.beginPath(); c.arc(cx, cy, r + lw * 0.55, w.angle - half, w.angle + half); c.stroke();
      c.setLineDash([]);
    }

    const x = cx + Math.cos(w.angle) * r;
    const y = cy + Math.sin(w.angle) * r;
    const br = view.S * 0.093 * Math.sqrt(w.weight || 1);
    drawBadge(c, w.color, x, y, br, T);

    // Decoy halo before the switch
    if (w.decoy && !w.decoy.switched && w.decoy.warned) {
      const pulse = 0.5 + 0.5 * Math.sin(T * 22);
      c.strokeStyle = 'rgba(255, 240, 170, ' + (0.5 + 0.4 * pulse).toFixed(3) + ')';
      c.lineWidth = Math.max(1.6, br * 0.12);
      c.setLineDash([br * 0.5, br * 0.36]);
      c.beginPath(); c.arc(x, y, br * (1.5 + 0.18 * pulse), 0, TAU); c.stroke();
      c.setLineDash([]);
    }

    // Approach timing ring (shrinks onto the badge at impact)
    const ringR = br * (1 + 2.1 * (1 - p));
    c.strokeStyle = colA(w.color, 0.55 * clamp((p - 0.3) / 0.45, 0, 1));
    c.lineWidth = Math.max(1.2, view.S * 0.012);
    c.beginPath(); c.arc(x, y, ringR, 0, TAU); c.stroke();
    c.restore();
  }

  function drawWaves(c, T) {
    for (let i = 0; i < G.waves.length; i++) drawWave(c, G.waves[i], T);
  }

  function drawAttractArc(c, angle, radius, half, colorIdx) {
    const col = COLORS[colorIdx];
    const lw = view.S * 0.055;
    const cx = view.cx, cy = view.cy;
    c.save();
    c.lineCap = 'round';
    c.globalAlpha = 0.85;
    c.shadowColor = col.hex; c.shadowBlur = view.S * 0.12;
    c.strokeStyle = col.hex; c.lineWidth = lw;
    c.beginPath(); c.arc(cx, cy, radius, angle - half, angle + half); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = lw * 0.26;
    c.beginPath(); c.arc(cx, cy, radius, angle - half * 0.82, angle + half * 0.82); c.stroke();
    const x = cx + Math.cos(angle) * radius, y = cy + Math.sin(angle) * radius;
    c.globalAlpha = 1;
    drawBadge(c, colorIdx, x, y, view.S * 0.095, 0);
    c.restore();
  }

  function drawAttractArcs(c, T) {
    const t = motion.reduced ? 0 : T;
    const cols = [1, 2, 3];
    for (let k = 0; k < 3; k++) {
      const angle = t * (0.34 - k * 0.08) + k * 2.15 + 0.4;
      const radius = view.shieldR + view.S * (0.26 + k * 0.24) + Math.sin(t * 1.1 + k) * view.S * 0.03;
      drawAttractArc(c, angle, radius, 0.15, cols[k]);
    }
  }

  function drawShieldActive(c, T, colorIdx) {
    const col = COLORS[colorIdx];
    const cx = view.cx, cy = view.cy, S = view.S;
    const sR = view.shieldR;
    const flash = G.state === 'menu' ? 0 : G.shieldFlash;
    c.save();
    c.shadowColor = col.hex;
    c.shadowBlur = S * (0.085 + 0.15 * flash);
    c.strokeStyle = col.hex;
    c.lineWidth = S * 0.036;
    c.lineCap = 'round';
    c.beginPath(); c.arc(cx, cy, sR, 0, TAU); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    c.lineWidth = S * 0.01;
    c.beginPath(); c.arc(cx, cy, sR, 0, TAU); c.stroke();
    // Rotating dash highlight
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = S * 0.016;
    c.setLineDash([S * 0.22, S * 0.52]);
    c.lineDashOffset = motion.reduced ? 0 : -T * S * 0.06;
    c.beginPath(); c.arc(cx, cy, sR, 0, TAU); c.stroke();
    c.setLineDash([]);
    // Orbiting beads
    const spin = motion.reduced ? 0 : T * 0.25;
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * TAU) / 6;
      c.fillStyle = 'rgba(255, 255, 255, 0.75)';
      c.beginPath(); c.arc(cx + Math.cos(a) * sR, cy + Math.sin(a) * sR, S * 0.014, 0, TAU); c.fill();
    }
    // Pulse ×2 aura
    if (G.state !== 'menu' && G.pulseActiveUntil > G.gameTime) {
      c.strokeStyle = 'rgba(255, 225, 130, ' + (0.38 + 0.3 * Math.sin(T * 10)).toFixed(3) + ')';
      c.lineWidth = S * 0.02;
      c.shadowColor = '#ffd23f'; c.shadowBlur = S * 0.12;
      c.beginPath(); c.arc(cx, cy, sR + S * 0.075, 0, TAU); c.stroke();
      c.shadowBlur = 0;
    }
    // Freeze shimmer
    if (G.state !== 'menu' && G.pulseFreezeUntil > G.gameTime) {
      c.strokeStyle = 'rgba(190, 245, 255, 0.62)';
      c.lineWidth = S * 0.016;
      c.setLineDash([S * 0.05, S * 0.06]);
      c.lineDashOffset = motion.reduced ? 0 : T * S * 0.2;
      c.beginPath(); c.arc(cx, cy, sR + S * 0.13, 0, TAU); c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }

  function drawCore(c, T, colorIdx) {
    const col = COLORS[colorIdx];
    const cx = view.cx, cy = view.cy, S = view.S;
    const flash = G.state === 'menu' ? 0 : G.coreFlash;
    const bp = beatPulse(T);
    const r = view.coreR * (1 + (motion.reduced ? 0 : 0.04 * Math.sin(T * 2.2)) + 0.10 * flash + 0.025 * bp);
    c.save();
    // Aura
    const auraR = view.coreR * 3.1;
    const aura = c.createRadialGradient(cx, cy, r * 0.4, cx, cy, auraR);
    aura.addColorStop(0, colA(colorIdx, 0.36 + 0.25 * flash));
    aura.addColorStop(0.45, colA(colorIdx, 0.12));
    aura.addColorStop(1, colA(colorIdx, 0));
    c.fillStyle = aura;
    c.beginPath(); c.arc(cx, cy, auraR, 0, TAU); c.fill();
    // Breathing rings
    for (let k = 1; k <= 2; k++) {
      const rr = r * (1.32 + k * 0.26) + (motion.reduced ? 0 : Math.sin(T * 1.6 + k) * S * 0.012);
      c.strokeStyle = colA(colorIdx, 0.28 / k);
      c.lineWidth = Math.max(1.2, S * 0.009);
      c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.stroke();
    }
    // Body
    const grad = c.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.08, cx, cy, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, col.light);
    grad.addColorStop(0.72, col.hex);
    grad.addColorStop(1, col.dark);
    c.shadowColor = col.hex;
    c.shadowBlur = S * (0.10 + 0.14 * flash);
    c.fillStyle = grad;
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.shadowBlur = 0;
    // Rotating prism facets
    c.save();
    c.translate(cx, cy);
    c.rotate(motion.reduced ? 0 : T * 0.16);
    c.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    c.lineWidth = Math.max(1.2, r * 0.04);
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      const px = Math.cos(a) * r * 0.88, py = Math.sin(a) * r * 0.88;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.stroke();
    c.restore();
    // Sigil glyph
    c.fillStyle = 'rgba(6, 4, 20, 0.86)';
    drawShapePath(c, col.shape, cx, cy, r * 0.52);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = Math.max(1.2, r * 0.035);
    c.stroke();
    if (col.shape === 'circle') {
      // hollow ring + bright pupil so the circle sigil does not read as a dark pit
      c.fillStyle = col.hex;
      c.beginPath(); c.arc(cx, cy, r * 0.235, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      c.lineWidth = Math.max(1, r * 0.025);
      c.stroke();
    }
    // Rim
    c.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    c.lineWidth = Math.max(1.5, r * 0.035);
    c.beginPath(); c.arc(cx, cy, r * 0.985, 0, TAU); c.stroke();
    c.restore();
  }

  function drawFinalWave(c, T) {
    const f = G.final;
    if (!f) return;
    const p = clamp((G.gameTime - f.spawnAt) / f.travel);
    const r = lerp(finalSpawnRadius(), view.shieldR, p);
    const col = COLORS[f.color];
    const half = 0.44;
    const lw = view.S * 0.105;
    const cx = view.cx, cy = view.cy;
    c.save();
    c.lineCap = 'round';
    for (let k = 1; k <= 4; k++) {
      c.globalAlpha = 0.22 / k;
      c.strokeStyle = col.hex;
      c.lineWidth = lw * (1 - k * 0.08);
      c.beginPath(); c.arc(cx, cy, r + lw * k * 1.4, f.angle - half * 0.8, f.angle + half * 0.8); c.stroke();
    }
    c.globalAlpha = 1;
    c.shadowColor = col.hex; c.shadowBlur = view.S * 0.2;
    c.strokeStyle = col.hex; c.lineWidth = lw;
    c.beginPath(); c.arc(cx, cy, r, f.angle - half, f.angle + half); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255, 255, 255, 0.95)'; c.lineWidth = lw * 0.22;
    c.beginPath(); c.arc(cx, cy, r, f.angle - half * 0.85, f.angle + half * 0.85); c.stroke();

    const bx = cx + Math.cos(f.angle) * r, by = cy + Math.sin(f.angle) * r;
    const br = view.S * 0.17;
    // Eclipse rings around the badge
    c.save();
    c.translate(bx, by);
    c.rotate(motion.reduced ? 0 : T * 0.7);
    c.strokeStyle = colA(f.color, 0.78);
    c.lineWidth = Math.max(2, br * 0.07);
    c.setLineDash([br * 0.34, br * 0.26]);
    c.beginPath(); c.arc(0, 0, br * 1.55, 0, TAU); c.stroke();
    c.setLineDash([]);
    c.rotate(motion.reduced ? 0 : -T * 1.6);
    c.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    c.lineWidth = Math.max(1.5, br * 0.045);
    c.beginPath(); c.arc(0, 0, br * 1.92, 0.3, 2.3); c.stroke();
    c.beginPath(); c.arc(0, 0, br * 1.92, 0.3 + Math.PI, 2.3 + Math.PI); c.stroke();
    c.restore();

    drawBadge(c, f.color, bx, by, br, T);

    // Countdown ring until the next colour switch
    const remainSwitch = clamp((f.nextSwitchAt - G.gameTime) / f.switchEvery);
    c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    c.lineWidth = Math.max(2.5, br * 0.1);
    c.beginPath(); c.arc(bx, by, br * 1.3, 0, TAU); c.stroke();
    c.strokeStyle = col.hex;
    c.lineWidth = Math.max(2.5, br * 0.1);
    c.lineCap = 'round';
    c.beginPath(); c.arc(bx, by, br * 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * remainSwitch); c.stroke();

    // Impact warning
    if (p > 0.86) {
      c.strokeStyle = 'rgba(255, 255, 255, ' + (0.3 + 0.3 * Math.sin(T * 24)).toFixed(3) + ')';
      c.lineWidth = Math.max(2, view.S * 0.018);
      c.beginPath(); c.arc(cx, cy, view.shieldR, 0, TAU); c.stroke();
    }
    c.restore();
  }

  function drawEffects(c, T) {
    const cx = view.cx, cy = view.cy, S = view.S;

    // Pulse shockwave
    if (G.pulseFx) {
      const fx = G.pulseFx;
      const k = clamp(fx.t / fx.dur);
      const r = view.coreR + (view.spawnR - view.coreR) * easeOutCubic(k);
      c.save();
      c.globalAlpha = (1 - k) * 0.9;
      c.strokeStyle = 'rgba(255, 235, 160, 0.85)';
      c.lineWidth = S * 0.05 * (1 - k * 0.6);
      c.shadowColor = '#ffd23f'; c.shadowBlur = S * 0.15;
      c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      c.lineWidth = S * 0.018 * (1 - k * 0.5);
      c.beginPath(); c.arc(cx, cy, r * 0.86, 0, TAU); c.stroke();
      c.restore();
    }

    // Ripples
    for (let i = 0; i < G.ripples.length; i++) {
      const rp = G.ripples[i];
      const k = clamp(rp.t / rp.dur);
      const col = COLORS[rp.color];
      const rad = view.shieldR + S * 0.16 * easeOutCubic(k);
      const half = (rp.perfect ? 0.34 : 0.24) + 0.35 * k;
      c.save();
      c.globalAlpha = (1 - k) * (1 - k);
      c.strokeStyle = rp.perfect ? '#ffffff' : col.hex;
      c.lineWidth = S * (rp.perfect ? 0.045 : 0.03) * (1 - k * 0.5);
      c.lineCap = 'round';
      c.shadowColor = col.hex; c.shadowBlur = S * 0.08;
      c.beginPath(); c.arc(cx, cy, rad, rp.angle - half, rp.angle + half); c.stroke();
      if (rp.perfect) {
        c.strokeStyle = col.hex;
        c.lineWidth = S * 0.022 * (1 - k * 0.5);
        c.beginPath(); c.arc(cx, cy, rad + S * 0.02, rp.angle - half * 0.8, rp.angle + half * 0.8); c.stroke();
      }
      c.restore();
    }

    // Spark particles (additive)
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < G.particles.length; i++) {
      const p = G.particles[i];
      if (p.kind === 'shard') continue;
      const a = clamp(p.life / p.maxLife);
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, TAU); c.fill();
    }
    c.restore();

    // Prism shards
    for (let i = 0; i < G.particles.length; i++) {
      const p = G.particles[i];
      if (p.kind !== 'shard') continue;
      const a = clamp(p.life / p.maxLife);
      c.save();
      c.globalAlpha = a;
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      c.beginPath();
      c.moveTo(0, -p.size * 1.5); c.lineTo(p.size, p.size); c.lineTo(-p.size, p.size * 0.8);
      c.closePath(); c.fill();
      c.restore();
    }

    // Floating score text
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.direction = 'ltr';
    for (let i = 0; i < G.floaters.length; i++) {
      const f = G.floaters[i];
      const k = clamp(f.life / f.maxLife);
      const a = k > 0.75 ? (1 - k) / 0.25 : Math.min(1, k / 0.35);
      c.globalAlpha = clamp(a, 0, 1);
      const fam = LANG === 'ar' ? "'Cairo', sans-serif" : "'Orbitron', 'Cairo', sans-serif";
      c.font = '900 ' + f.size.toFixed(1) + 'px ' + fam;
      const hex = f.color < 0 ? '#ffffff' : COLORS[f.color].hex;
      c.fillStyle = hex;
      c.shadowColor = f.color < 0 ? '#bfe8ff' : hex;
      c.shadowBlur = 14;
      c.fillText(f.text, f.x, f.y);
    }
    c.restore();
  }

  function drawFlash(c) {
    if (G.damageFlash > 0.01) {
      const cx = view.cx, cy = view.cy;
      const rr = Math.hypot(view.w, view.h) * 0.55;
      const g = c.createRadialGradient(cx, cy, view.S * 0.3, cx, cy, rr);
      g.addColorStop(0, 'rgba(255, 40, 80, 0)');
      g.addColorStop(1, 'rgba(255, 30, 70, ' + (0.45 * clamp(G.damageFlash)).toFixed(3) + ')');
      c.fillStyle = g;
      c.fillRect(0, 0, view.w, view.h);
    }
    if (G.perfectFlash > 0.01) {
      c.fillStyle = colA(G.activeColor, 0.075 * clamp(G.perfectFlash));
      c.fillRect(0, 0, view.w, view.h);
    }
  }

  function render(T) {
    const c = ctx;
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    c.clearRect(0, 0, view.w, view.h);
    drawBackdrop(c, T);

    const isMenu = G.state === 'menu';
    const colorIdx = isMenu ? attractColor(T) : G.activeColor;

    // Screen shake (not under reduced motion)
    let sx = 0, sy = 0;
    if (!motion.reduced && G.shake > 0.15) {
      sx = rand(-1, 1) * G.shake;
      sy = rand(-1, 1) * G.shake;
    }
    c.save();
    c.translate(sx, sy);
    drawArenaBackground(c, T, colorIdx);
    drawShieldTrack(c, T);
    if (isMenu) {
      drawAttractArcs(c, T);
    } else {
      drawWaves(c, T);
      drawFinalWave(c, T);
    }
    drawShieldActive(c, T, colorIdx);
    drawCore(c, T, colorIdx);
    if (!isMenu) drawEffects(c, T);
    c.restore();
    drawFlash(c);
  }

  // ==========================================================================
  // 13. HUD, screens & UI sync
  // ==========================================================================

  function setIcon(useEl, id) { if (useEl) useEl.setAttribute('href', id); }

  function syncSettingsUI() {
    const muted = audio.muted, beat = audio.beatOn;
    setIcon(el.soundBtnIc, muted ? '#ic-mute' : '#ic-sound');
    setIcon(el.soundStartIc, muted ? '#ic-mute' : '#ic-sound');
    setIcon(el.soundPauseIc, muted ? '#ic-mute' : '#ic-sound');
    const sLabel = t(muted ? 'soundOff' : 'soundOn');
    el.soundBtn.setAttribute('aria-label', sLabel); el.soundBtn.title = sLabel;
    el.soundBtn.classList.toggle('off', muted);
    el.soundStart.setAttribute('aria-label', sLabel); el.soundStart.title = sLabel; el.soundStart.classList.toggle('off', muted);
    el.soundPause.classList.toggle('off', muted);
    el.soundPauseLabel.textContent = sLabel;
    const bLabel = t(beat ? 'beatOn' : 'beatOff');
    el.beatStartLabel.textContent = bLabel; el.beatStart.classList.toggle('off', !beat);
    el.beatPauseLabel.textContent = bLabel; el.beatPause.classList.toggle('off', !beat);
    el.beatStart.setAttribute('aria-label', bLabel); el.beatStart.title = bLabel;
    el.beatPause.setAttribute('aria-label', bLabel); el.beatPause.title = bLabel;
    const langBtns = document.querySelectorAll('.lang-btn');
    for (let i = 0; i < langBtns.length; i++) {
      const btn = langBtns[i];
      const opts = btn.querySelectorAll('.lang-opt');
      for (let j = 0; j < opts.length; j++) opts[j].classList.toggle('active', opts[j].dataset.lang === LANG);
      btn.setAttribute('aria-label', t('langLabel'));
    }
    el.pauseBtn.setAttribute('aria-label', t('pauseLabel'));
    el.pauseBtn.title = t('pauseLabel');
  }

  // Build colour buttons once
  function buildColorButtons() {
    el.colorRow.innerHTML = '';
    for (let i = 0; i < COLORS.length; i++) {
      const col = COLORS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-btn';
      btn.dataset.color = String(i);
      btn.style.setProperty('--c', col.hex);
      btn.style.setProperty('--c-soft', 'rgba(' + col.rgb[0] + ',' + col.rgb[1] + ',' + col.rgb[2] + ',0.34)');
      btn.style.setProperty('--c-glow', 'rgba(' + col.rgb[0] + ',' + col.rgb[1] + ',' + col.rgb[2] + ',0.62)');
      btn.style.setProperty('--c-border', 'rgba(' + col.rgb[0] + ',' + col.rgb[1] + ',' + col.rgb[2] + ',0.55)');
      btn.innerHTML =
        '<span class="cb-ring">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-' + col.shape + '"/></svg>' +
          '<svg viewBox="0 0 24 24" class="ic cb-lock" aria-hidden="true"><use href="#ic-lock"/></svg>' +
        '</span>' +
        '<span class="cb-key">' + (i + 1) + '</span>' +
        '<span class="cb-name"></span>';
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        setColor(i);
      });
      btn.addEventListener('click', (e) => {
        // Keyboard-activated clicks (detail === 0) — pointer clicks are handled on pointerdown.
        if (e.detail === 0) { audio.unlock(); setColor(i); }
      });
      el.colorRow.appendChild(btn);
    }
  }

  function syncColorButtons(unlockedChanged) {
    const btns = el.colorRow.querySelectorAll('.color-btn');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      const locked = i >= G.unlocked;
      const active = i === G.activeColor && !locked;
      btn.classList.toggle('locked', locked);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const nameEl = btn.querySelector('.cb-name');
      const name = locked ? t('locked') : t(COLORS[i].nameKey);
      if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;
      const label = name + ' (' + (i + 1) + ')';
      if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
      if (unlockedChanged && i === 3 && !locked) {
        btn.classList.remove('flash'); void btn.offsetWidth; btn.classList.add('flash');
      }
    }
  }

  function updateHearts(animate) {
    const hearts = el.hearts.querySelectorAll('.heart');
    for (let i = 0; i < hearts.length; i++) {
      const h = hearts[i];
      const lost = i >= G.hearts;
      const wasLost = h.classList.contains('lost');
      if (lost && !wasLost) {
        h.classList.add('lost');
        if (animate && !motion.reduced) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
      } else if (!lost) {
        if (wasLost && animate && !motion.reduced) {
          h.classList.remove('lost');
          h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
        } else {
          h.classList.remove('lost');
        }
      }
    }
    el.hearts.setAttribute('aria-label', t('livesLabel') + ': ' + G.hearts + '/' + G.maxHearts);
  }

  function flashHeartsHeal() {
    el.hearts.classList.remove('heal');
    void el.hearts.offsetWidth;
    el.hearts.classList.add('heal');
  }

  function updatePulseUI(force) {
    let cls, text, fillPct;
    const remain = G.pulseActiveUntil - G.gameTime;
    if (G.state === 'playing' && remain > 0) {
      cls = 'active';
      fillPct = clamp(remain / PULSE_DURATION) * 100;
      text = '×2 · ' + remain.toFixed(1) + 's';
    } else if (G.pulseUsedThisStage) {
      cls = 'used'; fillPct = 0; text = t('pulseUsed');
    } else if (!G.pulseUnlocked) {
      cls = 'locked'; fillPct = (G.charge / PULSE_MAX) * 100; text = t('pulseLocked');
    } else if (G.charge >= PULSE_MAX) {
      cls = 'ready'; fillPct = 100; text = t('pulseReady');
    } else {
      cls = 'charging'; fillPct = (G.charge / PULSE_MAX) * 100; text = G.charge + '/' + PULSE_MAX;
    }
    fillPct = Math.round(clamp(fillPct, 0, 100));
    if (force || G.hud.pulseCls !== cls) {
      el.pulseBtn.classList.remove('locked', 'charging', 'ready', 'active', 'used');
      el.pulseBtn.classList.add(cls);
      el.pulseBtn.setAttribute('aria-disabled', cls === 'ready' ? 'false' : 'true');
      G.hud.pulseCls = cls;
    }
    if (force || G.hud.pulseFill !== fillPct) {
      el.pulseFill.style.width = fillPct + '%';
      G.hud.pulseFill = fillPct;
    }
    if (force || G.hud.pulseText !== text) {
      el.pulseState.textContent = text;
      G.hud.pulseText = text;
    }
  }

  function buildFinalPips() {
    el.bossPips.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const pip = document.createElement('span');
      pip.className = 'boss-pip';
      el.bossPips.appendChild(pip);
    }
  }

  function updateFinalBarUI() {
    const f = G.final;
    const show = !!f;
    if (show !== G.hud.finalBarShown) {
      el.bossBar.hidden = !show;
      G.hud.finalBarShown = show;
      if (show) { buildFinalPips(); G.hud.finalPipOn = -1; G.hud.finalBarColor = -1; }
    }
    if (!f) return;
    const remain = Math.max(0, f.hitAt - G.gameTime);
    const pipsOn = Math.max(0, Math.ceil((8 * remain) / f.travel));
    const tTxt = Math.ceil(remain) + 's';
    if (G.hud.finalTxt !== tTxt) { G.hud.finalTxt = tTxt; el.bossHpText.textContent = tTxt; }
    const nameTxt = t('finalWaveName') + ' · ' + t(COLORS[f.color].nameKey);
    if (G.hud.finalName !== nameTxt) { G.hud.finalName = nameTxt; el.bossName.textContent = nameTxt; }
    if (G.hud.finalPipOn !== pipsOn || G.hud.finalBarColor !== f.color) {
      G.hud.finalPipOn = pipsOn; G.hud.finalBarColor = f.color;
      const col = COLORS[f.color];
      const pips = el.bossPips.children;
      for (let i = 0; i < pips.length; i++) {
        const on = i < pipsOn;
        pips[i].classList.toggle('on', on);
        pips[i].style.background = on ? col.hex : '';
        pips[i].style.color = col.hex;
      }
      el.bossBar.style.borderColor = colA(f.color, 0.58);
      el.bossBar.style.boxShadow = '0 0 24px ' + colA(f.color, 0.3);
    }
  }

  function updateHudUI(dt) {
    if (G.state === 'menu') return;
    // Score count-up
    if (G.displayScore !== G.score) {
      const diff = G.score - G.displayScore;
      G.displayScore += diff * Math.min(1, dt * 14) + Math.sign(diff) * Math.min(Math.abs(diff), 1);
      if (Math.abs(G.score - G.displayScore) < 0.5) G.displayScore = G.score;
    }
    const sTxt = fmt(Math.round(G.displayScore));
    if (sTxt !== G.hud.scoreTxt) { G.hud.scoreTxt = sTxt; el.scoreValue.textContent = sTxt; }

    // Streak badge
    const showCombo = G.state === 'playing' && G.streak >= 2;
    if (showCombo !== G.hud.comboVisible) {
      el.comboBadge.hidden = !showCombo;
      G.hud.comboVisible = showCombo;
    }
    if (showCombo) {
      const sm = streakMult(G.streak);
      const pm = pulseMult();
      const tm = sm * pm;
      if (G.hud.streakTxt !== String(G.streak)) {
        G.hud.streakTxt = String(G.streak);
        el.comboNum.textContent = String(G.streak);
        if (!motion.reduced) {
          el.comboBadge.classList.remove('pop'); void el.comboBadge.offsetWidth; el.comboBadge.classList.add('pop');
        }
      }
      const mTxt = '×' + tm;
      if (G.hud.multTxt !== mTxt) { G.hud.multTxt = mTxt; el.comboMult.textContent = mTxt; }
      const cls = 'mult-' + sm + (pm > 1 ? ' pulse' : '');
      if (G.hud.multCls !== cls) {
        el.comboBadge.classList.remove('mult-1', 'mult-2', 'mult-3', 'mult-5', 'pulse');
        el.comboBadge.classList.add('mult-' + sm);
        if (pm > 1) el.comboBadge.classList.add('pulse');
        G.hud.multCls = cls;
      }
    }

    // Stage pill
    const lab = stageLabel();
    if (lab !== G.hud.stageTxt) {
      G.hud.stageTxt = lab;
      el.stageLabel.textContent = lab;
      el.stageDot.style.background = currentStageDot();
      el.stageDot.style.color = currentStageDot();
      el.stageDot.style.boxShadow = '0 0 8px ' + currentStageDot();
    }

    updatePulseUI(false);
    updateFinalBarUI();
  }

  function updateBannerToast(T) {
    const bShow = T < G.bannerHideAt;
    if (bShow !== G.hud.bannerShown) {
      el.banner.classList.toggle('show', bShow);
      G.hud.bannerShown = bShow;
    }
    const tShow = T < G.toastHideAt;
    if (tShow !== G.hud.toastShown) {
      el.toast.classList.toggle('show', tShow);
      G.hud.toastShown = tShow;
    }
  }

  function showBanner(title, sub, dur, danger) {
    el.bannerTitle.textContent = title;
    el.bannerSub.textContent = sub || '';
    el.banner.classList.remove('danger', 'gold');
    if (danger) el.banner.classList.add('danger');
    el.banner.classList.add('show');
    G.hud.bannerShown = true;
    G.bannerHideAt = performance.now() / 1000 + (dur || 1.8);
  }

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    G.hud.toastShown = true;
    G.toastHideAt = performance.now() / 1000 + 2.4;
  }

  function showOnlyScreen(screen) {
    const screens = [el.screenStart, el.screenPause, el.screenGameover, el.boothAttract, el.boothResult];
    for (let i = 0; i < screens.length; i++) screens[i].hidden = screens[i] !== screen;
  }
  function hideScreens() {
    el.screenStart.hidden = true;
    el.screenPause.hidden = true;
    el.screenGameover.hidden = true;
    el.boothAttract.hidden = true;
    el.boothResult.hidden = true;
  }

  function isBoothRequested() {
    try { return new URLSearchParams(location.search).get('booth') === '1'; } catch (e) { return false; }
  }

  function renderBoothScoreList(listElement, highlightId) {
    const scores = BoothCore ? BoothCore.loadBoothScores() : boothScores;
    boothScores = scores;
    listElement.textContent = '';
    if (!scores.length) {
      const empty = document.createElement('li');
      empty.className = 'booth-empty';
      empty.textContent = t('boothEmpty');
      listElement.appendChild(empty);
      return;
    }
    for (let i = 0; i < scores.length; i++) {
      const score = scores[i];
      const row = document.createElement('li');
      row.className = 'booth-score-row' + (score.id === highlightId ? ' me' : '');
      const rank = document.createElement('span');
      rank.className = 'booth-rank';
      rank.textContent = '#' + (i + 1);
      const initials = document.createElement('span');
      initials.className = 'booth-tag';
      initials.textContent = score.initials;
      const points = document.createElement('span');
      points.className = 'booth-points';
      points.textContent = fmt(score.score);
      const reached = document.createElement('span');
      reached.className = 'booth-reached';
      reached.textContent = entryStageLabel(score) + ' · ' + fmtTime(score.time);
      row.append(rank, initials, points, reached);
      listElement.appendChild(row);
    }
  }

  function renderBoothBoards(highlightId) {
    renderBoothScoreList(el.boothAttractList, highlightId);
    renderBoothScoreList(el.boothResultList, highlightId);
  }

  function clearBoothInitials() {
    for (let i = 0; i < el.boothInitials.length; i++) el.boothInitials[i].value = '';
    updateBoothSaveAvailability();
  }

  function boothInitialValue() {
    let value = '';
    for (let i = 0; i < el.boothInitials.length; i++) value += el.boothInitials[i].value;
    return BoothCore ? BoothCore.sanitizeInitials(value) : value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  }

  function updateBoothSaveAvailability() {
    if (!el.boothSaveBtn) return;
    const value = boothInitialValue();
    const empty = el.boothInitials.every((input) => !input.value);
    el.boothSaveBtn.disabled = !(empty || value.length === 3);
  }

  function showBoothRunResult() {
    boothScreen = 'result';
    boothSavedRunId = null;
    boothLastActivityAt = performance.now();
    el.hud.hidden = true;
    el.controls.hidden = true;
    el.bossBar.hidden = true;
    el.boothResultTitle.textContent = t(G.lastWon ? 'victoryTitle' : 'gameOverTitle');
    el.boothResultScore.textContent = fmt(boothPendingEntry.score);
    el.boothInitialEntry.hidden = false;
    el.boothWaiting.hidden = true;
    clearBoothInitials();
    renderBoothBoards(null);
    showOnlyScreen(el.boothResult);
  }

  function saveBoothEntry(initials) {
    const result = boothPendingEntry;
    if (!boothActive || !result || boothSavedRunId === result.id || !BoothCore) return false;
    const entry = {
      id: result.id,
      initials: BoothCore.initialsOrDefault(initials),
      score: result.score,
      stageIndex: result.stageIndex,
      endless: result.endless,
      endlessLevel: result.endlessLevel,
      reachedFinal: result.reachedFinal,
      won: result.won,
      time: result.time,
      date: Date.now(),
    };
    boothScores = BoothCore.addBoothScore(boothScores, entry);
    BoothCore.saveBoothScores(undefined, boothScores);
    boothSavedRunId = result.id;
    el.boothInitialEntry.hidden = true;
    el.boothWaiting.hidden = false;
    boothLastActivityAt = performance.now();
    renderBoothBoards(entry.id);
    return true;
  }

  function returnToBoothAttract() {
    if (!boothActive) return;
    audio.stopBeat();
    resetRun();
    G.state = 'menu';
    document.body.dataset.state = 'menu';
    el.hud.hidden = true;
    el.controls.hidden = true;
    syncColorButtons(false);
    updateHearts(false);
    updateStartBest();
    boothPendingEntry = null;
    boothSavedRunId = null;
    boothLastActivityAt = 0;
    clearBoothInitials();
    renderBoothBoards(null);
    showOnlyScreen(el.boothAttract);
    boothScreen = 'attract';
  }

  function enterBoothMode() {
    boothActive = true;
    document.body.classList.add('booth-mode');
    returnToBoothAttract();
  }

  function exitBoothMode() {
    if (!boothActive) return;
    boothActive = false;
    boothScreen = 'off';
    boothPendingEntry = null;
    boothLastActivityAt = 0;
    document.body.classList.remove('booth-mode');
    el.boothAttract.hidden = true;
    el.boothResult.hidden = true;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('booth');
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch (e) { /* URL/history may be unavailable in restricted browsers */ }
    goMenu();
  }

  function noteBoothActivity() {
    if (boothActive && boothScreen === 'result') boothLastActivityAt = performance.now();
  }

  function updateBoothIdle(nowMs) {
    if (!boothActive || boothScreen !== 'result' || !boothLastActivityAt || !BoothCore) return;
    if (!BoothCore.shouldAutoReturn(nowMs - boothLastActivityAt)) return;
    if (boothPendingEntry && boothSavedRunId !== boothPendingEntry.id) {
      saveBoothEntry(boothInitialValue());
    }
    returnToBoothAttract();
  }

  function updateStartBest() {
    const best = parseInt(store.get(KEYS.best, '0'), 10) || 0;
    el.startBest.textContent = fmt(best);
  }

  function renderPauseStats() {
    el.pauseStats.textContent = t('statScore') + ': ' + fmt(G.score) + ' · ' + stageLabel() + ' · ' + t('streak') + ' ' + G.streak;
  }

  function renderResultScreen() {
    const e = G.lastEntry;
    if (!e) return;
    const won = G.lastWon;
    el.overTitle.textContent = t(won ? 'victoryTitle' : 'gameOverTitle');
    el.newBest.hidden = !G.lastIsNewBest;
    el.finalScore.textContent = fmt(e.score);
    el.finalScore.classList.toggle('gold', won);
    const stageTxt = entryStageLabel(e);
    el.statStage.textContent = stageTxt;
    el.statStage.classList.toggle('arabic-val', LANG === 'ar');
    el.statCombo.textContent = String(e.maxStreak);
    el.statPerfect.textContent = String(e.perfects);
    el.statParried.textContent = String(e.parries);
    el.statTime.textContent = fmtTime(e.time);
    el.statMisses.textContent = String(e.misses);
    el.continueBtn.hidden = !won;
    el.shareLabel.textContent = t('shareScore');
    el.shareBtn.classList.remove('copied');
    renderBoard(e.id);
  }

  function renderBoard(highlightId) {
    let scores = store.getJSON(KEYS.scores, []);
    if (!Array.isArray(scores)) scores = [];
    el.boardList.innerHTML = '';
    if (!scores.length) {
      const li = document.createElement('li');
      li.className = 'board-empty';
      li.textContent = t('emptyBoard');
      el.boardList.appendChild(li);
      return;
    }
    for (let i = 0; i < scores.length; i++) {
      const s = scores[i];
      const li = document.createElement('li');
      if (s.id === highlightId) li.className = 'me';
      li.innerHTML =
        '<span class="board-rank">#' + (i + 1) + '</span>' +
        '<span class="board-score">' + fmt(s.score) + '</span>' +
        '<span class="board-stage">' + escapeHtml(entryStageLabel(s)) + '</span>' +
        '<span class="board-time">' + fmtTime(s.time) + '</span>';
      el.boardList.appendChild(li);
    }
  }

  function buildShareText() {
    const e = G.lastEntry || {
      score: G.score, stageIndex: G.stageIndex, endless: G.endless, endlessLevel: G.endlessLevel,
      reachedFinal: G.finalPhase, won: G.lastWon, maxStreak: G.maxStreak, perfects: G.perfects, time: G.timeSurvived,
    };
    let url = '';
    try { url = location.origin && location.origin !== 'null' ? location.href.split('?')[0].split('#')[0] : ''; } catch (err) { url = ''; }
    if (LANG === 'ar') {
      return '🛡️ حارس الألوان (Color Warden) — ' + fmt(e.score) + ' نقطة · ' + entryStageLabel(e) +
        ' · أعلى سلسلة ×' + e.maxStreak + ' · ' + e.perfects + ' صدّ مثالي!\nهل تستطيع حماية النواة المنشورية؟ ' + url;
    }
    return '🛡️ Color Warden — I scored ' + fmt(e.score) + ' pts · ' + entryStageLabel(e) +
      ' · best streak ×' + e.maxStreak + ' · ' + e.perfects + ' Perfect Parries!\nCan you guard the Prism Core? ' + url;
  }

  function shareScore() {
    const text = buildShareText();
    const done = (ok) => {
      el.shareLabel.textContent = t(ok ? 'shareCopied' : 'shareFailed');
      el.shareBtn.classList.toggle('copied', ok);
      audio.click();
      setTimeout(() => {
        if (el.shareLabel) el.shareLabel.textContent = t('shareScore');
        el.shareBtn.classList.remove('copied');
      }, 2400);
    };
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(!!ok);
      } catch (err) { done(false); }
    };
    try {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => done(true)).catch(() => fallback());
      } else {
        fallback();
      }
    } catch (err) { fallback(); }
  }

  function applyLanguage(lang, persist) {
    LANG = lang === 'en' ? 'en' : 'ar';
    if (persist !== false) store.set(KEYS.lang, LANG);
    const l = I18N[LANG];
    document.documentElement.lang = LANG;
    document.documentElement.dir = l.dir;
    document.title = LANG === 'ar' ? 'حارس الألوان · Color Warden' : 'Color Warden · حارس الألوان';
    const nodes = document.querySelectorAll('[data-i18n]');
    for (let i = 0; i < nodes.length; i++) {
      const key = nodes[i].getAttribute('data-i18n');
      if (l[key] !== undefined) nodes[i].textContent = l[key];
    }
    const ariaNodes = document.querySelectorAll('[data-i18n-aria]');
    for (let i = 0; i < ariaNodes.length; i++) {
      const key = ariaNodes[i].getAttribute('data-i18n-aria');
      if (l[key] !== undefined) ariaNodes[i].setAttribute('aria-label', l[key]);
    }
    // reset HUD text caches so they re-render in the new language
    G.hud.stageTxt = ''; G.hud.pulseText = ''; G.hud.pulseCls = ''; G.hud.pulseFill = -1;
    G.hud.multTxt = ''; G.hud.multCls = ''; G.hud.finalName = ''; G.hud.finalTxt = '';
    G.hud.finalBarColor = -1; G.hud.finalPipOn = -1;
    syncSettingsUI();
    syncColorButtons(false);
    updateHearts(false);
    updateStartBest();
    updateStagePill();
    updatePulseUI(true);
    if (G.state === 'paused') renderPauseStats();
    if (G.state === 'gameover' || G.state === 'victory') renderResultScreen();
    if (boothActive) {
      if (boothScreen === 'result' && boothPendingEntry) {
        el.boothResultTitle.textContent = t(G.lastWon ? 'victoryTitle' : 'gameOverTitle');
      }
      renderBoothBoards(boothSavedRunId);
    }
  }

  function focusGame() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignore */ }
  }

  // ==========================================================================
  // 14. Event wiring
  // ==========================================================================

  // Colour buttons
  buildColorButtons();

  // Play / start
  el.playBtn.addEventListener('click', () => startGame());
  el.boothModeBtn.addEventListener('click', () => enterBoothMode());
  el.boothAttract.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#booth-exit-attract')) return;
    if (boothActive && boothScreen === 'attract') startGame();
  });
  el.boothExitAttract.addEventListener('click', (e) => { e.stopPropagation(); exitBoothMode(); });
  el.boothExitResult.addEventListener('click', () => exitBoothMode());
  $('#booth-exit-pause').addEventListener('click', () => exitBoothMode());
  el.boothResult.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#booth-exit-result')) return;
    if (boothActive && boothScreen === 'result' && !el.boothWaiting.hidden) startGame();
  });
  el.boothSaveBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!el.boothSaveBtn.disabled) saveBoothEntry(boothInitialValue());
  });
  el.boothAgainBtn.addEventListener('click', () => startGame());

  for (let i = 0; i < el.boothInitials.length; i++) {
    const input = el.boothInitials[i];
    input.addEventListener('input', () => {
      const clean = BoothCore.sanitizeInitials(input.value);
      input.value = clean.slice(0, 1);
      for (let offset = 1; offset < clean.length && i + offset < el.boothInitials.length; offset++) {
        el.boothInitials[i + offset].value = clean[offset];
      }
      if (input.value && i < el.boothInitials.length - 1) el.boothInitials[i + 1].focus();
      updateBoothSaveAvailability();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !input.value && i > 0) {
        e.preventDefault();
        el.boothInitials[i - 1].value = '';
        el.boothInitials[i - 1].focus();
        updateBoothSaveAvailability();
      }
    });
    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = BoothCore.sanitizeInitials(e.clipboardData ? e.clipboardData.getData('text') : '');
      for (let offset = 0; offset < pasted.length && i + offset < el.boothInitials.length; offset++) {
        el.boothInitials[i + offset].value = pasted[offset];
      }
      const next = Math.min(i + pasted.length, el.boothInitials.length - 1);
      el.boothInitials[next].focus();
      updateBoothSaveAvailability();
    });
  }

  // Pause
  el.pauseBtn.addEventListener('click', () => { audio.unlock(); audio.click(); pauseGame(); });
  el.resumeBtn.addEventListener('click', () => { audio.click(); resumeGame(); });
  el.restartBtn.addEventListener('click', () => { audio.click(); startGame(); });
  el.quitBtn.addEventListener('click', () => { audio.click(); goMenu(); });
  el.againBtn.addEventListener('click', () => { audio.click(); startGame(); });
  el.continueBtn.addEventListener('click', () => continueEndless());
  el.shareBtn.addEventListener('click', () => shareScore());
  el.pulseBtn.addEventListener('click', () => { audio.unlock(); activatePulse(); });

  // Sound & beat toggles (start + pause + HUD)
  const toggleSound = () => { audio.unlock(); audio.setMuted(!audio.muted); audio.click(); syncSettingsUI(); };
  const toggleBeat = () => { audio.unlock(); audio.setBeatOn(!audio.beatOn); audio.click(); syncSettingsUI(); };
  el.soundBtn.addEventListener('click', toggleSound);
  el.soundStart.addEventListener('click', toggleSound);
  el.soundPause.addEventListener('click', toggleSound);
  el.beatStart.addEventListener('click', toggleBeat);
  el.beatPause.addEventListener('click', toggleBeat);

  // Language toggles (AR / EN pill) — clicking either half switches, clicking the pill toggles.
  const langBtns = document.querySelectorAll('.lang-btn');
  for (let i = 0; i < langBtns.length; i++) {
    langBtns[i].addEventListener('click', (e) => {
      audio.unlock(); audio.click();
      const opt = e.target && e.target.closest ? e.target.closest('.lang-opt') : null;
      if (opt && opt.dataset.lang) applyLanguage(opt.dataset.lang);
      else applyLanguage(LANG === 'ar' ? 'en' : 'ar');
    });
  }

  // Keyboard
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    noteBoothActivity();
    if (e.repeat) {
      if (k === ' ' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') e.preventDefault();
      return;
    }
    audio.unlock();
    if (boothActive && boothScreen === 'attract' && (k === 'Enter' || k === ' ')) {
      e.preventDefault();
      startGame();
      return;
    }
    if (boothActive && boothScreen === 'result') {
      if (k === 'Enter') {
        e.preventDefault();
        if (!el.boothSaveBtn.disabled) saveBoothEntry(boothInitialValue());
      }
      return;
    }
    if (G.state === 'playing') {
      if (k >= '1' && k <= '4') { e.preventDefault(); setColor(parseInt(k, 10) - 1); return; }
      if (k === ' ' || k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); cycleColor(1); return; }
      if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); cycleColor(-1); return; }
      if (k === 'e' || k === 'E' || k === 'Shift') { e.preventDefault(); activatePulse(); return; }
      if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); pauseGame(); return; }
    } else if (G.state === 'paused') {
      if (k === 'p' || k === 'P' || k === 'Escape' || k === ' ') { e.preventDefault(); resumeGame(); return; }
    } else if (G.state === 'menu' || G.state === 'gameover' || G.state === 'victory') {
      if ((k === 'Enter' || k === ' ') && (document.activeElement === document.body || document.activeElement === null)) {
        e.preventDefault();
        startGame();
      }
    }
  });

  document.addEventListener('pointerdown', noteBoothActivity, true);
  document.addEventListener('touchstart', noteBoothActivity, { capture: true, passive: true });

  // Auto-pause when the tab loses visibility
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'playing') pauseGame();
  });

  // Resize handling
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { resizeCanvas(); updateStagePill(); });
    ro.observe(el.arena);
  }
  window.addEventListener('resize', () => { resizeCanvas(); updateStagePill(); });
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));

  // ==========================================================================
  // 15. Main loop & boot
  // ==========================================================================

  let lastT = 0;
  function frame(nowMs) {
    const T = nowMs / 1000;
    const rawDt = Math.min(0.05, Math.max(0.0001, T - lastT));
    lastT = T;

    if (G.state === 'playing') {
      let dt = rawDt;
      if (G.hitstop > 0) {
        G.hitstop = Math.max(0, G.hitstop - rawDt);
        dt *= 0.06;
      }
      updateGame(dt, rawDt);
    } else if (G.state !== 'paused') {
      updateAmbient(rawDt);
    }

    updateBannerToast(T);
    render(T);
    updateHudUI(rawDt);
    updateBoothIdle(nowMs);
    requestAnimationFrame(frame);
  }

  function boot() {
    resizeCanvas();
    const lang = initialLang();
    applyLanguage(lang, false);
    resetRun();
    G.state = 'menu';
    document.body.dataset.state = 'menu';
    el.hud.hidden = true;
    el.controls.hidden = true;
    syncColorButtons(false);
    updateHearts(false);
    updateStartBest();
    showOnlyScreen(el.screenStart);
    if (isBoothRequested()) enterBoothMode();
    if (window.ResizeObserver) {
      // one extra pass once fonts/layout settle
      setTimeout(resizeCanvas, 60);
    }
    requestAnimationFrame((t) => { lastT = t / 1000; requestAnimationFrame(frame); });
  }

  boot();

  // ==========================================================================
  // 16. Public API (used by automated tests & the dev console)
  // ==========================================================================

  window.ColorWarden = {
    start: () => startGame(),
    setColor: (i) => setColor(i),
    cycleColor: (dir) => cycleColor(dir),
    pulse: () => activatePulse(),
    pause: () => pauseGame(),
    resume: () => resumeGame(),
    restart: () => startGame(),
    continueEndless: () => continueEndless(),
    menu: () => goMenu(),
    setLanguage: (l) => applyLanguage(l),
    getPerfectWindow: () => PERFECT_WINDOW,
    snapshot: () => ({
      state: G.state,
      lang: LANG,
      reducedMotion: motion.reduced,
      gameTime: +G.gameTime.toFixed(3),
      stageIndex: G.stageIndex,
      stageLabel: stageLabel(),
      endless: G.endless,
      endlessLevel: G.endlessLevel,
      finalPhase: G.finalPhase,
      victory: G.victory,
      score: G.score,
      streak: G.streak,
      maxStreak: G.maxStreak,
      hearts: G.hearts,
      maxHearts: G.maxHearts,
      charge: G.charge,
      pulseUnlocked: G.pulseUnlocked,
      pulseUsedThisStage: G.pulseUsedThisStage,
      pulseActive: G.pulseActiveUntil > G.gameTime,
      pulseRemaining: Math.max(0, +(G.pulseActiveUntil - G.gameTime).toFixed(2)),
      activeColor: G.activeColor,
      unlocked: G.unlocked,
      perfects: G.perfects,
      parries: G.parries,
      misses: G.misses,
      waves: G.waves.map((w) => ({
        id: w.id,
        color: w.color,
        kind: w.kind,
        hitAt: +w.hitAt.toFixed(3),
        p: +clamp((G.gameTime - w.spawnAt) / w.travel).toFixed(3),
        decoy: !!w.decoy,
        decoySwitched: !!(w.decoy && w.decoy.switched),
        decoyTo: w.decoy ? w.decoy.toColor : null,
      })),
      final: G.final ? {
        color: G.final.color,
        hitAt: +G.final.hitAt.toFixed(3),
        remain: Math.max(0, +(G.final.hitAt - G.gameTime).toFixed(2)),
        nextSwitchIn: Math.max(0, +(G.final.nextSwitchAt - G.gameTime).toFixed(2)),
      } : null,
      banner: el.banner.classList.contains('show') ? el.bannerTitle.textContent : null,
      toast: el.toast.classList.contains('show') ? el.toast.textContent : null,
      bossBarVisible: !el.bossBar.hidden,
      lastEntry: G.lastEntry,
    }),
  };
})();
