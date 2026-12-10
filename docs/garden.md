# The garden and Gewher

Each learner keeps a garden on a hill above the clouds, called Baxçeyê Sêvanê in every language with its meaning shown
beside it. Learning makes water and water grows the garden. Once grown,
harvest kinds gather a few Gewher (gems) on each day the learner comes, and gems buy more to grow. The learner's tree is the garden's first tree, in the middle. The rules
live in `shared/src/garden.ts`, the same on the server and in both apps.

## Three things to hold

| | Earned by | Spent on | Sold? |
|---|---|---|---|
| **Water** (drops) | every finished lesson or practice: 2 drops | growing plants, and trees bearing again | never |
| **Gewher** (gems) | quest chests, the daily claim, league promotion, harvest kinds | seeds, saplings, garden things, more land, potions | never |
| **Zêr** | Hevalo+ members by learning; bought by adults | looks, gifts, the three rare trees | yes, see `docs/money/hevalo-plus.md` |

Gewher is never bought, sold, given, traded or turned into Zêr or money, so everyone earns it alike, members and
children too, and a garden only ever shows learning.

## A new garden

A learner's first lesson makes their garden: an oak sapling in the middle square, a tomato patch beside it a drop short
of ripe, and that lesson's 2 drops. The first visit already waters the tomatoes ripe and picks their first day's gem.

A line under the garden names the one thing most worth doing now (`gardenNextStep`): pick what is ready, pour the
water held, open land once it can be, plant while gems buy something and a square is free, and otherwise learn, with
a button to the next lesson.

## The land

- A diamond of 7 by 7 squares on the hilltop. A new garden has the middle 3 by 3 open; two more rings open later.
- **Ring two** (5 by 5) opens for 250 gems once the learner has earned 40 drops (20 lessons).
- **Ring three** (7 by 7) opens for 1,000 gems once the learner has earned 200 drops (100 lessons).
- Anything goes on any open square: flowers and vegetables sit in a raised soil bed, trees and things on the grass.
- A thing can be moved free at any time, swapped with another, or put in the shed and brought back.
- Something new lands on the square the learner chose, or on the first free square from the middle outward.

## What grows

Plants drink water and grow by the drops they are given. Nothing wilts or dies, and a learner who is away comes back
to the garden as they left it. Every kind is one of two: a **harvest** kind, which gathers gems once grown, or a
**decoration**, which makes the hill beautiful (`gardenUse`). The seed shop shows them in those two groups.

| Kind | Price | Drops to grow | Then |
|---|---|---|---|
| Flowers: daisies, tulips, poppies, narcissus, lavender, irises, sunflowers, roses, crown imperials | 25–80 gems | 4–12 | bloom and stay; each adds to a beehive beside it |
| Vegetables: tomatoes, cabbage, pumpkin | 20 / 30 / 45 gems | 8 / 12 / 18 | ripe: gather 1 / 2 / 3 gems a day, and the bed stays |
| Trees: oak, poplar, pine, willow, almond | 120–300 gems | 16 to young, 48 to grown | grown: a crop every 20 drops |
| Fruit trees: mulberry, apple, pomegranate | 350 / 350 / 400 gems | 16 to young, 48 to grown | grown: gather 3 / 3 / 4 gems a day, and a crop every 20 drops |
| Rare trees: autumn tree, wish tree, night tree | 700 / 900 / 1,100 **Zêr** | as trees | a crop every 20 drops; no gems, since Zêr never turns into gems |

- **A day's gems.** A day counts when the learner opens the garden or finishes a lesson, by their own clock. On each
  counted day every grown harvest kind standing in the garden gathers its day's gems, to be picked; one that ripens
  or grows up gathers its first day's gems at once. Days away add only one day, so the days the learner comes are
  what count.
- **A week at most.** A harvest kind holds up to seven days' gems unpicked; full, it waits until picked, losing
  nothing.
- **Crops.** Every tree bears a crop every 20 drops once grown. A crop brings no gems: it can add a gift to the gift
  bag, and a Hevalo+ member's crop pays 15 Zêr, as the tree's always has.
