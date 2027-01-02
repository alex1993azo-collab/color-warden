# AI-Powered Workflow Story — Color Warden × JetBrains Junie

**Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Bonus: Best AI-Powered Workflow Story**
**Project:** Color Warden (حارس الألوان) — Category 3: Event Mini Game
**Repository:** https://github.com/alex1993azo-collab/color-warden (MIT)

---

## TL;DR

Color Warden is a solo-built, zero-dependency browser game. AI assistants helped create the base
game in late December 2026, and for this hackathon we added **Booth Mode** — the event-kiosk layer
this category asks for — by running **JetBrains Junie CLI 26.12.2** inside the repository with the
free **Junie Lite** model (`junie-lite/gpt-6-luna`, effort High). Junie wrote a new pure helper
module, the bilingual attract and result screens, the top-10 leaderboard, the 20-second idle
auto-return, a 7-test suite and a zero-dependency build check. Everything landed in one commit,
**`9446428b131689755f086f7d6233fab55d6d1ea4`** (9 files, +861 / −4). Every model call was billed at
**$0.00** (`model_stats_cost=0.0`). Playwright browser checks then caught two integration bugs the
unit tests missed, which the author fixed before committing. That loop — clear project rules,
a precise task, fast automated checks, then a real end-to-end run — is the workflow story.

---

## 1. The AI toolchain, stated honestly

| Tool | Role in this project | Evidence |
|---|---|---|
| **JetBrains Junie CLI (Junie Lite)** | Designed and implemented **Booth Mode** inside the repository: `booth-core.js`, `tests/booth-mode.test.js`, `package.json`, `scripts/build.js`, and edits to `index.html`, `style.css`, `game.js`, `README.md`. | Commit `9446428`; `.junie/AGENTS.md`; run log `model_stats_cost=0.0` for all 48 logged calls. |
| **Claude** (AI coding assistant) | Built the base game before this hackathon: Canvas 2D renderer, game logic, Web Audio synthesis, i18n, and the Playwright test scripts. | Initial commits `527b481` → `505a6bc` (31 Dec 2026). |
| **Muse** (AI design collaborator) | Stage curve, scoring and Spectrum Pulse balance, the pitch copy and the trailer outline. | Design notes behind the README's stage/scoring tables. |
| **Human (author)** | Concept and approval, playtesting and balance sign-off, review of every AI change, browser end-to-end testing, the two post-Junie fixes, git commits and submission. | Commit authorship; test and Playwright results below. |

Things AI did **not** do: no AI image, voice or music generators were used. All art is drawn
procedurally in Canvas 2D / inline SVG, all sound is synthesised at runtime with the Web Audio API,
and the bundled fonts (Cairo, Orbitron) are SIL OFL 1.1. No third-party art, audio or code is
included.

Only one JetBrains tool was used — **AI Coding Agent Junie** (the CLI flavour, since the workspace
is a headless Linux machine). No JetBrains IDE was opened for this project, and we do not claim
one.

---

## 2. Why we chose Junie CLI + Junie Lite

- **It is the real JetBrains AI coding agent**, named in the hackathon rules, and the rules
  explicitly encourage committing a `.junie` folder as supporting evidence.
- **It is free without a card.** JetBrains AI All Products/AI Ultimate giveaway codes ran out on
  29 Dec 2026, so we signed in to a free JetBrains account and used **Junie Lite**, the free
  baseline model tier (not a trial, $0.00 per million tokens).
- **It runs where the project lives.** Junie CLI 26.12.2 (build 4327.12) runs on Linux, reads the
  repository, edits files, runs the project's own commands and reports results — all through one
  non-interactive `--task` call.

---

## 3. The Junie workflow, step by step

### Step 1 — Give the agent project rules (`.junie/AGENTS.md`)

Before the run we committed a compact `AGENTS.md` in `.junie/` describing the project structure and
hard constraints:

- zero dependencies, offline, no CDN, no external fonts/images/analytics;
- every visible string must exist in both Arabic (`ar`) and English (`en`), RTL and LTR;
- reuse the existing neon design language; keep 360×640 → 1280×720+ usable and respect
  `prefers-reduced-motion`;
- put testable logic in small UMD helpers (`booth-core.js`) instead of hiding it in the DOM-bound
  game IIFE;
- `npm test` (Node 22 `node:test`) and `npm run build` (zero-dependency static verification) are
  the definition of done;
- never commit credentials, tokens, personal emails or phone numbers.

This file is committed in the same commit, so judges can see the exact rules Junie worked under.

### Step 2 — Write a precise task

The prompt asked for a real category feature, not cosmetics:

> Implement a polished bilingual **Booth Mode**: start-screen entry + `?booth=1` + Exit Booth;
> an attract screen with pulsing “Tap to start / اضغط للبدء”, controls legend and live **Top 10
> Local Leaderboard**; end-of-run **3-character initials** saved to
> `localStorage['colorwarden.booth.scores.v1']` (top 10, score then earlier date, once per run,
> empty → `AAA`); **20-second idle auto-return** (`BOOTH_IDLE_RETURN_MS = 20000`, never during
> play); a pure UMD `booth-core.js` helper; `tests/booth-mode.test.js`; and a zero-dependency
> `scripts/build.js`.

