# The garden and Gewher

Each learner keeps a garden on a hill above the clouds. To its owner it is Baxçeyê te, "your garden", in Kurdish in every
language with its meaning beside it; on somebody else's profile it carries their name, "Berîvan’s garden" (Baxçeyê
Berîvan in Kurdish). Learning earns gems and wakes the garden each day; water comes from the garden's well and grows
what is planted. Once grown, harvest kinds gather a few Gewher (gems) on each day the learner learns, and gems buy more
to grow. The learner's tree is the garden's first tree, in the middle.
The rules live in `shared/src/garden.ts`, `garden-tiles.ts`, `garden-visitors.ts`, `garden-goals.ts`, `garden-themes.ts`,
`garden-week.ts`, `garden-asks.ts`, `garden-visits.ts`, `garden-festival.ts` and `garden-light.ts`, the same on the server and in both apps.

## Three things to hold

| | Earned by | Spent on | Sold? |
|---|---|---|---|
| **Water** (buckets, counted as `drops` in the code) | fetched from the well, which then rests; rain after time away | growing plants, and trees bearing again | never |
| **Gewher** (gems) | quest chests, the daily claim, league promotion, harvest kinds, what Hevalo asks for, watering a friend's plant, a child's lessons | seeds, saplings, garden things, finer looks, more land, potions, the garden's looks | never |
| **Zêr** | Hevalo+ members by learning; bought by adults | looks, gifts, the three rare trees; decorations, tiles and the garden's looks instead of gems | yes, see `docs/money/hevalo-plus.md` |

Gewher is never bought, sold, given, traded or turned into Zêr or money, so everyone earns it alike, members and
children too. What gathers gems, and every finer look and ring of land, is paid in gems alone, so what a garden grows and
gathers only ever shows learning.

## A new garden

A learner's first lesson makes their garden: an oak sapling in the middle square, a tomato patch beside it a bucket short
of ripe, and a full well beside the patch. The first visit fetches the well, waters the tomatoes ripe and picks their
first day's gem.

One line on the garden's page names the one thing most worth doing now (`gardenNextStep`), and in the phone app one green
button beside it does it: open the postcard a pigeon brought, pick everything that is ready, hand Hevalo what he asks for,
pour the water held, fetch the well when it is full and something drinks, light the oven or start the mill for what he
asks for, open land once it can be, plant while gems buy something and a square is free, or give something a finer look. Once nothing
is left to do the button goes, Hevalo rests and one line says that all is done for now. The next lesson stays one quiet tap away.

## The games

In the phone app the games are the garden's: a small stamp in the sky shows the day's featured game and opens their list
(`mobile/src/garden/GamesDoor.tsx`, `mobile/src/games/GamesScreen.tsx`), there from the first day and for guests too. Learn holds
the lessons and the stories. On the website the games are still a part of Learn.

## The first week

The garden opens a little at a time, one new thing on each day of learning (not of the calendar), so the first days
are never a wall of buttons (`GARDEN_WEEK` in `shared/src/garden-week.ts`). The server counts the learner's days of
learning and the apps show what each day brought once, in a line under the garden.

| Day of learning | What arrives |
|---|---|
| 1 | the gift flower |
| 3 | "Water everything"; before it, a thing is watered by tapping it |
| 4 | visiting animals and their album |
| 5 | paths, with six stepping stones given to lay |
| 6 | moving things and the shed |
| 7 | the garden's looks, and paying in Zêr for an adult |
| 8 | the whole seed shop; until then Hamo's stall sells daisies, tulips, tomatoes and cabbage, and in the phone app shows the next two kinds as shapes |
| 9 | the pigeon with the first postcard (phone app) |

A garden past its first week, or one an older server describes without a count, has everything.

**The gift flower.** The first lesson brings a gift: the learner chooses one of three flowers of the Kurdish spring, the
narcissus of Newroz, the mountains' crown imperial or wild poppies, and it is planted free (`POST /me/garden/gift`). It
comes once; the card asking for the choice waits until it is made.

## What Hevalo asks for

Under his apple tree Hevalo asks for something, shown as a picture in a bubble over his head (phone app; the website's
garden leaves it out). The rules live in `shared/src/garden-asks.ts` and are kept in `gardens.asking`.

