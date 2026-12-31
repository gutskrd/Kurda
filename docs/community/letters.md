# Letters by pigeon

People of about the same age write to each other in Kurdish, and pigeons carry the letters. A first letter goes out with
one's own bird to whoever calls it down; an answer makes the two pen pals. The rules and their limits are in
`shared/src/letters.ts`, what the window acts out in `shared/src/letter-window.ts`, and the server's half in
`api/src/letters`.

## The page on the phone

- **The window is the page.** The view fills the width under the title: a valley at the reader's own hour (dawn, day, dusk
  or night), and one's bird on the sill. Its measures, flight and plays are in `shared/src/art/letter-view.ts`.
- **One button under it**, for what can be done now: choose a bird, write, call the bird back, or answer a visitor. How
  letters work is folded away at the foot.
- **A first letter is written on a page of its own** (`LetterPage.tsx`), with sending in sight above the keyboard. Back
  returns to the window, and the letter is kept.
- **Sending** drops the letter before the bird, which picks it up and flies out over the valley: under five seconds from
  the tap until it is gone. Under Reduce Motion the end is shown at once.
- What a visiting bird brings is told as it touches down, to the reader and to the server, so leaving the page never lands
  a letter twice.

The website and the letter widget draw the small window (`letterWindowSvg`) with the same birds.

## The pictures

`node scripts/generate-letter-view.mjs` paints them by code: the view and its clouds at each hour
(`scripts/garden-art/letter-view.js`), and the brushwork laid over the flat pigeons (`bird-brush.js`), one picture a pose for
every kind of bird. They are bundled with the app, about half a megabyte in all, so the page costs nothing to show.
In the air a pigeon beats four poses (`PIGEON_FLIGHT`), each feather its own.

## Who may write to whom

- Only within an age band: 13 to 15, 16 and 17, or adults. From 13 to 15 a parent must have agreed.
- No links and no ways to be reached; the server checks the letter and its notes together.
- A first letter carries no drawing. Between pen pals a drawing is checked before the bird leaves, and waits for a person
  when the check is unsure.
- Five pen pals, twelve letters a day, five calls a day. A bird nobody calls comes home after fourteen days.
