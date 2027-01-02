# Color Warden · حارس الألوان

> **Cloud9 × JetBrains — Category 3: Event Mini Game**
>
> Color Warden is an open-source Arabic/English browser game, originally created for **Chroma Awards Season 2** and now presented for **Cloud9 × JetBrains — Category 3: Event Mini Game**. Its new Booth Mode was built with **JetBrains Junie (Junie Lite), free tier**.

> A neon arcade reaction game — **match the colour & sigil, parry the waves, unleash the Spectrum Pulse.**

**Play now:** https://alex1993azo-collab.github.io/color-warden/ · [العربية](https://alex1993azo-collab.github.io/color-warden/?lang=ar) · [English](https://alex1993azo-collab.github.io/color-warden/?lang=en)

**باختصار بالعربية:** لعبة ويب خفيفة بلا أي اعتماديات، تعمل على الهاتف والحاسوب: موجات ملوّنة تقترب من نواة بلورية، وتبدّل درعك إلى اللون والرمز المطابق قبل الاصطدام. 3 مراحل (~2:30) + موجة أخيرة + طور لا نهائي اختياري، قدرة خاصة «نبضة الطيف»، لوحة صدارة محلية، تبديل فوري عربي/إنجليزي، صوت مركّب داخل المتصفح، ودعم `prefers-reduced-motion`. كل شيء مجاني، بلا صور أو أصوات من الإنترنت.

---

## How to play

1. Waves of coloured light close in on the **Prism Core**. Every wave shows a **colour + a sigil**.
2. Switch your shield to the matching colour before the wave hits the core.
   - **Touch / mouse:** tap or click the four sigil buttons.
   - **Keyboard:** `1` `2` `3` `4` pick a colour, `Space` or `←` `→` cycles, `E` / `Shift` = Spectrum Pulse, `P` / `Esc` = pause.
3. **Parry** = +10 · **Perfect Parry** (switch within 0.42 s before impact) = +25 · **streak ×2 / ×3 / ×5** at 8 / 16 / 24 consecutive parries · **×2** while the Pulse is active.
4. A mistake costs one of **5 hearts**, breaks the streak and resets your Pulse charge. A colour switch made within **0.12 s after impact** still counts as a Parry, and entering **Stage 2 or Stage 3** below full hearts restores **+1 heart** (max 5).

### Colours & sigils (colour-blind friendly)

| Colour | Sigil | Unlocked | Timbre |
|---|---|---|---|
| **Blue** · أزرق | ● circle | Stage 1 | sine + fifth |
| **Red** · أحمر | ▲ triangle | Stage 1 | triangle + third |
| **Yellow** · أصفر | ◆ diamond | Stage 1 | square + octave |
| **Green** · أخضر | ★ star | **Stage 2** | sine + sixth |

Every colour has its own shape, luminance, timbre and harmony — you never need hue alone to read a wave.

### Stages (one full run ≈ 2:30 to the Final Wave)

| Stage | Time | What happens |
|---|---|---|
| **1 · Awakening** | 0:00–0:45 | Single waves every 1.85 s, 3 colours, calm pace. |
| **2 · Tempest** | 0:45–1:40 | Green ★ unlocks. Twin waves from two sides. **Decoy waves** flash a warning halo/flicker and shift colour once mid-flight, 0.78 s before impact. Pace 1.32 s → 1.00 s. |
| **3 · The Core** | 1:40–2:30 | Rapid triple patterns (0.55–0.62 s apart), +20% speed, 3 s breathers every 20 s. |
| **Final Wave** | 2:30 | A giant sigil that changes colour every 1.25 s — match it at the moment of impact to win (+500). Then optionally continue into **Endless** mode. |

### Spectrum Pulse (نبضة الطيف)

- Unlocks at **1:00**; **once per stage**.
- Charges with **10 consecutive parries** without a mistake — a **Perfect Parry adds +2**.
- On use: wipes every wave on screen, **delays incoming waves by 2 s**, grants a 2 s freeze-shield, and gives **×2 score for 6 s**.
- The Final Wave is immune to being wiped (you must parry it), but Pulse's ×2 still applies to the +500 bonus.

### Endless mode

After victory, **Continue: Endless** keeps your score and throws mixed triple/quad/twin/decoy patterns at you with rising speed; the level increases every 20 s until the hearts run out.

---

## Features

