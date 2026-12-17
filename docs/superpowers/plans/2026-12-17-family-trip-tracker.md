# Family Trip Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A password-protected static page showing three travellers' journeys (legs, status, tickets, live-tracking links) until they meet in Germany.

**Architecture:** A Node build script reads a plaintext, git-ignored itinerary file plus ticket files, embeds tickets as base64, encrypts the whole thing with the shared password (PBKDF2 → AES-GCM via WebCrypto) and writes `bundle.enc.json`. A static vanilla-JS page asks for the password, decrypts in the browser and renders. Shared `crypto.js` and `model.js` are ES modules that run in both Node and the browser.

**Tech Stack:** Vanilla HTML/CSS/JS (ES modules), Node 20+ (`node:test`, global `crypto.subtle`), no dependencies. Playwright (preinstalled) for one browser smoke test.

**Spec:** `docs/superpowers/specs/2026-12-17-family-trip-tracker-design.md`

## Global Constraints

- Hosted on GitHub Pages from the repo root of a public repo: only the **encrypted** bundle may be committed.
- Plaintext itinerary (`data/trips.json`) and raw tickets (`tickets/`) are git-ignored, never committed.
- Encryption: PBKDF2-SHA256, 600000 iterations, random 16-byte salt, AES-GCM 256, random 12-byte IV.
- No runtime dependencies, no framework.
- Times are ISO 8601 with UTC offset; display in viewer's time zone and destination-local time.
- Leg kinds: `flight`, `layover`, `train`, `car`, `other`.
- Statuses: `upcoming`, `in-progress`, `done`.
- No live in-page flight status, no map, no self-service editing (non-goals).

## Review Focus

- Wrong password: clear "wrong password" message, nothing rendered, no crash.
- Before first departure / after final arrival: traveller summary says "not departed yet" / "arrived", not blank.
- Overnight flight crossing midnight and time zones: arrival shown in destination-local time on the correct date.
- Leg without ticket or flight number: no dead buttons.
- Large ticket PDFs (several MB): build succeeds and page still decrypts and opens them.
- Plaintext data/tickets accidentally staged: `.gitignore` covers them.

---

## File Structure

- `src/crypto.js` — `encryptJson`, `decryptJson`
- `src/model.js` — itinerary validation and status logic
- `scripts/build.mjs` — encrypt data + tickets into `bundle.enc.json`
- `data/trips.example.json` — committed example (fake data)
- `index.html`, `style.css`, `app.js` — page
- `tests/*.test.mjs` — unit tests; `tests/smoke.mjs` — browser smoke test
- `README.md` — update and deploy instructions
- `.gitignore`

### Task 1: Crypto module

**Files:** Create `src/crypto.js`, `tests/crypto.test.mjs`, `.gitignore`

**Interfaces:**
- Produces: `encryptJson(obj: unknown, password: string): Promise<{v:1, salt:string, iv:string, data:string}>` (base64 fields); `decryptJson(bundle, password: string): Promise<unknown>` — rejects with `Error("wrong password")` on bad password or tampering.

- [ ] **Step 1: Write failing tests** (`node:test`): round trip returns deep-equal object for `{a:[1,2],b:"ü"}`; `decryptJson` with wrong password rejects with message `wrong password`; two encryptions of same input have different `salt`, `iv` and `data`; flipping one byte of `data` rejects `wrong password`.
- [ ] **Step 2: Run** `node --test tests/crypto.test.mjs` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** with global `crypto.subtle` and base64 helpers that work in Node and browser (no `Buffer`); loop-chunk the base64 conversion so multi-MB payloads don't overflow the call stack. Create `.gitignore` with `data/trips.json`, `tickets/`, `node_modules/`, `.env`.
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5: Commit** `git add src/crypto.js tests/crypto.test.mjs .gitignore && git commit -m "add crypto module"`

### Task 2: Itinerary model

**Files:** Create `src/model.js`, `tests/model.test.mjs`, `data/trips.example.json`

