# Learning together: the circle that builds

A circle is two to five people, friends or family, who learn alongside each other (`shared/src/together.ts`). In the phone
app its people build something for their gardens out of the days they learn (`shared/src/circle-works.ts`,
`api/src/together/works.ts`).

## How a work goes

1. **Choosing.** Two of the eight works are offered: things no garden of theirs has, the same two for everyone in the
   circle. One tap picks one, and the pick can change until the building starts. It starts when everyone who joined has
   picked, a day after the first pick, or at once when enough days wait to be laid. Most picks win; at a tie, the newest
   member's. Nobody is named as missing.
2. **Building.** Every day someone in the circle learns lays one piece. How many a work needs is set when it is offered,
   about a week's worth of days for that circle, and does not change when people come or go. An unfinished work waits; it
   is never lost, and what someone laid stays when they leave.
3. **Taking it home.** Finished, everyone in the circle at that moment gets the work for their garden with one tap,
   and 40 gems if they laid a piece and had not collected that week's. Whoever does not tap finds it in their garden at
   the next visit. The garden says with whom it was built, to its owner alone.

Someone alone in a circle sees what waits, and it starts when a second person joins.

## What it leaves out on purpose

- No list of who did how much: a tick says only that someone learned this week.
- No deadline, no loss and no reminder to the others that a person is behind.
- No push but one, when a work is finished (`together_built`).
- Children are in circles with their family alone; the rest of the rules are the friends' ones (`api/src/together/fit.ts`).

## The pictures

`shared/src/art/circle-works.ts` draws every work in parts, laid from the ground up, so any number of pieces shows as
something standing. The page shows the finished thing faint behind them. The phone remembers how many parts it last
showed (`WorkArt.tsx`) and lets the new ones come down when the page opens, felt once. The garden's own pictures are
exported from the same drawings (`scripts/garden-art/works.js`).

The website keeps the circle's weekly goal, which the server still counts for it.

## Whether it works

Circles in which at least two people pick, and circles still laying pieces after four and eight weeks.