- **When.** The first lesson of each learning day brings an ask. At most three wait; they wait for ever, and "Something
  else?" swaps one for free (`POST /me/garden/ask/swap`).
- **What.** Something the learner has: a flower that blooms, a vegetable, a fruit tree, honey, or something the oven or
  the mill made. The newest plant is asked for first, then whatever he has not had for longest. Where nothing has grown
  yet he asks for what is nearest to it, so an ask can always be met.
- **How much.** One thing for the first ten asks, then two, and from the twenty-eighth on every seventh is a feast of
  three.
- **Handing it over** (`POST /me/garden/give`). A tap on the plant, on the oven or mill, or on the green button. The plant
  stays in the garden; bread, flour and biscuits are used up. An ask answered pays 10 gems, a feast 25, once each.
- **Stones.** Each ask answered lays a stone: the first eight build the clay oven, the next sixteen the water mill. Each
  is painted at every stone, so the work is seen growing, and stands on the hill for visitors, on the profile and on a
  shared garden too.
- **The oven and the mill** (`POST /me/garden/make`). Lit or started with a tap, they have bread or flour ready with the
  next finished lesson, which the results say; biscuits are baked from flour. Wheat grows at the mill and is always
  there. Up to nine of each are kept, and nothing spoils.

Nothing here has a clock, is lost or is sold. An app that does not know a thing he asks for is not shown that ask.

## The village cart

Once the oven stands, the next lesson brings the village's cart, drawn by a donkey, onto the grass in front of the apple
tree (`shared/src/garden-cart.ts`). What the village would like stands pale in it: at first one kind that grows in the
garden and bread, later two kinds and something the oven or the mill makes. At most one of the kinds is still growing.

- One press loads everything there is, each thing flying into the cart. Plants stay in the garden; bread, flour and
  biscuits are used up, and the oven bakes biscuits for the village as it does for Hevalo.
- Full, the cart drives off by itself, and the learner's next lesson, of any kind, brings it back with a bundle.
- Opening the bundle pays 15 gems, and the 5th, 15th and 30th cart each bring a keepsake: a butter churn, a hand mill and
  a bride's chest. A tap on the cart shows from the start what it brings and how far the next keepsake is.
- It waits as long as it takes, and nothing is lost while it does. It sends no notification and has no badge or sound of
  its own.

The cart is kept with what Hevalo asks for (`gardens.asking`), so it takes no column and no query of its own. Loading and
unpacking name the cart by its number (`POST /me/garden/cart/load`, `POST /me/garden/cart/unpack`), so a request sent
twice is counted once. A friend visiting does not see it.

## The land

- A diamond of 7 by 7 squares on the hilltop. A new garden has the middle 3 by 3 open; two more rings open later.
- **Ring two** (5 by 5) opens for 250 gems once the learner has poured 40 buckets.
- **Ring three** (7 by 7) opens for 1,000 gems once the learner has poured 200 buckets.
- Anything goes on any open square: flowers and vegetables sit in a raised soil bed, trees and things on the grass.
- A thing can be moved free to any free square at any time, or put in the shed and brought back.
- Something new lands on the square the learner chose, or else on the free square with most room for it: tall things (trees, the
  well, the hive, the flag, the cups, the birdhouse, sunflowers) keep a square of grass from each other unless they stand side by
  side across the view, nothing low is set just behind something tall, and tall things lean to the back of the land and low ones
  to the front, like a garden border. Things already standing are never moved.

## What grows

Plants drink water and grow by the buckets they are given. Nothing wilts or dies, and a learner who is away comes back
to the garden as they left it. Every kind is one of two: a **harvest** kind, which gathers gems once grown, or a
**decoration**, which makes the hill beautiful (`gardenUse`). The seed shop shows them in those two groups.

