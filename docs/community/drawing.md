# Drawing on a paper

Posts, letters and the pages several people make at once ([joint-posts.md](joint-posts.md)) are drawn on alike. A drawing
is kept as its lines (`PaperStroke` in `shared/src/letter-paper.ts`), never as a picture, so it is sharp at any size, small
to store, and can be undone line by line.

## The tools

Six draw (pen, pencil, crayon, marker, brush, watercolour), the bucket pours, and the eraser rubs out.

- **How a tool looks** is worked out in one place, `shared/src/ink.ts`: `inkPasses(stroke)` lists what is laid down, bottom
  first, and `drawPass` draws each into a path. The website and the server's pictures write the paths into an SVG
  (`art/ink-svg.ts`), the phone paints them with Skia (`mobile/src/draw/ink.ts`), so a drawing is the same everywhere.
- **Grain.** Pencil, crayon and watercolour catch on the paper's tooth: one small picture that repeats over the page and
  stays where it is, as paper does (`art/paper-tooth.ts`, painted by `scripts/generate-paper-tooth.mjs`).
- **A brush** is as wide as it was pressed. A finger has no pressure, so a quick hand counts as a light one: `press` holds
  a character for every point.
- **The bucket** fills the shape it is dropped in, and nothing else; dropped outside, it fills the whole sheet round the
  shapes and none of their insides (`shared/src/bucket.ts` `fillFrom`). A gap in a line still holds the paint while it is
  small. A narrow way is taken for such a gap only where a line ends beside it: between two whole shapes, or a shape and
  the sheet's edge, the paint goes on. Poured paint always lies under every line. Tipped on a line broad enough to hit, it
  paints that line.
- **The eraser** leaves a line of its own that takes away only what was drawn before it, exactly where it went.
- **Whose hand.** On a sheet several people draw on, each line carries whose it is (`hand`). One's eraser takes away, and
  one's bucket paints over, only one's own lines; a room is still bounded by everybody's.

## The phone's page

`mobile/src/draw/DrawPage.tsx` opens over the sheet from its Draw tool. One finger draws; two bring the sheet closer or
move it; a tap of two undoes, of three does again; a hand resting on the glass is left alone (`useHand.ts`). A slow hand's
shaking is held back and a quick one is followed at once, and a line always ends where the finger lifted (`drawKit.ts`).
Held still at its end, a line turns into the straight line, oval, triangle or box it nearly is (`neat-shapes.ts`).

The line under a finger is painted by the phone's own thread, over a kept picture of everything finished. A finished line
keeps no more points than draw it again, fewer the farther away it was drawn from. **Done** drops what was rubbed out or
painted over whole (`tidied`), so nobody is sent what its writer took away.

## Drawn by hand

The page to draw on takes no photo, and a photo elsewhere on a post is known, so a post with a drawing and without a photo
was drawn by hand (`shared/src/drawn-again.ts` `drawnPages`). It says so before its tags, and a tap draws the drawing again,
line by line in the order it was made, in at most fifteen seconds; a bar under it leads to any moment of it
(`mobile/src/feed/DrawnSheet.tsx`). Nothing more is stored for it. It shows how a drawing came to be, not whose idea it was:
somebody can still copy a picture by eye, or send lines a machine has made, and watching it again is how a person tells.

## Limits

500 lines, 8,000 points and 96 KB on one letter or post, over all its pages; a page made by several has its own
(`shared/src/joint.ts`). The page says when it is full. The database holds the same, with room for how it writes them
(`1751001660000_fuller-papers.js`).
