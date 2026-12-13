# Undo adoptions

`src/lib/undoable.js` provides one 8-second undo path for a deletion that can genuinely be put
back. This file records where it is used and, just as importantly, where it was deliberately not.

## Adopted

| Action | Where | Why it is safe |
|---|---|---|
| Delete a saved calendar design (not the live one) | `src/features/calendar/pages/AdminCalendarDesign.jsx` | `calendar_looks` is an upsert by id, so `saveCalendarLook(look)` recreates the exact row. Deleting the **live** design keeps its typed confirm, because restoring it also has to repoint `calendar_settings.active_look_id` — two writes that must not be offered as a casual undo. |

## Surveyed and not adopted

The plan named bookmark removal, event delete, news draft delete, admin pin/unpin and award card
removal. In this codebase:

- **There are no bookmarks, favourites or pins.** Nothing writes one, so there is no removal to
  undo.
- **Event, news, resource and gallery deletes are hard deletes.** Supabase policy grants only the
  row's owner an insert, and the row's image files are not part of it, so re-inserting the row would
  restore a record with a broken picture. They keep the existing confirm dialog.
- **Admin user deletion, award-season deletion and broadcast cancellation are irreversible by
  design.** They keep the typed-confirm pattern, per the plan's global constraint.

Adding an undo to any of these needs a real soft-delete column and a restore policy first; a toast
that promises undo over a hard delete would be worse than no toast.
