# Stay feature icons and new stays

## Intent

In the stay detail on the site, the capacity line ("Até 5 pessoas") and every feature ("Rede na varanda", "Churrasqueira"…) are plain text. Each one gets an elegant icon that matches it. The owner picks the icon of each feature herself in Directus, from a list large enough that a neutral fallback is never needed. At the same time, four new stays arrive with photo and text, and Casa Marinheiro gets a new text.

## Goals

- Every feature in the stay detail shows its icon next to the text; the capacity line shows a people icon.
- In Directus, each feature is a row with an icon picker (Directus built-in `select-icon`, Material Symbols, searchable visual grid) and a text.
- Icons render on the site in Material Symbols Outlined, light weight, matching the site's thin-stroke style; visual design of the list follows the impeccable skill.
- Existing stays (Chalé Coral, Chalé da Barra, Casa Marinheiro) stay; their current features get icons.
- New stays from `C:\Users\ariov\Downloads\hospedagens`: Casa Laranja, Chalé Onda, Chalé Pé na Areia, Chalé Morada, each with photo, capacity, features with icons, summary and photo description. Casa Marinheiro keeps its photo; capacity and features come from its new text.
- New photos live in R2 under `assets/` (production) and `dev/assets/` (local), named like Directus files (`<uuid>.webp`).

## Non-goals

- No change to the stay cards on the home page beyond what the data change implies.
- No removal of existing stays.

## Approaches

1. **Directus icon picker + Material Symbols on the site (chosen).** ~3,000 icons with search and preview; nothing left to a neutral icon. Cost: one server-side icon package, and a style slightly different from the few hand-drawn icons the site already has (tips, footer).
2. Curated list of ~80 hand-drawn icons in `Icon.astro` with a named dropdown. Same stroke as today, no dependency, but the owner picks by name without preview and the list can still miss items.

## Design

- **Data:** `stays.features` keeps its name and JSON type; its interface becomes a `list` of `{ icon, text }` (`icon`: `select-icon`, `text`: input). Setup converts any string item to `{ icon: null, text }` so existing data survives on every instance.
- **Site:** reads both shapes (string or object) so the deploy order between site and data does not matter. Icons are inlined as SVG on the server from the Material Symbols Outlined light-weight package; an item whose icon is missing renders the text alone.
- **Capacity:** fixed `group` icon, not editable. New optional text field `stays.capacity_label` ("Texto da capacidade"); when filled it is shown instead of the `capacity_template` sentence. The stays from the folder get their original sentence verbatim (e.g. "Ideal para 2 ou 3 pessoas"); the integer `capacity` is left as it is.
- **Content (my calls, approved):**
  - Long room lines of Casa Laranja become short features, e.g. "Quarto com cama de casal", "Suíte com cama de casal e de solteiro" (×2 each).
  - "Possui um chalé no andar de cima com entrada individual" (Pé na Areia) becomes a feature.
  - Each new stay gets a one-sentence summary and a photo description written from its text and photo.
  - Kind: Casa for Laranja/Marinheiro, Chalé for the others; new stays go after the existing ones.
- **Rollout:** photos to R2 first; data written to local and production Directus through the logged-in browser session, as done for the About photos; setup carries the schema change for fresh installs.

## Left to the builder

- Exact Material Symbols names for each feature.
- List spacing, icon size and alignment in the detail, following impeccable.
