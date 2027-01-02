# Methodology — Color Warden: a booth-ready reaction mini game

**Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Category 3: Event Mini Game**

**Playable build:** https://alex1993azo-collab.github.io/color-warden/?booth=1&lang=en
**Repository:** https://github.com/alex1993azo-collab/color-warden (MIT)
**Booth Mode:** open the button on the start screen, or add `?booth=1` (English: `?booth=1&lang=en`, Arabic: `?booth=1&lang=ar`).

---

## 1. The category problem

A fan at a Cloud9 event booth has a couple of minutes while waiting in line. The mini game has to:

- **be fast and engaging** — a run under three minutes, with high replayability to keep the line moving;
- **be intuitive** — one look and you can play, with no tutorial;
- **be booth-ready** — reset cleanly between players, survive sustained use, and work offline;
- **showcase a useful gamer skill** — reaction time, colour recognition, aim-like timing;
- **optionally drive a local live leaderboard** — a high-score list shown on a separate monitor at the booth, stored and updated locally without Wi-Fi.

## 2. Our approach: one skill, no tutorial, two minutes

**Color Warden (حارس الألوان)** is a zero-dependency browser game about one skill: reading colour under pressure.

- Coloured light waves close in on a **Prism Core**. Each wave shows a **colour + a sigil** (● circle, ▲ triangle, ◆ diamond, ★ star).
- The player switches the shield to the matching colour before impact: **tap/click** one of the four sigil buttons on touch and mouse, or press **1–4** on a keyboard (**Space / ← →** cycles colours). **E / Shift** fires the Spectrum Pulse; **P / Esc** pauses.
- Because every colour has its own **shape, luminance, audio timbre and harmony**, the game never relies on hue alone — it stays readable for colour-blind players and on a washed-out projector.

### Run shape (one full run ≈ 2:30 to the Final Wave)

| Stage | Time | What happens |
|---|---|---|
| **1 · Awakening** | 0:00–0:45 | Single waves every 1.85 s, three colours, calm pace. |
| **2 · Tempest** | 0:45–1:40 | Green ★ unlocks. Twin waves arrive from two sides. **Decoy waves** flash a warning and switch colour once mid-flight (0.78 s before impact). Pace 1.32 s → 1.00 s. |
| **3 · The Core** | 1:40–2:30 | Rapid triple patterns 0.55–0.62 s apart, +20% speed, with a 3 s breather every 20 s. |
| **Final Wave** | 2:30 | A giant sigil changes colour every 1.25 s; match it at impact to win (+500). After victory the player can continue into **Endless** mode. |

### Rules that keep a booth line moving

- **Scoring:** Parry **+10** · Perfect Parry (switch within **0.42 s** before impact) **+25** · streak multiplier ×2 / ×3 / ×5 at 8 / 16 / 24 consecutive parries · ×2 while the Pulse is active.
- **Forgiving timing:** five hearts; a switch made within **0.12 s after impact** still counts as a Parry; entering Stage 2 or Stage 3 below full hearts restores +1 heart (max 5). A miss costs one heart, breaks the streak and resets the Pulse charge.
- **Spectrum Pulse:** unlocks at 1:00, once per stage; charged by 10 consecutive parries (a Perfect Parry adds +2). It wipes every wave on screen, delays incoming waves by 2 s, grants a 2 s freeze-shield and ×2 score for 6 s.
- **~2–3 minutes per run**, one-tap restart, pause when the tab hides.
- **Instant Arabic / English** with RTL/LTR layout (`?lang=ar` / `?lang=en`), for a bilingual audience at an event.
- **100 % local and offline** — static files, bundled fonts (Cairo + Orbitron, SIL OFL 1.1), procedurally drawn Canvas 2D / SVG art, Web Audio synthesised sound. No network calls, no accounts, no analytics, no third-party assets.

## 3. Booth Mode — the layer added for Category 3

The base game had a start menu, a run, a victory card and a local top-5 list. For a real event booth we added **Booth Mode**, a dedicated kiosk layer:

- **Entry and exit** — a **Booth Mode / وضع المنصّة** button on the start screen, or the URL parameter `?booth=1` to boot straight into it (for example `/?booth=1&lang=en`). **Exit Booth** returns to the normal menu (and drops `?booth=1` with `history.replaceState`). Normal mode remains the default when Booth Mode is not selected.
- **Attract screen** — emblem and title, a large pulsing **“TAP TO START / اضغط للبدء”** prompt, a quick controls legend (tap sigil · keys 1–4 · Space · E · P), the live **Top 10 Local Leaderboard** (rank, tag, score, stage/time) and an Exit Booth button. A click/tap anywhere, or Enter/Space, starts a run.
- **Run end and initials** — at the end of a run the result screen shows the final score and a **three-character initials** entry (A–Z / 0–9, auto-uppercase, auto-advance, backspace, Save button, Enter submits). Empty initials default to `AAA`. Saving is allowed once per run (double-save is prevented), and the new row is highlighted in the list.
- **Separate local leaderboard** — stored offline in its own `localStorage` key `colorwarden.booth.scores.v1`, sorted by score (highest first) then earlier submission, limited to ten rows. It survives reloads and needs no Wi-Fi — suitable for a second screen at the booth.
- **20-second idle auto-return** — after **20 s without pointer, touch or keyboard input** on the result/waiting screen, Booth Mode returns to the attract screen and resets the state for the next player. Any input restarts the countdown; an unsaved result is saved first; the timer never runs during active play. The constant `BOOTH_IDLE_RETURN_MS = 20000` lives in the helper module so it is unit-testable.
- **Architecture** — pure, zero-dependency UMD helper **`booth-core.js`** (`window.BoothCore` in the browser, `module.exports` in Node) exposing `sanitizeInitials`, `initialsOrDefault`, `addBoothScore`, `shouldAutoReturn`, `loadBoothScores`, `saveBoothScores` and `BOOTH_IDLE_RETURN_MS`, loaded before `game.js` and used by it. The UI is responsive from 360×640 to 1280×720+, RTL/LTR aware, bilingual, and respects `prefers-reduced-motion`.

## 4. Tooling Explanation (JetBrains tools used)

**JetBrains tool used: AI Coding Agent Junie — Junie CLI 26.12.2 (build 4327.12), Linux.**

- Signed in to a free JetBrains account (no paid license, no card) via the CLI's JetBrains-account sign-in.
- Model: **Junie Lite** (`junie-lite/gpt-6-luna`, effort High) — the free baseline tier. Every `model_stats_cost` entry in the Booth Mode run log is `0.0`; no paid AI credits were spent.
- Project rules were committed in **`.junie/AGENTS.md`** (project structure, zero-dependency/offline rules, AR/EN strings, test and build conventions, no personal data).
- Junie ran non-interactively inside the repository checkout on 2 January 2027 (`junie --task "..." --trust-project --skip-update-check --output-format text`) and was asked to implement Booth Mode end to end: attract screen, initials entry, top-10 leaderboard helpers in `booth-core.js`, 20 s idle auto-return, bilingual strings, `tests/booth-mode.test.js`, a zero-dependency `scripts/build.js` with `package.json` scripts, and the README update.

**What Junie delivered (all in commit `9446428`):**

| File | Action |
|---|---|
| `booth-core.js` | created — UMD Booth helpers (113 lines) |
| `tests/booth-mode.test.js` | created — 7 `node:test` tests |
| `package.json` | created — `npm test`, `npm run build` |
| `scripts/build.js` | created — static build verification |
| `index.html` | updated — Booth Mode attract + result screens |
| `style.css` | updated — neon booth UI, responsive, RTL, reduced-motion |
| `game.js` | updated — booth state machine, initials entry, leaderboard, idle timer, i18n |
| `README.md` | updated — Cloud9 × JetBrains / Booth Mode section |
| `.junie/AGENTS.md` | committed project guidelines for Junie |

Junie's own checks in its run: `All 7 tests passed` and `Build verification OK: JavaScript syntax, local assets, BoothCore script, and offline URLs.`

### Honest note: two integration fixes before the commit

Junie's session ended when the assistant's 285-second shell guard expired (exit 124) after all files had been written and both checks had passed; the resulting diff was then reviewed and tested in a real browser. **Playwright end-to-end checks found two defects that Junie's unit tests did not cover; both were fixed manually by the author before the commit:**