It named the files, the storage key, the constant, the test cases and the verification commands —
the kind of scope a coding agent can finish in one pass.

### Step 3 — Run Junie inside the repository

- CLI: `junie` 26.12.2 (4327.12), signed in to the free JetBrains account (no license, no card).
- Model selected by the account: **Junie Lite** — `junie-lite/gpt-6-luna`, effort High.
- Invocation: `junie --task "<task>" --trust-project --skip-update-check --output-format text` in
  the git checkout, on 2 January 2027.

Junie explored the existing code, wrote the helper module and tests, added the screens and styles,
wired the game state, updated the README, and ran the project's checks itself:

```
All 7 tests passed.
> build
> node scripts/build.js
Build verification OK: JavaScript syntax, local assets, BoothCore script, and offline URLs.
```

The run log records `model_stats_cost=0.0` on every one of its 48 model calls — the whole task cost
**$0.00**.

### Step 4 — Review like a human, test in a real browser

The CLI process ended when our 285-second shell guard expired (exit 124), after all files had been
written and both commands had reported success. We reviewed the diff and ran the real game in
Playwright/Chromium. That found **two integration defects** that survived Junie's unit tests:

1. **Storage lookup outside scope (`booth-core.js`)** — the UMD factory was defined outside the
   IIFE's `root` parameter scope, so the default `localStorage` lookup threw a caught
   `ReferenceError` and browser persistence silently did nothing. The unit tests injected a fake
   storage object, so they passed anyway. Fix: `storageFor()` now reads
   `globalThis.localStorage` (and falls back to `null` in Node).
2. **Save click bubbling (`game.js`)** — clicking the Save button also triggered the result
   screen's “tap anywhere to play again” listener, restarting the run immediately after saving.
   Fix: `e.stopPropagation()` in the Save handler.

Both fixes were made by the author before the commit, then re-verified end to end: attract screen →
tap to start → run ends → initials `AZ7` → save → one row stored and highlighted → ~19.6 s idle →
auto-return to attract with `AZ7` still listed; Arabic RTL mobile attract shows `اضغط للبدء` and
`أفضل 10`; normal mode still defaults correctly; zero page errors. A live GitHub Pages check
returned HTTP 200 with `BOOTH_IDLE_RETURN_MS === 20000` and a successful localStorage round-trip.

### Step 5 — Commit and document

Everything from the Junie run plus the two fixes is in commit
**`9446428b131689755f086f7d6233fab55d6d1ea4`** on `main`:

| File | Lines |
|---|---|
| `.junie/AGENTS.md` | +23 |
| `README.md` | +23 / −4 |
| `booth-core.js` | +113 |
| `game.js` | +337 |
| `index.html` | +61 |
| `package.json` | +8 |
| `scripts/build.js` | +65 |
| `style.css` | +159 |
| `tests/booth-mode.test.js` | +76 |

---

## 4. What we learned

1. **Project rules as a file beat repeating yourself in the prompt.** `.junie/AGENTS.md` kept Junie
   inside the project's real constraints (offline, bilingual, UMD helper, test runner) without a
   wall of instructions in the task itself.
2. **A precise, testable spec gets a precise result.** Naming the storage key, the 20 000 ms
   constant, the boundary cases (19999 → false, 20000 → true) and the verification commands gave
   Junie an objective finish line — and produced a clean 7/7 test suite.
3. **Unit tests are not the finish line.** Both bugs lived at the seams: browser `localStorage`
   scope and DOM event bubbling. The Playwright run against the real page was what turned
   “tests pass” into “works for a person at a booth”.
4. **Free-tier AI is genuinely usable.** Junie Lite implemented a multi-file, bilingual feature
   for $0.00 with no card — which matters for a solo builder without a budget.
5. **Keep the human review honest.** We say exactly what Junie wrote, what the author fixed, and
   what the earlier assistants built. The commit history, `.junie/AGENTS.md`, the tests and the
   build script are there to check.

---

## 5. Try it / verify it yourself

- Live Booth Mode: https://alex1993azo-collab.github.io/color-warden/?booth=1&lang=en
- Booth Mode in Arabic: https://alex1993azo-collab.github.io/color-warden/?booth=1&lang=ar
- Repository: https://github.com/alex1993azo-collab/color-warden (MIT)
- Booth Mode commit: `9446428b131689755f086f7d6233fab55d6d1ea4`
- Read the agent's rules: `.junie/AGENTS.md`
- Run the checks: `npm test` (7/7) and `npm run build` (OK)
- Approach and category fit: [`METHODOLOGY.md`](METHODOLOGY.md)

*Built with JetBrains Junie (Junie Lite) · Claude · Muse · and a human who tested every build.*