- **Watering.** "Water the garden" pours the drops held over everything that drinks, a drop at a time in turn, the
  plants still growing first. A plant can also be watered alone. Ripe vegetables and bloomed flowers drink nothing
  more, and a tree with a crop waiting drinks nothing until it is picked.
- **The well** (400 gems): plants on the four squares beside it grow half as much again from every drop.
- **The beehive** (300 gems, a harvest kind): gathers 2 gems a day, and 1 more for each bloomed flower bed beside it.
- **Things to sit in the garden:** a flowering bush (60), a bench (120), a birdhouse (150).
- **Potions** for lessons are sold in the seed shop and on the out-of-hearts sheet for 60 gems each, up to the three a
  learner can hold.

## Keepsakes

Some things are never sold, only earned, and stay in the garden as its history:

| Keepsake | Earned |
|---|---|
| Flag of Kurdistan | the first 7-day streak |
| Sun stone | 50 lessons (100 drops earned) |
| League cup (bearing the Kanî crest) | the first league promotion |
| Kilim with tea | the first 30-day streak |
| Cup of apples (the road certificate’s trophy) | every lesson on the lesson road finished, as earns its first certificate |

## Earning Gewher

| Source | Gems |
|---|---|
| The first chest of the garden, once | 150, on top of what the chest holds |
| Daily quest chests | common 15–25, rare 30–45, epic 60–90 |
| The daily claim (a lesson that day) | 10, 10, 15, 15, 20, 20, 50 |
| League promotion | 75 |
| Harvest kinds | what they gathered, as above |

- Streak milestones and tournament wins pay no gems; they keep their own rewards.
- Everything earned counts toward a cap of 3,000 gems a day, above an honest learner's best day.
- A child's profile has no chests, so it is given the first chest's 150 gems the day its garden is made, under the
  same key, so nobody gets them twice. It earns gems from its harvest kinds; the daily claim and leagues stay closed
  to it, as before.

## Why it stays fun

- **The first days.** The tomato patch ripens on the first visit and the first chest holds 150 gems, enough for
  three beds on day one, and two lessons bring a sprout up. Vegetables ripen in four to nine lessons and then gather
  gems on every day the learner comes, so each return has something waiting.
- **The first months.** A bed earns its seed back in two or three weeks of days. Two rings of land to open, a beehive
  and a well that reward where things stand, fruit trees that gather more each day, potions for hard lessons,
  keepsakes for the first streaks and the first promotion, and every kind's Kurdish name to learn.
- **The long run.** Filling all 48 squares costs a few months of steady gems; a full garden of harvest kinds pays for
  potions and new land, while the rare trees, the keepsakes and the garden's own arrangement are what a long-time
  learner shows on their profile.
- Nothing presses: no countdowns, nothing lost for missing a day (a full thing simply waits), nothing that only money
  opens.

## On screen

- The web garden page and the phone's Garden screen draw the same painted scene (`shared/src/garden-scene.ts`): the
  hill for the land open now, the beds, each thing's picture for its stage, its shadow and the clouds in front. The
  camera starts close on a small garden and pulls back as rings open, so the hill always fills the frame.
- A tap picks the thing whose painted shape is under the finger, not its box, and otherwise the square; while moving
  a thing, the open squares are outlined. Screen readers get a button for each thing and each open square instead.
- The seed shop, the shed and a thing's details open in sheets; the shop's row "Your garden" opens the seed shop.
- A profile shows the garden as a still picture, with nothing to press and nothing held.
- The garden's art is painted on canvas by `scripts/generate-garden-art.mjs` into pictures for the web and the phone,
  the one place the app's art is not drawn as SVG; `shared/src/garden-pictures.ts` says where each one stands.

## Old trees

The learner's tree moves into the middle square with everything it grew and the water it held. Each kind bought
earlier for Zêr is planted as a sapling around it, free. Apps that still ask for the tree are answered from the middle
square.