1. **`booth-core.js` default storage** — the UMD `factory` was defined outside the IIFE's `root` parameter scope, so calling `loadBoothScores()` / `saveBoothScores(undefined, …)` in a browser hit a caught `ReferenceError` and `localStorage` was never read or written. Fixed `storageFor()` to use `globalThis.localStorage` (falling back to `null` in Node). The unit tests had injected a fake storage object, so only the browser check exposed it.
2. **`game.js` Save button click bubbling** — clicking Save also bubbled to the result section's "tap anywhere to play again" listener and restarted the run immediately after saving. Fixed by calling `e.stopPropagation()` in the Save handler.

### Final verification (after the fixes, on the committed code)

- **`npm test`** — **7/7 pass** (initials sanitising, top-10 sort/tie-break/truncation, invalid entries, storage round-trip, corrupt-storage fallback, 20 s boundary 19999 → false / 20000 → true, `AAA` default).
- **`npm run build`** — **OK** (`node --check` on `booth-core.js` and `game.js`, every local asset referenced by `index.html` exists, the `booth-core.js` script tag is present, no external `http(s)` URLs in the shipped sources).
- **Playwright end-to-end (local build)** — attract screen in English, tap-to-start, run ends → initials `AZ7` → save → one row in `localStorage` and highlighted, waiting state shown, **auto-return to attract after ~19.6 s idle** with `AZ7` still listed, Arabic RTL mobile attract shows `اضغط للبدء` and `أفضل 10`, normal mode remains the default, the Booth Mode button and Exit Booth work, zero page errors.
- **Live GitHub Pages check** — HTTP 200, attract screen visible, `TAP TO START`, Top 10 list present, `window.BoothCore.BOOTH_IDLE_RETURN_MS === 20000`, localStorage save/load round-trip returned `AZ9`, `?lang=en` without `?booth=1` stays on the normal start screen with the Booth Mode button visible, zero console errors; GitHub Pages status `built`.

### Rest of the toolchain, stated plainly

- The base game (stages, rendering, audio, normal leaderboard) was created on 31 December 2026 with AI coding and design assistants (Claude and Muse); see `AI_SHOWCASE.md` for the full AI workflow story.
- The demo video is captured from the live game with Playwright (Chromium) and edited with ffmpeg; its soundtrack is synthesised from scratch.
- No JetBrains IDE (WebStorm, Rider, etc.) was used — **AI Coding Agent Junie (Junie CLI)** is the JetBrains tool behind this submission.
- All art is procedural Canvas 2D / inline SVG; all sound is synthesised at runtime with the Web Audio API; fonts are Cairo and Orbitron under the SIL Open Font License 1.1. No third-party art, audio or code assets are included.
- The game is open source under the MIT License (`LICENSE`), and the repository is public.

## 5. Reproduce it locally

```bash
git clone https://github.com/alex1993azo-collab/color-warden.git
cd color-warden
npm test        # Node 22 built-in test runner, 7 Booth Mode unit tests
npm run build   # zero-dependency static build verification
python3 -m http.server 8080
# open http://localhost:8080/?booth=1&lang=en   (Booth Mode)
# open http://localhost:8080/?lang=en           (normal mode)
```

No `npm install` is needed: the project has zero dependencies.

## 6. Requirement → how Color Warden meets it

| Category 3 goal | How Color Warden delivers |
|---|---|
| Quick, under 3 minutes, replayable | Full run ≈ 2:30 + Final Wave; optional Endless; instant restart; rising difficulty curves. |
| Intuitive, simple controls | Tap/click the four sigil buttons, or keys 1–4 / Space; colour + shape + sound means no tutorial is needed. |
| Booth-ready, clean resets | Booth Mode: attract screen → tap to start → run → initials → save → 20 s idle auto-return with full state reset. |
| Local live leaderboard offline | Separate Top 10 in `localStorage` (`colorwarden.booth.scores.v1`), 3-character tags, sorted by score then earliest date, no network. |
| Showcase a gamer skill | Reaction time and colour/symbol recognition under a 0.42 s Perfect-Parry window. |
| Reliable and free to run | Zero dependencies, static hosting, no accounts, no network calls, bilingual AR/EN including RTL. |
| Built with a JetBrains tool | Booth Mode designed and implemented by **JetBrains Junie CLI (Junie Lite)** in commit `9446428`, with `.junie/AGENTS.md`, tests and build verification committed. |
