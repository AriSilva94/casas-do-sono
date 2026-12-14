# Manual Reservations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Drop every Airbnb piece from `fix/reservation-stay-image` and give the owner a table (default) and a cards view of reservations in Directus.

**Architecture:** The branch is rebuilt from `origin/main` keeping only the stay image fix. The reservation views are Directus presets created by `backend/scripts/setup-directus.mjs`, which is idempotent and runs against production too.

**Tech Stack:** Directus 12.6.1 (Docker), Node 22 setup script, Astro 7 frontend.

**Spec:** `docs/superpowers/specs/2026-12-14-manual-reservations-design.md`

## Global Constraints

- Commits in English, conventional commits, lowercase, imperative, no scope, no `Co-Authored-By`.
- No code comments.
- Setup script stays safe to re-run: it never rewrites existing content.
- Nothing Airbnb or iCal related may remain in the branch diff against `origin/main`.

## Review Focus

- Production already has the global calendar default preset for `reservations`: setup must turn it into the table, not add a second default (Task 3 verifies by counting default presets).
- Running setup twice must not create a second "Cartões" bookmark (Task 3 runs setup twice).
- Reservations without `guest_name` (old blocks migrated from `blocked_periods`) must still list and open; `required` is a form rule only (Task 3 checks an existing row still opens via API).
- Overlap protection still refuses a clashing reservation after the rebuild (Task 3 checks it via API).
- The site still renders without `/availability` (Task 2 build + page check).

---

### Task 1: Rebuild the branch from main

**Files:** none edited by hand; git only.

- [ ] **Step 1:** Save the uncommitted work: `git stash push -u -m frontend-calendar-port` (includes the spec and this plan).
- [ ] **Step 2:** `git reset --hard origin/main` on `fix/reservation-stay-image`.
- [ ] **Step 3:** `git cherry-pick f7a79f4`. Expected: applies cleanly (touches only `reservation-rules/index.js` and `setup-directus.mjs`).
- [ ] **Step 4:** `git stash pop`. Expected: no conflicts.
- [ ] **Step 5:** `git log --oneline origin/main..HEAD` shows exactly one commit, `fix: show stay image on reservations`; `git diff origin/main --stat` shows no `airbnb`/`ical` paths.

### Task 2: Remove the site calendar, `/availability` and move the site to port 3000

**Files:**
- Already modified (from stash): `frontend/src/components/StayDetail.astro`, `frontend/src/components/Stays.astro`, `frontend/src/lib/dates.ts`, `frontend/src/lib/directus.ts`, `frontend/src/lib/lib.test.ts`, `frontend/astro.config.mjs`, `README.md`, `frontend/README.md`; deleted `frontend/src/scripts/calendar.ts`
- Delete: `backend/directus/extensions/availability/`
- Modify: `backend/scripts/setup-directus.mjs` (default `SITE_URL` → `http://localhost:3000`)

- [ ] **Step 1:** Delete the `availability` extension folder and change the `siteUrl` default.
- [ ] **Step 2:** `cd frontend && npm test && npx astro check && npm run build`. Expected: tests pass, 0 errors, build complete.
- [ ] **Step 3:** Commit the frontend + extension removal: `git commit -m "refactor: remove stay availability calendar from the site"`; then port change separately: `git commit -m "chore: run the site on port 3000"`.

### Task 3: Reservation form and views in setup

**Files:**
- Modify: `backend/scripts/setup-directus.mjs` (reservations field `guest_name`; preset block after the `created.reservations.has('stay_image')` block)

Values the spec pins:
- `guest_name`: label `Nome completo do hóspede`, `required: true`, note `Para um bloqueio (ex.: manutenção), escreva o motivo.`. Applied every run with `PATCH /fields/reservations/guest_name` (meta only), since the field already exists in production.
- Default preset (global: `user` null, `role` null, `bookmark` null): `layout: 'tabular'`, `layout_query.tabular`: `fields: ['guest_name', 'stay.name', 'check_in', 'check_out', 'guests', 'status']`, `sort: ['check_in']`, `limit: 50`. Update it when it exists, create it otherwise.
- Bookmark `Cartões` (global, `icon: 'grid_view'`): `layout: 'cards'`, `layout_query.cards.sort: ['check_in']`, `layout_options.cards`: `imageSource: 'stay_image'`, `title: '{{guest_name}}'`, `subtitle: '{{stay.name}} · {{check_in}} → {{check_out}}'`, `imageFit: 'crop'`, `size: 4`, `icon: 'event_available'`. Create only when no global bookmark named `Cartões` for `reservations` exists.
- Remove the old calendar preset creation inside `if (created.reservations.has('stay'))`; the new block covers fresh installs too.

- [ ] **Step 1:** Implement the three changes above.
- [ ] **Step 2:** Start Directus (`docker compose up -d` in `backend/directus`), then clean local Airbnb fields once: `DELETE /fields/stays/<f>` for `sync_divider, ical_airbnb_url, ical_export_url, airbnb_calendar_url, ical_last_read_at, ical_synced_at, ical_sync_status` and `DELETE /fields/reservations/<f>` for `source, external_uid, airbnb_status, airbnb_block_url, airbnb_block_link`, skipping missing ones.
- [ ] **Step 3:** Run setup twice: `cd backend && DIRECTUS_URL=http://localhost:8055 SITE_URL=http://localhost:3000 DIRECTUS_TOKEN=<token> npm run setup`. Expected: both runs succeed.
- [ ] **Step 4:** Verify via API:
  - `GET /presets?filter[collection][_eq]=reservations&filter[bookmark][_null]=true&filter[user][_null]=true&filter[role][_null]=true` → exactly 1, `layout: 'tabular'`.
  - `GET /presets?filter[collection][_eq]=reservations&filter[bookmark][_eq]=Cartões` → exactly 1, `layout: 'cards'`.
  - `GET /fields/reservations/guest_name` → `meta.required: true`.
  - `POST /items/reservations` overlapping an existing confirmed reservation → 400 with "já está ocupada".
  - `GET /items/reservations?filter[guest_name][_null]=true` → 200.
- [ ] **Step 5:** Open `http://localhost:8055/admin/content/reservations`: table by default; "Cartões" bookmark shows cards with stay photos.
- [ ] **Step 6:** Commit spec, plan and setup: `git commit -m "feat: show reservations as table and cards for manual booking"`.

### Task 4: Publish

- [ ] **Step 1:** `git push --force-with-lease origin fix/reservation-stay-image`.
- [ ] **Step 2:** Hand the PR title and description (Summary, Changes, Test plan) to the user; do not open the PR.
