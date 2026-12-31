# Stickers and papers

Stickers go on posts, letters, pictures and days, and can be sent by themselves in a chat, a group, a comment or the
answer to a friend's day. The list lives in `shared/src/stickers.ts`; adding a kind there makes every
place that must know it fail to compile until it does.

## The pictures

- The stickers and the papers' textures are painted by `scripts/sticker-art`. After changing the drawing code run
  `node scripts/generate-stickers.mjs` (`--only '<regex>'` for a few). It writes the phone's copies
  (`mobile/assets/stickers`, `mobile/assets/papers`), the website's (`web/public/paper-stickers`) and the server's
  (`api/content/stickers`, PNG because the server's renderer draws no WebP inside an SVG), so no copy is ever edited by
  hand. The fonts used for the words lie beside the scripts with their licences.
- A sticker with words on it says them to a screen reader in Kurdish (`STICKER_SAYS`); the others have a name in every
  language (`letters.sticker.*`).

## The tray

`mobile/src/letters/StickerTray.tsx` is the one tray for every place: a sheet, or a shelf where a sheet is already open.
Its tabs are `STICKER_TRAYS`, after the member's favourites and the ones used lately.

- **Favourites** belong to the account: `GET /me/stickers`, `PUT` and `DELETE /me/stickers/favourites/:kind`
  (`api/src/letters/favourite-stickers.ts`). Holding a sticker in the tray, or one somebody sent, keeps it or lets it go.
- **Lately used** stays on the phone (`mobile/src/letters/favouriteStickers.ts`) and is forgotten with the account.
- Blank papers, tape and the characters that look in from an edge make no sense alone, so they are left out where a
  sticker is sent by itself (`sendsAlone`).

A new sticker on a sheet lands in the free room under the words, beside those already there; only when there is no room
does it land in the middle of what is in sight.

## Sending one

A sticker is sent with one tap and shown large, without a bubble. The body is `{ sticker: <kind> }` in place of text:

| Where | Route |
| --- | --- |
| Chat, and the answer to a day | `POST /chat/:userId/messages` |
| Group | `POST /groups/:id/chat` |
| Comment on a post or a picture post | `POST /library/posts/:postId/comments`, `POST /images/:id/comments` |

It counts toward the same limits as a message or a comment, and the same people may send it. It carries a kind from our own
list or one its sender made, so no word filter runs on it. It can be reacted to, reported, unsent and exported like
any other message. The website shows sent stickers and does not offer them;
only its letters and posts have a small tray of their own (`STICKER_SETS`).

## Stickers people make

A member makes a sticker from a photo or by drawing one. It is named `own:<id>` wherever a kind stands
(`shared/src/own-stickers.ts`), and only its maker can stick or send it.

- **Making**: `POST /me/stickers/own?cut=<shape or line>` takes the photo as the phone cropped it, `POST
  /me/stickers/own/drawing` the strokes. The server cuts it (`api/src/stickers/cut.ts`), gives it a white edge, and keeps
  the cut picture alone: 512 px, under 40 KB. The shapes and the finger's line come from shared code, so the cut seen
  while making it is the one that comes out.
- **On the phone** they have a tray of their own after the favourites (`mobile/src/stickers/`): Photo, Camera and Draw, and
  under them the ones made. The photo lies in a square and is moved and pinched under a ready shape, or a finger draws
  round something in it (`cutFrame.ts`); only the part that is cut goes up. Holding one deletes it.
- **Checked** like every picture before anybody else sees it. One a person must look at is shown to its maker alone and
  can be used nowhere until it is cleared.
- **Shown** from `GET /stickers/:id`, which leads to the public picture and stops answering when the sticker is deleted,
  held or taken down, so it is gone from every page and message at once.
- **Where**: posts, pictures, days, joint pages, comments, chats and groups. In a chat or a group only when everybody there
  is known to be an adult, as with a photo behind a chat; the first page of a conversation says so in `madeStickers`.
  Not on letters (`checkLetterDecor` without `own`).
- **How many**: 100 kept, 20 made in a day. Making one asks for the same right to post pictures as a post does.
- A report on a message, comment, post or day shows the moderator the stickers on it. Removing a sticker that was a whole
  message or comment removes the sticker everywhere; a ban, an export and an erasure treat it as the member's picture.

## Papers

A sheet may have a **feel** (`PAPER_FEELS`: rough, recycled, linen, petals and so on) and an **edge** (`PAPER_EDGES`:
torn, from a pad, stamp, taped) beside its colour, print and ink. `PAPER_EDGE` and `EDGE_DEEP` say how much room an edge
takes, and `paperLay` and `paperPrintRoom` keep the words clear of it. A texture must stay flat and quiet: no folds, no
shading across the sheet, no threads or stray lines, and `post-paper.test.ts` holds every ink to 4.5 : 1 on every paper.
