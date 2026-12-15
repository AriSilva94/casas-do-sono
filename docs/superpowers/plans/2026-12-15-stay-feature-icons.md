# Stay Feature Icons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Icons on every capacity/feature line of the stay detail, picked by the owner in Directus, plus four new stays and Casa Marinheiro's new text.

**Architecture:** `stays.features` becomes a Directus `list` of `{ icon, text }` with the built-in `select-icon`; the site inlines Material Symbols Outlined (weight 300) SVGs server-side. Content goes to Directus (local + production) through the logged-in browser session; photos go to R2 with the scratchpad S3 uploader.

**Tech Stack:** Directus 12.6.1, Astro 7 (SSR, Node adapter), `@material-symbols/svg-300`, Cloudflare R2.

**Spec:** `docs/superpowers/specs/2026-12-15-stay-feature-icons-design.md`

## Global Constraints

- Every content field stays editable through the Directus Visual Editor (`data-directus` via `editAttr`).
- No inline `style` in markup; no code comments.
- Site must render both feature shapes: `string` and `{ icon: string | null, text: string }`.
- Photos: R2 keys `assets/<uuid>.webp` and `dev/assets/<uuid>.webp`, webp, max width 1200.
- Capacity text from the folder is kept verbatim in `capacity_label`.
- Commits: conventional, English, no `Co-Authored-By`.

## Review Focus

- A feature saved with an empty icon must render as text without a broken `<svg>` (Task 1 test).
- An icon name that does not exist in the package must not crash the page (Task 1 test).
- Old string features in production before the data migration must still render (Task 1 test).
- `capacity_label` empty falls back to the template sentence; filled replaces it (Task 1 test).
- Visual Editor still opens the stay drawer on the features list (Task 2 manual check).

---

### Task 1: Feature model and icon rendering

**Files:**
- Modify: `frontend/package.json` (add `@material-symbols/svg-300`)
- Create: `frontend/src/lib/features.ts`
- Modify: `frontend/src/lib/directus.ts` (`Stay.features: (string | Feature)[]`, `Stay.capacity_label: string | null`, `capacityText`)
- Test: `frontend/src/lib/lib.test.ts`

**Interfaces:**
- Produces: `type Feature = { icon: string | null; text: string }`; `normalizeFeatures(items: (string | Feature)[]): Feature[]`; `iconSvg(name: string | null): string` (inline `<svg>` string or `''`); `capacityText(stay, home)` uses `stay.capacity_label` when non-empty.

- [ ] **Step 1: Write failing tests** in `lib.test.ts`:
  - `normalizeFeatures(['Wi-Fi', { icon: 'bed', text: 'Cama' }])` deep-equals `[{ icon: null, text: 'Wi-Fi' }, { icon: 'bed', text: 'Cama' }]`; items with empty text are dropped.
  - `iconSvg('wifi')` starts with `<svg` and contains `aria-hidden="true"`; `iconSvg(null)` and `iconSvg('not_an_icon_xyz')` return `''`; `iconSvg('../package')` returns `''`.
  - `capacityText` returns `capacity_label` when set (`'Ideal para 2 ou 3 pessoas'`), else `capacity_template` with `{n}`.
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3:** `npm install @material-symbols/svg-300`; implement `features.ts`: read `@material-symbols/svg-300/outlined/<name>.svg` via `createRequire(import.meta.url).resolve` + `readFileSync`, only for names matching `/^[a-z0-9_]+$/`, cache per name, add `aria-hidden="true"` and `class="feature-icon"`; update `directus.ts`.
- [ ] **Step 4:** `npm test` → PASS; `npx astro check` → 0 errors.
- [ ] **Step 5:** `git commit -m "feat: render stay feature icons from material symbols"`

### Task 2: Stay detail list with icons (impeccable)

**Files:**
- Modify: `frontend/src/components/Stays.astro` (`data-stay` carries `features: { text, svg }[]` and `capacityText`)
- Modify: `frontend/src/components/StayDetail.astro` (capacity and features rendered as icon + text rows; fixed `group` icon for capacity, rendered server-side once)