| Kind | Price | Buckets to grow | Then |
|---|---|---|---|
| Flowers: daisies, tulips, poppies, narcissus, lavender, irises, sunflowers, roses, crown imperials | 25–80 gems | 4–12 | bloom and stay; each adds to a beehive beside it |
| Vegetables: tomatoes, cabbage, pumpkin | 20 / 30 / 45 gems | 8 / 12 / 18 | ripe: gather 1 / 2 / 3 gems a day, and the bed stays |
| Trees: oak, poplar, pine, willow, almond | 120–300 gems | 16 to young, 48 to grown | grown: a crop every 20 buckets, worth 3–8 gems |
| Fruit trees: mulberry, apple, pomegranate | 350 / 350 / 400 gems | 16 to young, 48 to grown | grown: gather 3 / 3 / 4 gems a day, and a crop worth 9 / 9 / 10 gems every 20 buckets |
| Rare trees: autumn tree, wish tree, night tree | 250 / 350 / 450 **Zêr** | as trees | a crop every 20 buckets; no gems, since Zêr never turns into gems |

- **A day's gems.** A day counts with its first finished lesson or practice, by the learner's own clock; opening the
  garden counts nothing, so the garden pays for learning and never for coming by. On each counted day every grown
  harvest kind standing in the garden gathers its day's gems, to be picked; one that ripens or grows up gathers its
  first day's gems at once. Days away add only one day. Until the day's first lesson the garden shows that a lesson
  wakes it. A lesson brings no water.
- **Rain after time away.** Opening the garden after a week or more without fetching water brings a shower of 6
  buckets, once for each time away, said in a line and shown over the garden that day.
- **A week at most.** A harvest kind holds up to seven days' gems unpicked; full, it waits until picked, losing
  nothing.
- **Crops.** Every tree bears a crop every 20 buckets once grown, picked with one tap. A tree bought with gems pays each
  crop in gems, a fortieth of its price (3 for the oak, 10 for the pomegranate), shown on the tree's card, on at most
  three crops a day; past them a crop still comes and says its gems pay again tomorrow. A rare tree's crop pays no gems,
  since Zêr never turns into gems. A crop can also add a gift to the gift bag, and a Hevalo+ member's crop pays 3 Zêr
  on at most two crops a day.
- **Watering.** "Water everything" pours the buckets held over everything that drinks, a bucket at a time in turn, the
  plants still growing first. A plant can also be watered alone. Ripe vegetables and bloomed flowers drink nothing
  more, and a tree with a crop waiting drinks nothing until it is picked.
- **The well**: every garden has one from the start (see below). Plants on the four squares beside it grow half as
  much again from every bucket.
- **The beehive** (300 gems, a harvest kind): gathers 2 gems a day, and 1 more for each bloomed flower bed beside it.
- **Things to sit in the garden:** a flowering bush (60), a bench (120), a birdhouse (150), and from the first Newroz
  Kawa's anvil (150) and the dahol (120).
- **Potions** for lessons cost 60 gems each, up to the three a learner can hold. They are sold on the out-of-hearts sheet,
  in the phone app's Shop and in the website's seed shop.

## The well

Every garden has one well, given with the garden beside the tomato patch; it can be moved but never put in the shed,
and no other can be bought. Fetching it pours its buckets into the garden's water, and then it rests before it is full
again. A finer look brings more buckets and a shorter rest.

| Look | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Buckets a fetch | 4 | 10 | 16 | 22 | 27 |
| Rest after a fetch | 4 h | 3 h | 2 h | 1 h 15 | 1 h |

- From its second look the well's reach takes in the four squares at its corners, and from its third the four beside it
  grow twice as fast.
- Nothing hurries a resting well, neither gems nor Zêr: the server answers `GARDEN_WELL_RESTING` with the time left.
- A fetch fills the garden's store only as far as it has room (9,999 buckets); a store with no room is told to pour first.
- The well's sheet (on the website a card under the garden) says whether it is full or how long it still rests, counting
  down by the second.

## Finer looks

Every kind but a keepsake has five looks, the first it grows into and four finer ones: a finer bed, planter, paving or
ring round a tree's foot, and a well rebuilt in stone, brick and marble. A look is bought with gems, for a thing standing or
in the shed, once it has bloomed or grown up. They come in order and cost the same for every kind.

| Look | 2 | 3 | 4 | 5 |
|---|---|---|---|---|
| Gems | 80 | 200 | 450 | 900 |

- **What a look brings.** A vegetable gathers 4 and then 8 gems a day more with its second and third look, a fruit tree
  and the beehive 4, 8 and 11 with their second, third and fourth. The well brings more water. Everything else, and every
  look after those, is for its beauty alone, so a whole garden at its finest gathers about 116 gems a day, less than learning
  brings a keen learner, and gems spent on beauty never come back as more gems.