**Interfaces:**
- Itinerary shape: `{ meetup?: {place:string, at:string}, travellers: [{ id, name, legs: Leg[] }] }`; `Leg = { kind, from:{place,tz}, to:{place,tz}, departAt:string, arriveAt:string, flightNumber?:string, ticket?:string, note?:string }` (`tz` is an IANA name; `ticket` is a filename).
- Produces: `validateItinerary(x): string[]` (list of error messages, empty = valid; checks required fields, known `kind`, parseable times, `arriveAt` after `departAt`, legs ordered, flight legs have `flightNumber`); `legStatus(leg, now: Date): 'upcoming'|'in-progress'|'done'`; `summarize(traveller, now: Date): {state:'not-departed'|'travelling'|'arrived', currentLeg: Leg|null, nextLeg: Leg|null, arrivesAt: string|null}` (`arrivesAt` = last leg's `arriveAt`); `trackingUrl(leg): string|null` → `https://www.flightradar24.com/data/flights/<lowercased flight number without spaces>` for flight legs with a number, else `null`.

- [ ] **Step 1: Write failing tests:** valid example passes; each validation rule yields an error; `legStatus` at before/during/after boundaries (departAt inclusive in-progress, arriveAt inclusive done); `summarize` returns `not-departed` before first leg, `travelling` with correct `currentLeg`/`nextLeg` during a layover leg, `arrived` after the last; a midnight-crossing leg (depart `2027-01-14T22:00:00-06:00`, arrive `2027-01-15T16:00:00+01:00`) is `in-progress` at `2027-01-15T05:00:00Z`; `trackingUrl` returns `null` for train and for flight without number, and `…/data/flights/ac123` for `"AC 123"`.
- [ ] **Step 2: Run** `node --test tests/model.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** in `src/model.js`; compare via `Date.parse`. Write `data/trips.example.json` with three fake travellers (one direct flight, one with layover + train, one with a car leg) and a `meetup`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git add src/model.js tests/model.test.mjs data/trips.example.json && git commit -m "add itinerary model"`

### Task 3: Build script

**Files:** Create `scripts/build.mjs`, `tests/build.test.mjs`; modify `package.json` (create: `{"type":"module","scripts":{"build":"node scripts/build.mjs","test":"node --test tests/*.test.mjs"}}`)

**Interfaces:**
- Consumes: `encryptJson` (Task 1), `validateItinerary` (Task 2).
- Produces: `build({dataPath, ticketsDir, outPath, password}): Promise<void>` exported; CLI reads password from env `TRIP_PASSWORD` (refuse to run if unset or shorter than 12 chars). Bundle plaintext shape: `{ itinerary, tickets: { [filename]: {mime:string, base64:string} } }`; every `leg.ticket` must exist in `ticketsDir` or build fails naming the leg.

- [ ] **Step 1: Write failing tests** using a temp dir: build with example data + a fake `a.pdf` ticket → `decryptJson(JSON.parse(out), pw)` yields the itinerary and a ticket whose `base64` decodes to the original bytes with mime `application/pdf`; invalid itinerary → rejects listing errors; missing ticket file → rejects naming the file; password under 12 chars → rejects; output file contains none of the traveller names or ticket bytes in clear (`!out.includes(name)`).
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** `build` and the CLI entry (`data/trips.json`, `tickets/`, `bundle.enc.json`); mime from extension (pdf, png, jpg/jpeg, otherwise `application/octet-stream`).
- [ ] **Step 4: Run** `npm test` — Expected: all PASS.
- [ ] **Step 5: Commit** `git add scripts package.json tests/build.test.mjs && git commit -m "add encrypted bundle build"`

### Task 4: The page

**Files:** Create `index.html`, `style.css`, `app.js`, `tests/smoke.mjs`

**Interfaces:**
- Consumes: `decryptJson`, `summarize`, `legStatus`, `trackingUrl`; fetches `./bundle.enc.json`.
- Produces: page with `#unlock` form (`#password`, error text in `#error`), and after unlock: `#status-strip` (one line per traveller, e.g. "Dad: in the air, Mexico City → Frankfurt, lands 14:20 your time (14:20 Frankfurt)"; "not departed yet"; "arrived"), `#meetup` (shown only if `meetup` set), and one `.timeline` per traveller with `.leg` items carrying `data-status`; current leg highlighted; each leg shows times in viewer's zone and destination-local time (via `Intl.DateTimeFormat` with `timeZone`); a "Ticket" button only when `leg.ticket` exists (opens a `Blob` URL in a new tab); a "Track live" link only when `trackingUrl` is non-null. Re-evaluates status every 60 s. Mobile-first single-column layout, three columns on wide screens.

- [ ] **Step 1: Write the smoke test** (`tests/smoke.mjs`, Playwright, run with `node tests/smoke.mjs`): build a bundle from the example data with password `correct-horse-battery` into a temp dir, serve it with a tiny static server, open the page; assert wrong password shows `#error` containing "wrong password" and no `.timeline`; correct password shows three `.timeline` elements, `#status-strip` non-empty, a `.leg a[href*="flightradar24"]`, and a "Ticket" button only on legs that have one.
- [ ] **Step 2: Run** `node tests/smoke.mjs` — Expected: FAIL (no page).
- [ ] **Step 3: Implement** the three files; keep rendering in small functions in `app.js`; use `textContent`, never `innerHTML`, for itinerary strings.
- [ ] **Step 4: Run** `node tests/smoke.mjs` and `npm test` — Expected: PASS; take one screenshot (deviceScaleFactor 1) at phone and desktop width and check the layout by eye.
- [ ] **Step 5: Commit** `git add index.html style.css app.js tests/smoke.mjs && git commit -m "add trip tracker page"`

### Task 5: Docs and first real build

**Files:** Modify `README.md`

- [ ] **Step 1: Write README sections:** what it is; how to update (`edit data/trips.json`, drop tickets in `tickets/`, `TRIP_PASSWORD=… npm run build`, commit `bundle.enc.json`, push); how to enable GitHub Pages (repo Settings → Pages → deploy from branch, root); warning to choose a password of 12+ characters and never commit `data/` or `tickets/`.
- [ ] **Step 2: Verify** `git status --ignored` shows `data/trips.json` and `tickets/` as ignored and `git ls-files` contains neither.
- [ ] **Step 3: Commit** `git add README.md && git commit -m "document updating and deploying"`

---

## Self-Review

- Spec coverage: timelines/legs (T2, T4), status strip (T4), arrival prominent + meetup (T4), tickets (T3, T4), tracking links (T2, T4), encryption and ignored plaintext (T1, T3, T5), GitHub Pages and update flow (T5). Non-goals not planned.
- Type consistency: `summarize`, `legStatus`, `trackingUrl`, `encryptJson`, `decryptJson`, `build` used with identical signatures across tasks.
- Review Focus mapped: wrong password (T1, T4), before/after (T2), midnight crossing (T2), missing ticket/number (T2, T4), large tickets (T1 chunked base64; add a 5 MB case in T3's round-trip test), ignored plaintext (T5).
