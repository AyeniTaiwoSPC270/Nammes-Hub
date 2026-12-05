# Merch share card

Date: 2026-12-05
Status: approved

## Problem

There is no way to hand a merch item to someone else. An admin can only say "share `/merch`",
and a WhatsApp message shows a bare link with no picture, which is the form almost every share
here takes.

## Scope

One item, one link, one picture. A student taps **Share** on `/merch/<id>`, and WhatsApp (or any
other share target) receives the item's link plus a 1200×630 card carrying the photo, the name and
the price. Whoever opens it lands on the item page and orders their own item.

No pooling, no pledges, no shared order. Every buyer books and pays separately through the flow
that already exists, so stock, per-person limits and receipts keep exactly one meaning.

## Design

- **Share link is `https://<site>/m/<itemId>`**, rewritten by `vercel.json` to
  `/api/system?action=merch-share&id=<id>`. A crawler (WhatsApp, Telegram, X) gets Open Graph tags
  with `og:image` pointing at `/api/merch-share-card?id=<id>`; a browser is 302-redirected to
  `/merch/<itemId>`. This is the split `api/_lib/handlers/og.js` already makes for quiz links.
- **The card is drawn server-side** by `api/_lib/merchCardRender.js` with `@napi-rs/canvas`, the same
  way the news card is: a Vercel function cannot draw through React, and the thumbnail has to be
  identical on every fetch. Shared geometry and `wrapTitle` come from `newsCardRender.js`; the
  five fonts stay registered only in `fonts.js`.
- **Only a live item with the `merch` flag on previews as itself.** Anything else (closed item,
  unknown id, flag off, deleted item) gets the generic store card — never a 404 page in a chat.
  A closed drop must not keep advertising itself through a cached thumbnail.
- **Card contents:** cover photo (brand gradient when there is no photo), dark scrim, logo or
  wordmark, item name on two lines, price. No stock count and no "N left": the card is cached for a
  day and a stock number in it would be a lie by lunchtime. No share counter in v1.
- **Client:** a `Share` button on the item page (signed in or not — the link is public when the
  item is live) that fetches the card, shares it as a file through `navigator.share`, and falls back
  to the text-only share sheet, then to copying the link. A `Download card` link sits beside it for
  status/Instagram posts, where a file is what is wanted.
- **Caching:** tags `max-age=300`, image `s-maxage=86400`.
- **No new Vercel function.** Both actions are registered in the `ACTIONS` map on `api/system.js`,
  next to the rest of the merch actions, for the same twelve-slot reason.

## Failure behaviour

- Missing `merch-images` photo, unreadable upload, or a slow fetch → card still renders with the
  gradient. A share must never depend on a photograph.
- `navigator.share` unsupported or the file cannot be built → the button copies the link and says
  so. A cancelled share sheet (`AbortError`) does nothing at all.
- The flag off or the item not live → generic preview card, and the card endpoint answers 404.

## Tests

- `api/_lib/merchCardRender.test.js`: renders a PNG with no photo and with an empty buffer.
- `api/_lib/handlers/merchShare.test.js`: browser redirect, escaping of a name containing `"`/`<`,
  flag off and closed item get the generic card, card 404s for both, card headers.
- `src/components/merch/ShareMerchItem.test.jsx`: the button renders for a live item.

## Out of scope

Share icons on the grid cards, share counts, per-buyer referral links, guest checkout.