- **Wearing a look.** Any look a thing has reached can be worn again for nothing (`POST /me/garden/wear`). What it gathers
  or brings stays that of its finest look.
- **In the code** a look is still stored as the `level` it begins at (1, 5, 9, 13 and 17; the well's 1, 7, 13, 19 and 24),
  so apps that know levels keep working.
- **The most of each kind.** What gathers gems stays few: one well, one hive, one of each tree and two of each crop, with
  one birdhouse. Flowers, bushes and benches gather nothing and are there to draw with, a row of tulips or a hedge, so a
  garden may have eight of each.

## The seed shop

In the phone app Hamo's stall has three picture tabs, flowers, food and trees, and things. Each kind is one large picture
with its name and one number, its price in gems. What the gems held cover stands first, a ring fills round the price of the
next one, a tick marks a kind the garden already has, and a kind at its most stands last without a price. Tapping a kind
opens the garden to choose its square, and it is paid for only when it is set down there. An adult may choose Zêr at that
moment. Gems are always chosen first. While no open square is free nothing is sold, and the shop says how to make room.
The website keeps its six sections. The well is not on the stall, since every garden has its one. Earned keepsakes stand in the album beside the animals met.

## Tiles

Open squares can be laid with paths and terraces under whatever stands there: gravel (5 gems), stepping stones (8),
cobbles (10), bricks (12), deck (15), flagstones (15), blue tiles (25) and mosaic (40). A tile is bought once; taken up,
it is kept to be laid again for nothing. A change shows its cost before it is made. A press on land not yet open lays
nothing and says why. On a phone-width screen the tile tray stays at the foot of the screen, one row of tiles to swipe
through, so the Lay button is always in reach while the hill stays in view.

## Gems or Zêr

- **Gems only:** harvest kinds, potions, finer looks and more land.
- **Gems or Zêr:** decorations (flowers, plain trees, benches and the like, but not the well) and tiles. The Zêr price
  is the gem price divided by twenty, rounded up to the next 5 (`zerForGems`, `zerPriceOf`); for tiles it is worked out
  on the whole change, which is always one request.
- **Zêr only:** the three rare trees.
- Only a known adult may pay in Zêr (`zerBuys`); a child's profile never spends Zêr and sees gem prices alone. The
  server refuses Zêr for a gems-only kind (`GARDEN_GEMS_ONLY`) and Zêr from a child's profile.

## Beside the garden

Three places stand on the grass below the hill, painted like the well (`GARDEN_PLACES` in
`shared/src/garden-scene.ts`):

- **Xezo's hut** opens the shed: everything owned but not standing in the garden, waiting to be set down. When it is
  empty, it says what will wait there.
- **Hamo's stall** opens the seed shop.
- **The old apple tree**, with Hevalo beneath it, opens what he asks for, the place being built, and the goals.

The village's cart stands in front of the tree while it is here, and opens what the village would like.

A tap answers the painted shape of each place, not its box, and screen readers get a button for each. While paths are
being laid, the places only stand there.

## Looks

Every garden starts in its own green look, and its owner may buy others for the whole hill, its sky and its clouds
(`GARDEN_THEME_KINDS` in `shared/src/garden-themes.ts`), each with something drifting over it in the apps:

| Look | Gems | Zêr | Drifting |
|---|---|---|---|
| The garden's own | free | — | nothing |
| Spring, autumn, winter (seasons) | 1,000 | 50 | petals, leaves, snow |
| Candy, volcano, night (styles) | 1,500 | 75 | sugar, embers, fireflies |
| Diamond | 2,000 | 100 | glints |

A look bought is kept, and switching between looks owned is free (`POST /me/garden/theme/buy`, `POST /me/garden/theme`).
Zêr is for a known adult only, as for decorations. Looks change the painting, never the rules: nothing grows faster
and beauty is the same. Nothing drifts for a learner who asks for less motion.

## Light through the day

The garden is lit by the hour on the device it is seen on (`gardenLight` in `shared/src/garden-light.ts`): clear by
day, rose at dawn, golden in the evening, blue-grey at dusk and deep blue at night, easing from one to the next. As it
darkens, the hut's windows and the Newroz fire glow. The light is laid over the ground, the things and the clouds;
signs, Hevalo's bubble and the thing being moved stay as they are, so they always read. The night and volcano looks bring their own
light and are left as painted. A friend's garden is lit by the visitor's hour, not the owner's.

## Small lives

Now and then a bee flies in to a flower in bloom, or a sparrow to the well, a bench, the birdhouse or a grown tree
(`shared/src/garden-critters.ts`). One comes at a time, first after a few seconds and then about twice a minute; it
stays a few seconds (a sparrow turns round once) and flies off. Each kind that can come is as likely as the other,
however many flowers there are. They come only by day and never in rain, keep away while a sheet is open or something
is moved or laid, and pay nothing: they are there so the hill feels alive. A friend's garden has them too.

A soft wind moves the hill as well (`shared/src/garden-wind.ts`): grown trees lean about a degree and flowers about two,
to and fro from their foot every four to seven seconds, each in its own time, and the cloud sea drifts slowly below.
Seeds, buildings and anything just grown or drinking stay still.

Settings › Display has a Calm garden switch, kept per device. With it, or on a device asking for less motion, nothing
sways, drifts or falls over the garden, the fire and the signs keep still, and the bee and the sparrow fade in and out where
they sit instead of flying.

## The animals

Animals come to a garden, each for a reason that can be seen (`shared/src/garden-visitors.ts`):

| Animal | Comes for |
|---|---|
| butterflies | any flower |
| tortoise | cabbage |
| hedgehog | the flower bush |
| hare | poppies |
| ladybird | roses |
| cat | the bench |
| partridge | sunflowers |
| hoopoe | the birdhouse |
| woodpecker | the almond tree |
| frog | the water mill |
| hen | the mill's wheat |
| duck | the mill and irises |
| stork | the poplar |
| nightingale | roses and the pomegranate tree |

- **One waits at a time.** In the phone app it stands at the edge of the hill under a small bubble with what is still
  missing, or with a book once only a lesson is. A tap on either shows what it likes in pictures, with a tick on what is
  there, and one button that does the next thing for it: water, the shed, the shop, or a lesson.
- **When it comes.** Once all it likes stands grown on the hill, with the next finished lesson, one animal a lesson at
  most, and never by luck. Whichever of those left finds everything comes first; else they wait in the order above.
  Animals come from the fourth learning day.
- **It stays.** What came is kept in `gardens.visitors`, in the order it came. Nothing sends an animal away, and moving
  what it likes to the shed does not either. Up to three stand on the hill a day, beside what they like, the others in turn.
- **They ask too.** From the sixth ask on every third may be an animal's own, for the one thing it likes to have, and pays
  what Hevalo's does.
- **They pay nothing** and nothing brings one sooner.

A garden from before this kept every animal its beauty had brought (`garden-beauty.ts`): while `gardens.visitors` is
empty they are read from its beauty, and the next finished lesson writes them down.

## The postcards

A grey pigeon brings a painted postcard, twenty-four in all, two for each month of the year
(`shared/src/garden-postcards.ts`): the clay oven and the partridges in January, up to the terraced villages and the
longest night in December. Each has its Kurdish name, what that means and one short true sentence.

- **When one comes.** With the first finished lesson on the ninth learning day, and after that with a lesson every eighth
  learning day. It is this month's first card still missing, then those of the months before, so a year of learning
  meets most of them in their own season. Only one waits at a time, for as long as it takes.
- **Opening it** (`POST /me/garden/card`). The pigeon stands before the garden with the card in its bill, and opening it
  is the next step. Put away, the card is in the album and the pigeon flies off into the clouds.
- **They pay nothing**, are never sold and cannot be missed: what did not come this year comes later. The paintings of
  twelve are sold in the Shop as wide profile backgrounds (`docs/money/hevalo-plus.md`); the cards stay a gift of learning.

What was brought, what waits and what is kept, with the day it was opened, is in `gardens.cards`. A friend's garden and the
website show no pigeon; the website's lesson results leave the card out and it waits for the phone.

**The album** (phone app) has three pages told apart by a picture each: the postcards by month, this month on top; the
animals, the ones still to come as shapes with what they like; and the keepsakes with what earns them. A postcard still
to come keeps its place as an empty card. A tap opens a card large in the same sheet.

## Goals

A card points the way, and pays nothing for it: the next animal to come with what it likes, and the season's
goal, the next ring of land, with the buckets poured and the gems it waits for, while there is one, and then the nearest
finer look. The website adds today's three steps (a lesson to wake the garden, pick what is ready, pour the water); in
the phone app the one line on the page says them.

## Friends visiting

A friend's garden can be visited from their profile (`GET /gardens/:id`): it stands as its owner left it, with nothing
to move or buy. Only friends visit, never a child's garden, never across a block and never a suspended account's; any other garden answers 404,
the same for every reason.

- **A warm word.** The visitor may leave one of four: "What a lovely garden!", "So cozy here!", "Beautiful flowers!"
  or "Keep growing!" (`POST /gardens/:id/react`). There is no free text.
- **Watering.** Things that drink carry a drop. The visitor may water one of them a day in each friend's garden, which
  pours one bucket into it and gives the visitor 2 gems (`POST /gardens/:id/water`). A visitor helps at most 5 gardens
  a day and a garden takes at most 10 helpers a day, so help stays a kindness rather than a farm. A friend's bucket
  grows the thing but leaves the owner's own water and their count of buckets poured, which opens land, as their own
  learning made them.
- **Who came.** The owner's garden shows the friends who came by since they last looked, with what they said and
  whether they watered, each with a way to visit back, which reads that friend's visit and leaves the others. Marking
  them read puts the card away (`POST /me/garden/visits/seen`, with `from` for one friend's). Nothing is ranked or compared, and a garden nobody visits loses nothing.

## Garden news

A friend's word or watering is told by push at most once a day of the owner's, and only that: never a look round,
never a reminder to come back to the garden. It is its own notification setting, "Garden", which starts off for a
minor, like streak reminders; the in-app list still shows the news. Tapping it opens the garden, where the card says
who came.

## Newroz

Each year from 14 to 27 March the village fire stands on the grass below the hill (`NEWROZ` in
`shared/src/garden-festival.ts`, by the learner's own day): its wood is gathered from the 14th, it burns from the 20th,
the eve of Newroz, and glows down from the 22nd. Tapping it tells the story of Kawa and the fire, how many gardens
were tended during the festival so far (everyone's, counted every few minutes, never ranked), and whether the fire
bowl is already in this garden. The fire flickers gently and stands still for a learner who asks for less motion.

- **The fire bowl.** The first lesson finished during the festival sets the fire bowl down, a keepsake like the
  others. Opening the garden brings nothing, so the bowl comes with learning.
- **Kawa's anvil and the dahol** come to the stall with the first Newroz, 14 March 2027, and stay sold all year after
  it; before that the server refuses them (`GARDEN_NOT_SOLD`).

## Keepsakes

Some things are never sold, only earned, and stay in the garden as its history:

| Keepsake | Earned |
|---|---|
| Flag of Kurdistan | seven days learned, one after another or not |
| Sun stone | 100 buckets poured, there with the pour that reaches it |
| League cup (bearing the Kanî crest) | the first league promotion |
| Kilim with tea | thirty days learned, one after another or not |
| Cup of apples (the road certificate’s trophy) | every lesson on the lesson road finished, as earns its first certificate |
| Fire bowl | a lesson finished during Newroz |
| Butter churn, hand mill, bride's chest | the 5th, 15th and 30th cart from the village unpacked |
| Spring, bridge, swing, vine shelter, loom, dovecote, stone pen, small castle | built with a circle (`docs/community/circles.md`) |

## Earning Gewher

| Source | Gems |
|---|---|
| The first chest of the garden, once | 150, on top of what the chest holds |
| Daily quest chests | common 15–25, rare 30–45, epic 60–90; fixed 20, 40, 75 for anyone not known to be an adult |
| The daily claim (a lesson that day) | 10, 10, 15, 15, 20, 20, 50 |
| League promotion | 75 |
| Harvest kinds | what they gathered, as above |
| What Hevalo asks for | 10, a feast 25; one ask on each learning day |
| The village's cart | 15; at most one cart a lesson |
| Watering a friend's plant | 2, at most 5 times a day |
| A child's first two lessons of the day | 10 each |

- A chest says what it holds before it opens, on every quest row: each amount's range, or for a teen, a guest or an
  account of unknown age the one amount they will get, so nothing in a chest is a draw for them.
- Streak milestones and tournament wins pay no gems; they keep their own rewards.
- Everything earned counts toward a cap of 3,000 gems a day, above an honest learner's best day.
- A child's profile has no chests, so it is given the first chest's 150 gems the day its garden is made, under the
  same key, so nobody gets them twice. Its lessons pay instead: 10 gems for each of the first two finished in a day,
  shown on the lesson's results. It also earns from its harvest kinds; the daily claim and leagues stay closed to it.

## Why it stays fun

- **The first days.** The tomato patch ripens on the first visit, with the first fetch, and the first chest holds 150
  gems, enough for three beds on day one. Beside the well a vegetable ripens in two to five fetches, a morning's and
  an evening's a day, and then gathers gems on every day the learner learns, so each day's first lesson has something
  waiting in the garden.
- **The first months.** A bed earns its seed back in two or three weeks of days. Two rings of land to open, a beehive
  and a well that reward where things stand, fruit trees that gather more each day, potions for hard lessons,
  keepsakes for the first days learned and the first promotion, and every kind's Kurdish name to learn.
- **The long run.** Filling the hill costs a few months of steady gems, and giving everything its finest look is a goal
  of a year or more, the animals and the goals card marking the way. A full garden of harvest kinds pays for potions,
  new land and finer looks, while the rare trees, the keepsakes, the garden's looks and the garden's own arrangement are what a
  long-time learner shows on their profile.
- Nothing presses: the well's rest is the garden's only clock and waiting it out costs nothing; nothing is lost for
  missing a day (a full thing, and a full well, simply wait); nothing only money opens.

## On screen

- The web garden page and the phone's Garden screen draw the same painted scene (`shared/src/garden-scene.ts`): the
  hill for the land open now, the beds, each thing's picture for its stage, its shadow and the clouds in front. The
  camera starts close on a small garden and pulls back as rings open, so the hill always fills the frame.
- In the phone app the garden fills the page, from the sky behind the header to the clouds behind the tab bar, and nothing
  on it scrolls. The garden's name stands at the top with what is held under it: water, gems and, for an adult, Zêr. Over
  the clouds is one plate: Hevalo's head, which opens what he asks for and the goals, one line, and the green button. Beside the name a spade
  opens what is wanted now and then, each a painted picture with a word: seeds, paths, looks, the album and
  sharing. Friends who came by (the newest one's face, with how many came) and taking a move back are round buttons
  under the header's own, there only while there is something behind them.
- A friend's garden has the same plate: the green button waters the first plant that is thirsty, and a smile holds the
  four warm words.
- In the phone app a new thing, bought or out of the shed, first waits on the free square with most room for it. A tap on
  another square takes it there, "Set it down" plants it, and only then is it paid for; ✕ puts it back at no cost. While
  the gems or the shed hold another of the same kind and the hill has room, one more is offered beside it. After
  a move a round button in the picture's corner takes it back, one move at a time, until the learner leaves the garden.
- A tap picks the thing whose painted shape is under the finger, not its box, and otherwise the square; while moving
  a thing, the open squares are outlined. Screen readers get a button for each thing and each open square instead.
- The seed shop, the shed, the goals under the apple tree and a thing's details open in sheets; the shop's row
  "Your garden" opens the seed shop.
- A profile shows the garden as a still picture, with nothing to press and nothing held. A friend's profile has
  "Visit garden", which opens their garden (`/app/gardens/:id` on the web, the same address in the phone app).
- The looks open from the garden in a sheet of their own, each shown on the hill before it is bought.
- The garden's art is painted on canvas by `scripts/generate-garden-art.mjs` into pictures for the web and the phone,
  the one place the app's art is not drawn as SVG; `shared/src/garden-pictures.ts` says where each one stands. The
  postcards come from the same brushes (`scripts/generate-garden-cards.mjs`) and are in the phone app alone; their wide
  backgrounds are painted by `scripts/cosmetic-art/postcard-backgrounds.mjs` and served from the website.

## Old trees

The learner's tree moves into the middle square with everything it grew and the water it held. Each kind bought
earlier for Zêr is planted as a sapling around it, free. Apps that still ask for the tree are answered from the middle
square.
