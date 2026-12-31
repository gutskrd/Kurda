# Hevalo+ and Zêr: the money model

Hevalo stays free to learn. Hevalo+ sells comfort, looks, family, hosting and more rounds of the games, never learning itself: no heart
potions or refills, no limits on review, nothing that wins a quiz. Everything is sold in the phone app only, through the phone stores. The
website shows what people own and what things are worth, and sells nothing. Hevalo shows no ads; `ads.md` has the rules for any that come.

## One currency for sale: Zêr

Zêr is the only currency that is sold: earned by Hevalo+ members through learning, bought in packs by known adults
only (never by anyone under 18, of unknown age, a guest or a child's profile), spent on looks, gifts and the garden's
three rare trees. Gewher (gems) is the garden's own and is never sold: everyone, members and children alike, earns it
from quest chests, the daily claim, league promotion, the garden's harvest kinds and its trees' crops, and spends it on
seeds, saplings, garden things, finer looks, tiles, land and potions, and on the everyday looks below; it is never bought,
given, traded or turned into Zêr or money (`docs/garden.md`).

- **What a Zêr is worth.** 100 Zêr is one unit of the store's currency: €1, or $1 in the US store, as the big games
  price their coins. Every price in Zêr is shown with its real-money value next to it ("300 Zêr · ≈ €3", "250 Zêr ·
  ≈ €2.50"), in the store's own currency when the phone has the store's price for the smallest pack and in euros
  otherwise. This follows the price-disclosure rule in the proposed EU Digital Fairness Act.
- **Packs** (in the phone app only, through the phone stores, to known adults; shared `ZER_PACKS`). A Zêr costs the same in every
  pack, with no bonus for buying more, and the biggest pack covers the dearest thing there is to buy:

  | Pack | Price | Store id |
  |---|---|---|
  | 100 Zêr | €0.99 | `app.hevalo.zer.100` |
  | 300 Zêr | €2.99 | `app.hevalo.zer.300` |
  | 500 Zêr | €4.99 | `app.hevalo.zer.500` |

- **The earlier switch from Gewher.** Each Gewher held then became 5 Zêr, and those Zêr stay. The garden's gems
  started again from nothing, under a ledger code of their own. What was priced or paid in Gewher is set at the new rate:
  league promotion then paid 25 Zêr (was 10 Gewher), a tournament win 125 Zêr (was 50 Gewher).
- **The move to 100 Zêr to the euro.** Every Zêr price and earning was halved and rounded to a tidy 5. Balances were
  not: nobody's number went down, and what early learners saved buys twice as much, as a thank-you.
- **The lower prices** (migration 1751001520000). Looks cost about half as much as before, the dear gifts far less, and
  nothing is above 500 Zêr (€5). What learning pays a member came down with them, so a Zêr is still worth having. Balances
  were again left as they were.
- **Nothing random is sold.** No paid chests, wheels or packs with unknown contents. Free rewards may vary in size
  within a range shown before the chest opens; for anyone not known to be an adult they hold one fixed amount instead.
- **Looks only.** Zêr never buys XP, answers, streak protection, league places or quiz advantages.

## Earning

Only Hevalo+ members earn Zêr (a family plan counts; a child's profile never earns). Anyone else keeps the Zêr they
have, spends it and can buy more; where the apps would show earned Zêr to them, they say that it comes with Hevalo+,
only to an account the server knows is an adult and only while Hevalo+ is on sale.

| Source | Hevalo+ member |
|---|---|
| Daily Zêr (the 7-day cycle) | 1, 1, 2, 2, 2, 3, 5 |
| Members' box, once each paid month | 100 Zêr, a bouquet of roses (Desteya gulan) to give free, that month's members-only icon or background |
| Daily quest chests | common 1–2, rare 2–4, epic 4–6; fixed 2, 3, 5 for a member not known to be an adult |
| Tree harvest | 3 |
| Streak milestones: 7, 14, 30, 60, 100, 200, 365 days | 10, 15, 25, 40, 60, 100, 200 |
| Wins against other people (online games and quiz nights, rooms of 2+ accounts) | 2 a win, 3 paid wins a day |
| Quiz night podium (rooms of 4+ accounts) | 5 / 3 / 2 |
| League promotion | 5 |
| Tournament win | 25 |
| Newroz event quests | 15, 20 and 35, and 50 for the event |

- Everyone, members too, also earns a small gift into a **gift bag** at the daily cycle, streak milestones, online
  wins, quiz podiums and tree harvests: a glass of tea, a Kurdish coffee, a chamomile sprig or an apple, five a day at
  most and 99 of a kind. Anyone who does not earn Zêr claims the day for the gift alone. What is in the bag can only be
  given away, under the same rules as any gift; it is never sold, turned into Zêr or traded. A child's profile earns
  nothing. Where a free account earns a bag gift, the apps say each time that members also earn Zêr there, while
  Hevalo+ is on sale, and only when the server says the account is a known adult (`nudges` with the bag and the day's
  claim): never to a guest, to someone under 18 or of unknown age.
- A streak milestone pays again only when a new streak reaches it at least 60 days after it last paid.
- Paid wins skip pairs that look like one person (same device or network, per the existing ban-evasion signals).
- Earned Zêr is capped at 350 a day (purchases and the members' box are not), so nothing can be farmed.

## Hearts and potions

Each lesson has three hearts (`shared/src/lesson-hearts.ts`). Only a wrong first answer costs one: a second try and a
learner's own rating of their speaking never do. With none left the lesson waits, after showing the right answer, and
nothing locks: starting the lesson again is always free, and a potion fills every heart again where the learner is.
There is one potion, found in quest chests (a rare or an epic chest holds one) or bought for 60 gems, for everyone
alike, members and children too. A learner holds at most three; one found beyond that is not kept, and none is sold
past it. Potions are never sold for Zêr or money, never turned into Zêr or given away, and Hevalo+ adds none. Practice, reviews and tests to jump ahead have no hearts.
A learner's first seven days have no hearts at all, so the first week is spent finding a rhythm rather than running
out; lessons started from the eighth day have them. A child's profile never has hearts. A lesson played offline keeps
its hearts on the phone, where no potion works, so one whose hearts ran out there is started again rather than
counted; a unit downloaded in the first week, or by a child, is played without them. Apps too old to show hearts get
lessons without them.

## Spending

| What | Zêr |
|---|---|
| Backgrounds | 50 / 75 / 100 (none free: a profile without one shows the app's own colour) |
| Icons | 75 / 100 / 150 |
| Word tags | 50 / 75 / 100 |
| Frames | 150 / 200 / 250, the five showpieces 400 |
| Bundles | 210–380 |
| The garden's rare trees (autumn tree, wish tree, night tree) | 250 / 350 / 450 |
| Garden decorations and tiles, instead of gems | a twentieth of the gem price, rounded up to 5 |
| Changing the letter bird | 125 |
| Changing one's username again (known adults; the first change is free) | 100 |
| The Kurdish tag | 125 |
| Gifts | 1–500 |

- **Gems for everyday looks** (shared `gewherPriceOf`). A background, an icon, a tag or a frame priced at 100 Zêr or
  less can also be bought for twenty gems to each Zêr, and the letter bird changed for 2,500 gems; members' items,
  bundles, gifts and anything dearer stay Zêr only, so gems never send a gift.
- **Zêr for the garden** (shared `zerPriceOf`, `zerForGems`). Anyone but a child's profile, and a teen only while
  their parent's purchases switch is on, may pay for a garden decoration or a change of tiles in Zêr instead of gems,
  at one Zêr for each twenty gems, rounded up to 5. Harvest kinds, finer looks, land and potions stay
  gems only, so Zêr never buys gems or what gathers them, and a child's profile never spends Zêr (`docs/garden.md`).
- **A ladder by craft** (shared `PRICE_LADDER`). Each step is a rarity the shop names beside the price: Classic,
  Fine, Rare and, for the five showpiece frames, Masterwork. A background costs about what a partridge or a samovar
  does, a frame about what a boat or a horse does; the dearest frame is under a month of Hevalo+, which lends every
  members' icon and background besides, so owning one look outright never undercuts the plan. Prices moved down only
  where they were still as shipped (migrations 1751000890000 and 1751001520000); a purchase stays final and what was paid stays in
  the ledger.
- **Postcard backgrounds.** Twelve of the garden's postcard paintings, places and seasons of Kurdistan, lead the
  backgrounds at the ladder's ordinary prices, in Zêr or gems. Owning one gives no postcard: those come only by learning.
- **Word tags.** A Kurmancî word or phrase worn as a pill by the name (Heval, Dilovan, Mêvanperwer, Dengbêj…), one at
  a time, shown only while owned.
- **Bundles.** A background, a frame, an icon and a word tag that belong together, with a few small gifts for the gift
  bag (five teas and two coffees, an apple, a flower), for 45–47% less than the parts. Someone who owns some of the
  parts pays the bundle's own rate on the rest, never under a fifth of its price; once every cosmetic is theirs it is
  not sold to them. The saving and "Best value" are computed and shown only to known adults; everyone else sees the
  same bundles and prices without them. A child's profile buys nothing.

Streak restore is no longer bought: a member gets one free restore a month (as today), and anyone wins a broken streak
back by finishing three lessons or practice sessions on any of the three days it can be restored. Every learner's
first lesson also brings two streak freezes, and in their first month anyone has room for two; after it, two remain a
member's. A price of 500 Zêr or more needs a second admin's approval.

## Gifts

- Twenty-one gifts (shared `gift-catalogue.ts`), from a glass of tea at 1 Zêr (one cent) through flowers, a pigeon,
  boats, houses and legends (Kawa's hammer, a painting of Şahmaran, a gold crown) to the castle at 450 (€4.50). Each
  shows its Kurmancî name with its meaning in the reader's language, so a gift teaches a word. A gift is offered
  once its picture is painted. The other animals, the sky, the music and the kelek are retired, as are the gift
  stickers, and stay with whoever holds or gave one. A free gift from the members' box is one bouquet of roses
  (Desteya gulan, 100 Zêr) given at no cost, on the website and in the phone app; it pays for no other gift and,
  like a gift from the bag, can never be sold on. Shop items can still be given from the shop.
- The gift sheet opens with a member's free bouquets and the gift bag, then the gifts by shelf, cheapest first, each
  with its euro value. What cannot go shows a lock and why. "Get Zêr" appears only while Zêr is on sale, in the phone app, and only to a known
  adult. A received gift offers a known adult "Send one back", which opens on the bag; nobody under 18 or of unknown
  age is offered it.
- A gift of 425 Zêr or more opens on the whole screen as a night sky (still under Reduce Motion) and stays on show,
  large, in the chat and on the post.
- Sent to one to seven friends (in a chat) or onto a post. A post shows its gifts as a small row with a count; its
  author is told. Gifts onto a post come only from the author's friends of a day or more, or from anyone when both
  people are known adults.
- The existing limits stay (10 sent a day, 3 a day to one friend, 10 received a day). Gifts are never currency and
  are never turned into money.
- Safeguards, held by the server: under 18, gifts of at most 200 Zêr and 1,000 Zêr a calendar month in all (from
  the 1st at midnight UTC, the same instant everywhere, so no time zone can be moved to start a month early); to
  someone under 18 (or of unknown age), only from a friend and at most 200 Zêr; a send of 500 Zêr or more, all its
  recipients together, asks once more with its money amount, by a signed token for that one send; and an adult may set
  a daily, weekly or monthly limit (rolling 24 hours, 7 or 30 days), lowered at once and raised or removed a day later.
  Limits, balance and bag are checked under the sender's lock, so two quick sends cannot overspend.
- Persuasion is honest only: no fake scarcity, no countdowns, no shaming "No thanks", nothing chosen in advance, and
  "Best value" only where it can be computed. Nobody under 18 is shown a suggestion to buy Zêr or join Hevalo+.

## Hevalo+

| Plan | Price | A month | Store id |
|---|---|---|---|
| 1 month | €5.99 | €5.99 | `app.hevalo.plus.monthly` |
| 12 months, listed first and marked with its saving (51%) | €34.99 (€71.88 at the monthly price) | €2.92 | `app.hevalo.plus.yearly` |
| 6 months, still renewing for those who have it but no longer offered | €20.99 | €3.50 | `app.hevalo.plus.halfyear` |
| Family monthly, up to 6 people | €8.99 | €8.99 | `app.hevalo.family.monthly` |
| Family yearly, up to 6 people | €54.99 | €4.58 (€0.76 each for six) | `app.hevalo.family.yearly` |

The three plans for one person sit in one store subscription group and each starts with a 7-day free trial, the
store's introductory offer, which the store gives an account once. The app says "free week" only when the store says
this account may still have it; otherwise it shows the plain prices. The price each plan bills is always written in
full beside its monthly figure, and no price is ever struck through: a saving is a percentage against the monthly price.

Members get: every game as often as they like, alone or as the host (*Games* below); Zêr from learning and playing (only members earn it), the daily Zêr and the members' box; members-only
icons and backgrounds to wear, and the royal set (below); two streak freezes and a free restore a month; bigger quiz
rooms (up to 50 players, others 8); lessons and audio downloaded for offline use; the Hevalo book (below); a background of their own behind up to
three chats, which stays when the membership ends (docs/community/chats.md). Paying is through the
phone stores (renewal terms, restore and manage links on the paywall). The server checks every store receipt and every
renewal or refund notice with the store itself (`api/src/iap`); the apps never decide who is a member. A store
subscription makes its buyer a member until its end; a family plan also covers the family its buyer owns, and starts
one for a buyer in none.

How the page tells it (`PLUS_PAGE_PLANS`, `plusPitch`, `plusPerkOrder` in @kurda/shared plus.ts):

- It offers a year, a month and the family plan. Its headline follows who the learner said the road is for: learning
  with or for family, a partner or children reads "Learn Kurdish together, on one family plan";
  anyone else reads "Take Kurdish with you, in your own style".
- On the phone it has two steps. The first shows the reader's own picture wearing the royal set's crown ring
  (`PLUS_RING`), standing in clouds that turn into the page (`CloudTop`), how many lessons of their own road they have
  finished, and everyone's side beside a member's, ending
  with what a membership does for Kurdish; the second holds the plans. The page gives the reader's own true count and
  never says how much likelier a member is to finish: such a number may stand there only once it is measured among
  Hevalo's own members, against learners who began alike, and can be shown to whoever asks. The year stands open and the
  others closed under it, each with its price in sight, and only an open plan has a button, with what it bills and how
  it renews right there. Opening a plan buys nothing.
- Every reason is written as what it changes for the learner, not as a feature name, in the same order: the family
  plan, the games and hosting first for those learning together; offline, the book, the games and hosting first for those on
  their own. A page opened from a moment with its own reason tells that reason first: a game whose free round is played
  (`?from=games`) the games, a full quiz room (`?from=host`) hosting, a locked
  download (`?from=offline`) offline, the family page (`family`) the family plan, a members-only look (`looks`) the royal
  set, the shop (`shop`) the members' box, a chat's background (`chat`) the backgrounds, the book (`book`) the book, and the note after a first week-long streak (`week`) the streak's freezes
  and restore (`PLUS_FROM`, `plusPerkOrder`).
- Above the reasons it says why there is a paid tier at all: every lesson stays free for everyone, and members pay for
  the extras that keep it free.
- A saving is shown only as the figure the prices give, never "Popular" or "Best value". Under each plan's billed price
  a strip says what it comes to a month, for a family's plan for each person of a full one, and a year is named by how
  many single months would cost as much ("12 months for the price of 6"), rounded up from the store's own prices. The
  billed price stays the largest on the plan, as the app stores ask.
- A free week's terms say the day it will be reminded about: two days before it ends (`PLUS_TRIAL_REMIND_DAYS`). A
  yearly or six-month plan is reminded ten days before each renewal (`PLUS_RENEW_REMIND_DAYS`), and a plan paid by the
  month once a year, before the renewal nearest its anniversary. Each goes by email and in the app's notices, so nobody
  is charged by surprise.
- On the phone, a plan the store offers a free week on shows the week as three dated steps under the plans: everything
  opens today, the reminder comes on its day, and the plan starts, with its price, on the last. A promised reminder
  people can see dated is what makes starting the week feel safe. The free week's reminder also goes as a push, held to
  the member's daytime (`daytimeDelayMs`). On a phone never asked about notifications, the welcome after the week starts
  says so and leads on, with one Continue, to the phone's own prompt, as after a lesson. The push only adds to the
  email and the notice.
- A member is offered nothing to buy. Under *Make the most of it* the same reasons lead to where they are used: the
  phone's downloads, the Games page, a quiz night, the family page for a family plan's owner, this month's members' box in the shop, and
  the looks editor for the royal set. On the website only the games, hosting, the box and the looks lead anywhere. Until the
  month's box is given the row says it comes on the first visit each month, and that a free week brings none.
- One note, once an account, is the only time Hevalo+ comes to a learner rather than the learner to it: on the first
  visit while a streak is in its second week, a known adult who is not a member finds a notice that says what members
  get for a streak, and that every lesson stays free (`api/src/plus/week-note.ts`). It is never pushed or emailed, goes
  to nobody under 18 or of unknown age, and waits while Hevalo+ is not sold. The day it was given is kept with the
  streak, so deleting it does not bring it back. Tapping it opens the page from `week`.

How it is measured (`api/src/plus/funnel.ts`, the admin console's *Hevalo+ funnel* table): only daily totals, never
who. A look is counted when an adult who could join and is not a member opens the page, once a day for each place it
was opened from, by platform (`plus.view.<platform>.<from>`). A plan begun is counted when the server first redeems a
store subscription, with the place the page was opened from (`plus.start.<from>`, and `plus.trial.<from>` for a free
week); a renewal, a restore or a store's change of plan is not a beginning. A page opened from nowhere in particular, or
by an app too old to say, counts as `page`. Begun per phone look is the table's measure: the website sells nothing.

What keeps it paid for:

- The free week makes someone a member, but the members' box waits for the first paid period, so starting and
  cancelling trials collects nothing (`plus_subscriptions.trial`, as each store reports it).
- A refunded plan ends at once, and the boxes given in the period paid back lose their unused bouquets and give back
  their Zêr as far as the balance allows, as a refunded pack's Zêr does.
- One account is signed in on at most ten devices: an eleventh ends the one used longest ago, and a sign-in from a new
  device is emailed to the account's owner.
- A family owner brings in at most 10 new adults and teens in any twelve months, so one plan cannot be passed round.

The royal set is two pieces only members wear, a ring round the photo with a crown at its head (Xeleka Tacê) and a
royal velvet background (Qedîfeya Şahane) (`PLUS_ONLY_SKUS`, @kurda/shared plus.ts), and the golden letter pigeon. They
lead each tab of the member's looks and go on only when the member taps one. They are never sold, given or put in a
bundle, and owning one by any other route counts for nothing: the server lets a member wear them and shows them on a
profile only while the membership lasts. When a membership ends they stop showing at once, and within the hour they
come off the account (api/src/cosmetics/royal-take-off.ts): each slot gets back what it wore before the royal piece went
on, if that is still the member's own. A member who returns puts the set on again from its pack.

A member's gold seal stands after their name wherever others read it: on Home, in Community, on a post's page, in
comments, on a quoted post and in the chat list (`member` on `loadAuthors` and on a conversation, `SealedName` on the
phone). It says "Hevalo+ member" and is never called verified, and it leaves when the membership ends.

### The Hevalo book

The road told as one story, read in the phone app (`api/src/books`, `mobile/src/book`): each chapter's telling, its new
words, lines to read aloud, conversations, notes and Hamo's story, with the course's own recordings. It holds the chapters
that are online and grows with them.

- Everyone who may be offered Hevalo+ sees the book and its contents; only a member opens a chapter. The server says so
  too: `GET /books/road` is for anyone signed in, a chapter answers a non-member 403 `BOOK_PLUS`.
- It says nothing the free lessons don't: the lessons stay free, the book is a comfort.
- A chapter is put together once in each lesson language and kept ten minutes, so reading costs next to nothing.
- What it says is checked like the course: `api/src/books/road-book.test.ts` holds that every text is there in every
  lesson language and that no hand-picked line is missing.

## Buying

- Only a known adult may buy: the server opens the checkout (`GET /iap/checkout`) and redeems a purchase only for an
  account of 18 or over that is not a guest or a child's profile, and not while a parent has switched purchases off.
  The phone app shows no pack, plan or "Get Zêr" to anyone else, and the website sells nothing.
- A purchase is finished with the store only once the server has it; one the server could not be asked about stays
  with the store and lands at the next start. A refunded pack's Zêr is taken back as far as it is unspent.
- What Zêr is worth beside every price follows the store's price for the smallest pack once the phone has it.

## Families and children

- A **family** is an adult owner plus up to five people: adults invited by code, teens of 13 to 17 already linked by
  the parental controls, and children under 13. A family plan makes everyone in it a member while it lasts.
- A **child profile** (under 13) is made by a parent, never by the child. It has a first name or nickname, a birth
  month and year, and a preset avatar: no email, password, phone number or photo. The parent's creation records their
  consent, and the parent gets an email confirming it with a link to delete the profile.
- A child signs in on the parent's phone (a profile switch; going back to the parent needs the family PIN) or on
  their own phone with a short pairing code the parent shows. The parent sees and removes the child's devices.
- A child can learn: lessons, practice, stories read aloud, riddles, proverbs, the alphabet, the dictionary, the
  tree, streaks, XP, badges, earned looks and one-phone games, and games with a code where nobody writes to anyone:
  their family's, or anyone's open one once the parent allows it. A child cannot chat, add friends, post, write
  letters, appear on rankings or be found by others. Nothing about a child is shown outside the family.
- **Purchases are off on child profiles.** A child sees no prices, offers or prompts to ask for anything; a parent buys
  the family plan on their own phone, and it covers the child. Teens follow the existing parental purchases switch.
- The parent sets the daily time and bedtime as for teens, sees each week's learning, downloads the child's data,
  and deletes the profile at once. At 13 the parent is told and can turn the profile into a teen account linked to
  them.
- Before child profiles are released: the privacy policy gains a children's section, Google Play's target audience
  is updated, and a privacy lawyer checks consent and data handling for the EU, the UK and the US.

## Games

Anyone who is not a member plays one round of each game on the Games page a day; a member plays without a count
(`api/src/plus/daily-play.ts`, shared `daily-play.ts`). Being a member by any route counts: a plan of one's own, the
free week, a gift, or a family plan.

- **What uses the round.** A round played to the end, alone or hosted for friends, where at least two played. A game on
  one phone uses it when it is dealt, and a whole deck counts once. Each game has its own round, so playing one leaves the
  others open.
- **A round cut short.** A lost connection or a closed app costs nothing: the round can be gone back to or started again.
  Three starts a day (`FREE_STARTS_PER_DAY`) are the end of it, finished or not.
- **Only the host needs one.** Joining a friend's game, by invite, code or link, never counts and is never refused.
  Opening a lobby takes nothing, and a start that fails is given back.
- **Playing again.** In a game for two, whoever asks first for a rematch hosts it and uses their round as it starts,
  and either player's membership covers both. In a bigger game the next round is the host's to open.
- **What never counts.** Going back to a round already started, today's Peyvok looked at again, the exercises inside
  lessons, and the questions of a story.
- **When a membership ends.** The limit is back from that moment. Rounds played as a member never count, so the day's own
  round of each game is still there.
- **When it comes back.** At midnight UTC, the same moment for everyone, so the apps say the time left and never an hour.
  Once it is played the server answers 429 `DAILY_PLAY_USED` with the game and the seconds left.
- **What the apps show.** `GET /me/daily-plays` tells the Games page which rounds are played: a played game is marked,
  with the time until the next one and, for a game with friends, that joining is still free. Hevalo+ is offered there only
  to an adult who may buy it; anyone under 18 sees only the time.
- **The switch.** Counts live in Redis, one per account, game and day; without Redis nothing is counted, and
  `DAILY_FREE_PLAY=false` on the server turns the rule off.

## Quiz nights

Şeva Pirsan ("night of questions"). A host (any account) opens a room; players join by code or link. A free host's
room seats 8 players and a member's 50, the host's own seat on top; the server decides this from the host's
membership when the room is made, never from the app (`api/src/mp/games/quiz.ts`). The host's screen shows the
question, its clock, how many have answered and the scores; players pick one of four meanings on their own phones, and
a quicker right answer scores more. The night ends on a podium. There is no chat. A host who is not a member sees one
quiet line that members' rooms seat 50, with a link to read about Hevalo+, and only where Hevalo+ may be offered.

Questions come only from approved Kurdish: the words of published lessons and approved story glossaries, each asked
with its own meaning and three others'; the unused `quiz_questions` table is not read. Playing needs an account, as in
every online game. Placement XP and the podium's Zêr follow the earning table above. Children join by code on their
own routes (`/me/code-games`): a room their family hosts, or anyone's open one once a parent allows it; others in the
room see a child as "Player N" unless they are family. The cover art is deliberately minimal for now.

Later: hosts' own questions (filtered like posts), packs on culture, history and Newroz with native review, and
guests joining with a filtered nickname.

## Offline

Members download a unit's lessons and audio to the phone app, up to 5 units at a time. The size is shown before each
download, and Downloads lists what the phone keeps, the room it takes and a way to remove each unit. A lesson played
with no connection is graded on the phone with the server's own grading and kept in an outbox, which is sent when the
phone is back online and retried with growing waits. The server grades every answer again against the lesson as it was
downloaded and is the only judge (`api/src/offline`): it awards everything an online lesson earns, on the day the
lesson arrives, and a lesson sent twice counts once. A lesson finished more than 14 days before it arrives, or before
its download, is not counted. Downloads are removed at sign-out and once the server says the membership has ended. A
phone past the last known end of Hevalo+ that has not been online since keeps them shut, not removed, because the plan may
have renewed; going online once opens or removes them. Children and teens download only while their family's limits
allow, and their offline minutes count once sent. Non-members see one quiet line under the unit they are in, which opens
Hevalo+. The website has no downloads.

## Culture library

Folk tales read aloud for children, recipes and the history of the dengbêj tradition, written fresh or used with
permission, in every app language with native review of the Kurdish. Every collection is free for everyone.