- [ ] **Step 1:** Load the impeccable skill and design the list: icon size, color (`--ink-soft`/`--teal`), spacing, two-column grid on wide panels, single column on narrow.
- [ ] **Step 2:** Implement; detail script builds rows with `innerHTML` only for the server-generated SVG string and `textContent` for text.
- [ ] **Step 3:** `npm test`, `npx astro check`, `npm run build` → pass.
- [ ] **Step 4:** Browser check at `http://localhost:3000`: open a stay, icons aligned, desktop and 390px wide; Visual Editor (`http://localhost:8055` → Visual Editor) still opens the features drawer.
- [ ] **Step 5:** `git commit -m "feat: show icons beside stay capacity and features"`

### Task 3: Directus schema in setup

**Files:**
- Modify: `backend/scripts/setup-directus.mjs`

Values:
- `features`: `list` interface, `special: ['cast-json']`, sub-fields `icon` (`select-icon`, label `Ícone`, width half) and `text` (`input`, label `Texto`, width half), template `{{text}}`, label `Itens`. Applied every run with `PATCH /fields/stays/features` (meta) when the field already exists.
- After that patch, for each stay whose `features` contains strings, `PATCH /items/stays/<id>` with `normalizeFeatures` logic (`{ icon: null, text }`).
- New field `capacity_label`: `text('capacity_label', 'Texto da capacidade', { width: 'half', note: 'Opcional. Se preenchido, aparece no lugar de "Até N pessoas".' })` right after `capacity`.
- Seed `features` of the three seeded stays become `{ icon, text }` with icons chosen in Task 4.

- [ ] **Step 1:** Implement; `node --check backend/scripts/setup-directus.mjs`.
- [ ] **Step 2:** Apply the same schema change to local Directus through the browser session (field PATCH, `capacity_label` POST, string → object conversion); `GET /fields/stays/features` shows `interface: 'list'`.
- [ ] **Step 3:** `git commit -m "feat: let the owner pick an icon for each stay feature"`

### Task 4: Content: icons for existing stays, new stays, photos

**Files:**
- Create: `backend/seed/media/stays/casa-laranja.webp`, `chale-onda.webp`, `chale-pe-na-areia.webp`, `chale-morada.webp` (sharp, width ≤ 1200, quality 80)
- Data only (local and production Directus); `backend/scripts/setup-directus.mjs` seed of the three original stays gets icons.

- [ ] **Step 1:** Convert photos; upload each to R2 `assets/` and `dev/assets/` with a new uuid via `scratchpad/r2-put.mjs`; check `https://cdn.casasdosono.com.br/assets/<uuid>.webp` → 200.
- [ ] **Step 2:** Pick a Material Symbols name for every feature (existing three stays + five texts), each checked to exist in the package.
- [ ] **Step 3:** Local Directus via session: file records (`storage: 'r2'`, `filename_disk: '<uuid>.webp'`, width/height/filesize), icons on existing features, Casa Marinheiro new `capacity_label` and features, four new stays (`status: 'published'`, `sort` after existing, `kind`, `capacity_label`, `summary`, `image`, `image_alt`, `features`). Then `GET /items/stays` shows 7 published stays and no string feature.
- [ ] **Step 4:** Browser check every stay detail at `http://localhost:3000`.
- [ ] **Step 5:** `git commit -m "feat: add new stays photos to seed media"` (seed media + setup seed icons).

### Task 5: Production rollout

The site deployed today renders features with `textContent`, so object features would show `[object Object]` there. Production data changes only after the new site is live.

- [ ] **Step 1:** Push branch; hand PR title/description to the user.
- [ ] **Step 2:** After merge and deploy, check `https://casasdosono.com.br/` serves the new detail markup (feature rows with icons).
- [ ] **Step 3:** With the user's go-ahead and a logged-in production session, repeat Task 3 Step 2 and Task 4 Step 3 on `https://cms.casasdosono.com.br`; then check every stay detail on the live site.