- **Instant AR/EN switching** — Arabic (RTL) / English (LTR), live even mid-run; default follows the browser language (`?lang=` overrides).
- **Canvas 2D neon/space presentation** — parallax starfield, polar grid that breathes with the beat, glowing prismatic core, crescent waves with prominent sigil badges, approach-timing rings, decoy warning halo, particles/shards, ripples, hit-stop, screen shake, shockwave.
- **100 % synthesised audio (Web Audio API)** — pentatonic parry notes that climb with the streak and change timbre per colour, perfect-parry chords, decoy warning/shift, pulse sweep, stage stings, victory/game-over motifs and an optional procedural beat (BPM rises per stage). Mute + Beat toggles persist in `localStorage`.
- **Complete screens** — animated start screen, HUD (hearts, stage pill, score, streak/multiplier badge, pulse button, Final Wave countdown), pause (auto-pauses when the tab hides), Victory / Run Complete card with stats, **local top-5 normal leaderboard**, **Copy Share Score** button.
- **Booth Mode** — a projector-ready attract screen, tap-to-start controls, separate **Top 10 local leaderboard**, three-character initials, and automatic idle return for arcade/event kiosks.
- **Performance & responsiveness** — `requestAnimationFrame` with clamped `deltaTime`, devicePixelRatio-aware canvas (capped ×2), tuned for **360×640, 390×844, 844×390 and 1280×720+**.
- **Accessibility** — sigil shapes + luminance + audio timbre per colour; `prefers-reduced-motion` respected (fewer particles, no shake/hit-stop, no drifting/rotation); ARIA labels; keyboard playable; large touch targets.
- **Offline & private** — zero external requests, no analytics, no accounts; everything (fonts, SVG icons, audio) is local.

---

## Booth Mode · وضع المنصّة

Booth Mode turns the game into an event-kiosk experience with a large attract screen, quick control legend, and a live local Top 10. Enter it with the **Booth Mode** button on the start screen or open the game with `?booth=1` (for example `/?booth=1&lang=en` or `/?booth=1&lang=ar`). The normal menu remains the default unless Booth Mode is explicitly selected.

Players start with a tap/click or `Enter` / `Space`, then enter **three A–Z / 0–9 initials** at the end of a run. Booth scores are stored offline in their own `localStorage` key (`colorwarden.booth.scores.v1`), sorted by score and then earliest submission, and limited to ten rows. If no initials are entered, the score is saved as `AAA`. After **20 seconds without pointer, touch, or keyboard input** on the result screen, Booth Mode returns to the attract screen; any unsaved result is saved first. Use **Exit Booth** to return to the normal menu.

Booth Mode was implemented with **JetBrains Junie (Junie Lite), free tier**.

---

## Documentation

- [`METHODOLOGY.md`](METHODOLOGY.md) — the approach, how Color Warden solves the Category 3 (Event Mini Game) brief, and the JetBrains tooling explanation.
- [`AI_SHOWCASE.md`](AI_SHOWCASE.md) — the AI-powered workflow story: how JetBrains Junie CLI (Junie Lite) built Booth Mode alongside the earlier Claude/Muse-assisted base game.

---

## Run it locally

The whole game is a static site — **no build step, no dependencies, no network calls** (fonts are bundled).

```bash
# any static server works
python3 -m http.server 8080
# then open:
#   http://localhost:8080/?lang=ar   (العربية, RTL)
#   http://localhost:8080/?lang=en   (English, LTR)
#   http://localhost:8080/?booth=1   (Booth Mode)
#   http://localhost:8080/?booth=1&lang=ar   (Booth Mode, Arabic)
#   http://localhost:8080/           (auto: English browsers → EN, otherwise AR)
```

### Project structure

```
├─ index.html        markup + inline SVG icon sprite + screens
├─ style.css         responsive neon UI, AR/RTL aware, reduced-motion rules
├─ game.js           all game logic, scheduler, renderer, audio engine, UI, i18n
├─ booth-core.js     pure Booth Mode leaderboard and initials helpers (UMD)
├─ tests/            Node built-in tests for Booth Mode helpers
├─ scripts/build.js  offline static-asset and JavaScript syntax verification
├─ package.json      npm test / npm run build scripts (zero dependencies)
├─ .junie/AGENTS.md  project guidelines used by JetBrains Junie
├─ METHODOLOGY.md    approach + JetBrains tooling explanation
├─ AI_SHOWCASE.md    AI-powered workflow story
├─ favicon.svg
├─ og-image.png      1200×630 social card
├─ fonts/            Cairo + Orbitron (variable TTF) + SIL OFL licences
├─ LICENSE           MIT (code & original assets)
└─ README.md
```

---

## Notes

- Sound starts after the first tap/click (browser autoplay policy). Beat and Sound toggles persist per browser.
- The leaderboard is local (`localStorage`) by design — there is no online ranking.
- Opening `index.html` directly via `file://` may block local font loading in some browsers; serve it over HTTP/HTTPS.

---

## Credits & licences

- **Game:** created by Azou, 2026. Built with the help of AI tools.
- **Code & original assets:** [MIT License](LICENSE).
- **Fonts:** [Cairo](https://fonts.google.com/specimen/Cairo) and [Orbitron](https://fonts.google.com/specimen/Orbitron), SIL Open Font License 1.1 — licence texts in [`fonts/OFL-Cairo.txt`](fonts/OFL-Cairo.txt) and [`fonts/OFL-Orbitron.txt`](fonts/OFL-Orbitron.txt).
- **Audio:** entirely synthesised at runtime (original work); no recorded or third-party audio.
- **Art:** drawn procedurally in Canvas 2D / inline SVG; no third-party images, icons or IP.
