# Color Warden — project guidelines

**Color Warden · حارس الألوان** is a zero-dependency, offline static browser game (Arabic RTL + English LTR) deployed from the repository root via GitHub Pages.

## Structure

- `index.html` — single page, inline SVG icon sprite, all screens (start, pause, game over) + script tags.
- `style.css` — responsive neon UI, RTL-aware, reduced-motion rules.
- `game.js` — one IIFE: game logic, wave scheduler, Canvas 2D renderer, Web Audio synth, UI wiring, i18n (`I18N.ar` / `I18N.en`), local storage, exposes `window.ColorWarden`.
- `fonts/` — bundled Cairo and Orbitron (no network requests).
- `README.md` — user/developer docs.

## Rules

- **Keep it zero-dependency and offline**: no frameworks, no bundlers, no CDN, no external fonts/images/analytics/network calls.
- The whole site is static; files at the repository root are what GitHub Pages serves. Do not break the normal game flow or existing localStorage keys (`colorwarden.scores.v1`, `colorwarden.best.v1`, `colorwarden.lang.v1`, `colorwarden.mute.v1`, `colorwarden.beat.v1`).
- Every new visible string must exist in **both** Arabic (`ar`) and English (`en`) in `I18N`, and layout must work in RTL and LTR.
- Reuse existing CSS variables/design language; keep mobile 360×640 and desktop layouts usable, respect `prefers-reduced-motion`, keep touch targets large.
- Expose testable pure helpers as small UMD-style scripts (e.g. `booth-core.js`, usable from browser as `window.X` and from Node via `module.exports`) instead of hiding logic only inside the DOM-bound IIFE.
- Tests: Node 22 built-in test runner (`node --test tests/`) with `node:test` and `node:assert`; no npm installs. Node/npm are on PATH when the agent shell is launched.
- `npm test` runs the unit tests; `npm run build` runs the static build verification (`scripts/build.js`: JS syntax check + referenced assets exist + no external URLs). Add `package.json` scripts if missing.
- Never commit credentials, tokens, secret files, personal emails or phone numbers. Do not read files outside the project directory.
- Keep README accurate: this is an open-source Arabic/English browser game, originally created for Chroma Awards Season 2, now presented for **Cloud9 × JetBrains — Category 3: Event Mini Game** with its new **Booth Mode** built using **JetBrains Junie (Junie Lite)**.
