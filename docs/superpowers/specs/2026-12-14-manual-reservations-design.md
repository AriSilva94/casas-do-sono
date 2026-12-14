# Manual reservations without Airbnb

## Intent

The owner books guests only through Instagram and WhatsApp. There is no Airbnb or other channel to sync with. She needs to register each reservation by hand (guest full name, stay, check-in, check-out) and see every reservation as a table and as a card grid, like the reservation list she used in Hospedin.

## Goals

- Registering a reservation in Directus asks for guest name, stay, check-in and check-out. Phone, guests, amount and notes stay as optional fields.
- The reservations list opens as a table by default: guest, stay, check-in, check-out, guests; sorted by check-in ascending.
- A "Cartões" bookmark in the reservations menu shows the same items as cards with the stay photo, guest name and dates.
- The calendar layout stays reachable through the Directus layout picker.
- Overlap protection (`reservation-rules`) and the stay photo copy keep working.

## Non-goals

- No Airbnb, iCal or any external sync.
- No custom occupancy chart (stays × days).
- No cleanup of the now unused calendar texts in `home` or of `stays.blocked_weekdays`.

## Approaches

1. **Rebuild the branch without the Airbnb commits (chosen).** Airbnb code never reached `main` or production, so `fix/reservation-stay-image` is rebuilt from `origin/main` keeping only `fix: show stay image on reservations` plus the new work, then force-pushed. Clean history, no removal code in setup. Cost: rewriting a pushed branch and a one-time manual cleanup of Airbnb fields in the local Directus database.
2. Remove Airbnb with new commits on top. No history rewrite, but `main` would carry Airbnb added and removed, and setup would need code to drop fields that never existed in production.

## Design

- Branch: reset `fix/reservation-stay-image` to `origin/main`, cherry-pick `f7a79f4`, re-apply the uncommitted frontend changes (calendar removal, port 3000) as their own commit, force-push.
- `backend/directus/extensions/availability`: removed. The site no longer calls `/availability`.
- `backend/scripts/setup-directus.mjs`:
  - `reservations.guest_name` becomes required, labelled "Nome completo do hóspede".
  - The global default preset of `reservations` becomes the table layout with the columns and sort above. It runs every time (create when missing, update when it is still the old calendar default), since production already has the calendar preset.
  - A global "Cartões" bookmark for `reservations` with the cards layout (`stay_image` as image, `guest_name` as title, `{{stay.name}} · {{check_in}} → {{check_out}}` as subtitle), created when missing.
- Local database: drop the Airbnb fields (`stays.ical_*`, `stays.airbnb_calendar_url`, `stays.sync_divider`, `reservations.source`, `external_uid`, `airbnb_*`) once by hand.

## Left to the builder

- Exact Directus preset/bookmark payload shape for table columns, widths and cards options.
- How to make `guest_name` required on an existing field without rewriting other meta.
