# Community Library — written posts, with pictures

A shared library of Kurdish writing that **admins and signed-in users**
publish and **guests read/listen**. A post is kept as a **gotin** (no title), a **çîrok**
(with a title) or a **helbest** (posted as a poem earlier); the phone app neither asks for the kind nor names it, since
[tags](tags.md) say what a post is about. It is words, up to **four
pictures**, its writer's **voice**, or any of them together. Commenting
is #283; moderation/removal is #285.

The rules for what a post may be live in `shared/src/post-composer.ts`, which
the API, the browser and the phone all use: the limits, how the kind is decided,
how characters are counted, the check behind the Post button, and the draft the
composer keeps on the device.

## Model

`library_posts`: `id, author_id, author_role (user|admin), type
(gotin|story|poem), title?, body, audio_media_id?, language, status
(draft|published|removed), is_meme, source_credit?, view_count, comment_count,
created_at, updated_at, published_at, reply_rule (anyone|friends|author),
quote_of?, tags`.

`library_post_media`: `post_id, position (0–3), media_key, alt_text?, width,
height, created_at` — one row per picture, in order. A media key belongs to one
post at most.

- Title: required for a story or a poem (the database holds to this too); a
  gotin may have none.
- Body: may be empty (`''`) only when the post has a picture or a voice.
- **Voice** (`shared/src/post-voice.ts`): one recording a post, made in the app, at most five minutes. The phone sends it
  to `POST /media/voice?bars=…` with how loud it was along the way as forty digits, which is what its look moves by; the server
  measures its length itself. Answers carry `voice: { url, ms, bars }`, with `url: null` while a person has yet to listen
  to it, which only its writer is told. On the phone it starts by itself, quietly where the phone is on silent, once its post
  stands on the screen, and falls silent as that is turned away or left; the posts beside it have theirs fetched already. It
  plays on while the post's own pages are turned, and from the same second when the post is opened from Home or left again.
  Turned off on one post it stays off on the next ones until one is turned on. Under the friends' days, in lists, with a
  screen reader and where Settings, Sounds has it off it waits to be pressed (`mobile/src/feed/voice/usePostVoice.ts`). On a post made together each may have one
  (joint-posts.md).
- `is_meme`: marks a post with pictures for the Memes filter; a post without
  pictures cannot be one.
- `source_credit`: an optional "Source / credit" line shown under the post.
- `reply_rule`: who may reply to the post and quote it — anyone, the author's
  friends, or only the author (who always may). The author can change it later.
- `tags`: what the post is about, at most three of the list in
  `shared/src/post-tags.ts` ("Tags" below).
- `quote_of`: the published post this one quotes; set to null if that post is
  deleted outright, and shown as gone while it is removed or hidden from a reader.

`post_polls`: `post_id, choices (2–4), ends_at, created_at` — a post's poll. Its
question is the post's words, it cannot sit beside pictures, and it cannot be
edited once posted. It is open 1, 3 or 7 days; a poll saved in a draft starts its
time when the draft is published.

`post_poll_votes`: `post_id, user_id, choice, created_at` — one vote per person,
never changed. The author cannot vote.

Text is control-char-stripped on input (#108) with **newlines/tabs preserved**
so poem line breaks survive; web/admin surfaces `escapeHtml` on render.

### Limits (counted trimmed, the way the composer's counter counts)

| Field | Limit |
| --- | --- |
| title | 200 |
| body | 50,000, with or without pictures |
| alt text (each picture) | 1,000 |
| source / credit | 200 |
| pictures | 4 |

## Pictures

1. Upload each picture with `POST /images/upload` (raw bytes). The answer is
   `{ imageMediaId, url, width, height }`. A picture somebody else made is
   credited in the post's source.
2. Name the uploads on the post as `media: [{ mediaKey, altText? }]`.

A post may use a picture only if **its author uploaded it**, it is a picture
upload, the **scan cleared it**, and **no post uses it yet** (`media/postMedia.ts`).
The upload stays unconfirmed until a post claims it, in the same transaction
that saves the post; an upload nobody posts is deleted by the orphan sweep after
a day. One upload is one post's: an upload already on a post is refused as in
use. Uploading the same file again gives back the same upload while it is
unposted, and a new upload once it is on a post — so a picture can go on a new
post after its first post was deleted (the removed post keeps its own file).

### Paper

A post's words stand on a sheet of paper its writer chose, kept in `decor.paper` as `{ style, tone, ink, feel?, edge?, font?, text? }`
(`shared/src/letter-paper.ts`, the same sheets as letters; see stickers.md). `style` is what is ruled or printed on it (plain, lined,
margin, grid, dotted, kilim, mountains, pomegranate, tulips), `tone` its colour, `feel` what the
paper is made of, `edge` how it is cut or torn, `ink` and `font` the writing, and `text`
the size it was set in. `READY_PAPERS` in `shared/src/post-paper.ts` are the sheets offered in one tap, and a post
without a paper gets one of them by its id, the same everywhere. `shared/src/art/paper-page.ts` draws a page at any size:
the whole screen on Home, a tile with a turned-up corner on a profile. Home and the tiles set the words afresh, as large
as they fit; a sheet with a drawing, a note or a sticker on it is shown as it was written, so nothing moves off the words, and
whole where they go down the sheet.

**The typewriter.** On the typewriter's paper (`font: 'typewriter'`) the words are typed: one size however long the text is
(`TYPED_TEXT`), wide margins, uneven ink and letters that differ a little each time. The typeface is made by
`scripts/writing-face/make.py` from an open one, with other casts of its most used letters under private codes;
`mobile/src/writing/typed.ts` picks the cast and the ink of every letter from the words themselves, so a text looks the same each
time it is read. Only what is drawn uses those codes: the post keeps its plain words, and screen readers and copying get them. In the
composer the paper rolls up behind the machine, which stays where it is, the room round it is dark (`TypeRoom`), and its lamp is turned
on and off with a hold on the machine or with the switch (`RoomLight.tsx`: the light lies on the paper under the ink, the dark over
everything). Its keys, space bar and carriage return are heard as recordings of real machines (`mobile/scripts/typewriter`). Somebody
who has not chosen a paper yet starts on this one.

### Pages

A text may go over several pages, turned like a book's: 10, or 30 with Hevalo+ (`shared/src/post-pages.ts`). Its words
stay one `body` with a form feed (`\f`) between two pages, so search, the word filter, mentions and the character count
read all of them; `inOneRun` gives the words without the breaks. The paper is one for the whole post. What is drawn, noted
and stuck on the first page stands in the decor as ever, and on the later ones in `decor.pages`, each with its own size of
writing ([drawing.md](drawing.md)). The limits on lines, points and bytes count over all pages together, at most ten of them may be drawn on, and the
picture check sees them laid out as one picture.

Cards and tiles show the first page with the mark a slideshow has, from `library_posts.pages`; Home and the phone's post
page turn them, the website shows them one under another. A post with a quote has one page (`TOO_MANY_PAGES` otherwise).

#### Pages of several kinds

A page may be writing, a photo with its own words, or the post's poll. A page names what it holds: `picture` is the place
of its photo among the post's pictures, `poll: true` that the poll is asked there. The first page says so in the decor
itself, the later ones in `decor.pages` (`PageHold` in `shared/src/letter-paper.ts`). Every picture then stands on exactly
one page, in order, and the poll on exactly one other (`checkMixedPages`); a photo's page has stickers but no drawing. A
reader who may not see a picture is sent the pages without it (`pagesWith`): its page keeps its words, and without any it
goes. Nothing is stored for a post of one kind, so an album of pictures over one caption, a text and a poll stay as they are.

In the composer a new page starts as what the last one is, and while nothing is on it a row over the foot turns it into a
photo, words or the poll (`mobile/src/composer/PageKinds.tsx`). A photo is taken, chosen, or made with both cameras on
the day's own screen (`mobile/src/roj/RojMakeScreen.tsx`, `forPage`). Pictures added to a few words stay an album with one
caption; once a poll, a drawing or a second page joins them, each picture gets a page of its own (`usePostPaper.ts`). When
only pictures are left again, with words on the first at most, they go back to being an album. The website shows such a
post and leaves editing it to the app.

### Tags

A post can carry up to three tags. They come from one fixed list, each with its own picture and a word in every
language: a tag finds posts in all of them, nobody has to read or spell it, and there is nothing in it to screen. A tag
the server does not know is dropped, not refused, so an older server and a newer app get along.

In the phone app the Tags button at the end of the composer's tools opens the list. A tapped tag flies into the field
over it and back again; with three chosen, a fourth makes those shake. Home shows them under the byline and a post's own
page under the post, and a tap on one opens Community narrowed to it. A post written as a poem is found under Poems without the tag.

**Meet-up** asks people to meet, so it belongs to known adults alone (`api/src/library/meetups.ts`). Nobody else is
offered it, and a post that carries it is not listed, opened, answered, quoted, reacted to or given a gift by them. Its
writer always sees it, and so does a visitor without an account who opens its link. While it is chosen, and on the post's
own page, one line says how to meet safely.

### Turning a page

On an iPhone the pages of a post, written or pictured, turn like paper (`mobile/src/theme/PageTurner.tsx`): the sheet curls
up under the finger with the next one lying under it, can be held, pulled back or flicked, and is mirrored where one reads
from right to left. The phone's own scroller still carries the finger, so a turn takes as long as a slide did. The sheet in
the air is drawn from a picture of the page, taken on the phone while everything lies still; it is never sent or kept. A
page slides instead with Reduce Motion on, in lists such as Saved, where no picture was taken in time, when it is more than
four times as long as it is wide, and on Android, whose photos cannot be drawn into such a picture. My day does not turn:
it moves on by itself and with one tap.

### Two sides

A post with pictures may carry `decor.sides: { front: 'picture' | 'words' }`: its words become a page of its paper, and
`front` is the side the writer made large. Everyone who looks may turn them round with a tap, which is theirs alone and
never saved. A post left without a picture loses its sides. The phone draws both with `mobile/src/sides`, as it does a
day's two pictures; the website and older apps show the picture with the words under it.

## API

| Method | Route | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/library/posts` | user | `{ type?, title?, body?, media?, meme?, sourceCredit?, audioMediaId?, language?, publish?, poll?: { choices, days? }, replyRule?, quoteOf?, tags? }`; rate-limited |
| GET | `/library/posts` | public | browse published; `?type=gotin\|story\|poem&language=&authorId=&sort=newest\|popular&limit=&offset=` |
| GET | `/library/posts/:id` | public | read one + increment views |
| PATCH | `/library/posts/:id` | author/admin | change `type`, `title` (`null` clears a gotin's), `body`, `media`, `meme`, `sourceCredit` (`null` clears), `audioMediaId`, `language`, `replyRule`, `tags` (replaces the whole list) |
| POST | `/library/posts/:id/poll/vote` | user | `{ choice }` → `{ poll }`; 404 `NOT_FOUND`, 403 `OWN_POLL`, 409 `POLL_ENDED` or `ALREADY_VOTED`, 422 `INVALID_CHOICE` |
| POST | `/library/posts/:id/unpublish` | author/admin | → draft (hidden from browse) |
| POST | `/library/posts/:id/publish` | author/admin | draft → published |
| DELETE | `/library/posts/:id` | author/admin | **soft** remove (retained for moderation #285, pictures too) |
| GET | `/me/library/drafts` | user | your own server drafts, most recently edited first (`?limit&offset`) |

- **Kind**: a `type` sent wins; without one, a title makes a story and no title
  a gotin. A helbest is only ever chosen.
- **Edits**: `media` replaces the whole list in the order given. A key already
  on the post stays; a new one must be an unused upload of the **post's
  author** (an admin cannot put their own upload on somebody's post); a key
  left out is let go to the orphan sweep (its owner can post it again within the
  day) — unless a moderator still has to see it: on a post with an open report
  or an unresolved case, or flagged by its scan, it is kept, as a removed
  post's pictures are. A picture a report's evidence holds is not deleted by
  the sweep either, until the evidence's retention ends, even after an edit
  lets it go. An edit is checked as the post it would leave, so it can be
  refused for the same reasons a new post can.
- **Answers**: every post carries `media: [{ mediaKey, url, altText, width,
  height }]`, `meme`, `sourceCredit` and `audioUrl`, beside the fields it always
  had, and, for the reader asking (`library/answers.ts`): `replyRule`,
  `canReply`, `poll` and `quoted`. A poll's counts per choice are `null` until the
  reader votes, the poll closes, or the reader is its author; the number of
  voters is always sent. `quoted` is a small card of the quoted post, or
  `{ gone: true, id }`. Wall items carry the same four fields.
- **Drafts**: the new composer keeps drafts on the device. The server's
  `draft` status stays for the apps installed before it, and
  `GET /me/library/drafts` is how a draft one of them saved is found, finished
  and published. A draft is not gated when it is saved (it reaches nobody);
  instead a person keeps at most 20 unfinished ones (`MAX_OPEN_DRAFTS`).
- **Guests cannot author** (401); reads need no auth.
- **Ownership**: only the author or an admin may edit/unpublish/remove (others 403).
- Removed posts are hidden from lists and unreadable but retained.

### Refusals

| Status | Code | When |
| --- | --- | --- |
| 422 | `EMPTY_POST` | no words and no pictures |
| 422 | `TITLE_REQUIRED` | a story or a poem without a title |
| 422 | `TOO_LONG` | a field over its limit; with `field` and `max` |
| 422 | `TOO_MANY_PICTURES` | more than four; with `max` |
| 422 | `TOO_MANY_PAGES` | more pages than its writer may write, or more than one beside pictures, a poll or a quote; with `max` |
| 422 | `MEME_NEEDS_PICTURE` | `meme` on a post with no pictures |
| 422 | `INVALID_MEDIA` | not the author's own cleared picture upload, or one moderation took off the bucket; with `mediaKey` |
| 422 | `MEDIA_IN_USE` | already on a post, or twice in this one; with `mediaKey` |
| 422 | `INVALID_AUDIO` | the narration is not a confirmed audio upload, or moderation took it down |
| 422 | `POLL_NEEDS_QUESTION` | a poll with no words to ask it |
| 422 | `POLL_WITH_PICTURES` | a poll beside pictures |
| 422 | `POLL_INVALID` | fewer than two or more than four choices, an empty, repeated or over-long one, or a length other than 1, 3 or 7 days; with `problem` |
| 422 | `QUOTE_NOT_FOUND` | the quoted post is not published or not visible to the writer |
| 422 | `QUOTE_NOT_ALLOWED` | the quoted post's author keeps quoting to fewer people (also when a drafted quote is published) |
| 429 | `TRUST_VELOCITY` | posting faster than the account's trust level allows |
| 429 | `DRAFT_LIMIT` | saving a draft with 20 unfinished ones already |
| 403 | `AUTO_MODERATED` | the account was just restricted for spam |
| 403 | `MUTED` | a post mute (posting, editing, publishing), or a feature limit when the post or the edit adds pictures or a voice note, or a draft carrying them is published; `details: { scope, until }` |

An invalid edit answers 422 with its reason (it used to answer 403 "not your
post"). Nothing of a refused post is kept, and none of its pictures are claimed.

## Reactions

A reader answers a post with one of the six reactions of a friend's day (`ROJ_REACTIONS`), made with their own face or
sent as the emoji alone, or with a face taken on the spot (`shared/src/post-reactions.ts`). It lives on the row a like
always was (`post_engagements`, kind `like`, with `reaction` and `face_id`), one per reader and post: a like from before,
or from the website, reads as 😍, and everything that counted likes counts reactions.

| Method | Path | Notes |
| --- | --- | --- |
| PUT | `/posts/:type/:id/reaction` | `{ emoji, pictureKey?, plain? }`; `emoji: null` takes it off, which is always allowed |
| GET | `/posts/:type/:id/reactions` | how often each was given, and the people the reader is told about, newest first |
| DELETE | `/posts/:type/:id/reactions/:userId` | the writer takes somebody's reaction off their post |

**Who sees a face.** Anybody may read a post, so a face on one is shown only to its owner's friends, and to the post's
writer when both are known to be adults. Everybody else gets the emoji and the number, on the post and in the list
behind it (`namedReactorSql`, `api/src/social/post-reactions.ts`). The camera says so before the picture is taken.

In a post's comments a gift for its writer stands beside the box to answer in. Before somebody's first gift on a post one
page says, in pictures and a few words, what it is for, who sees it, how it is paid, and that the writer gets the gift
and no money. Somebody not known to be an adult reads that only friends see their name, as `giftSenderShownSql` has it.

Beside a post on Home and in Community the phone app keeps what is done most: reaction, comment and share. The "⋯" under
them opens the round menu (below), which holds those three with save, gift, repost and the rest. In a list, where there is
a row's width for them, all six stand under the post and "⋯" opens the sheet at once: turning down, reporting, muting and
blocking, and for the writer editing and deleting. The app does not quote; the website and older apps still do, and those
posts are shown as they were.

**Reposts** (`POST /posts/:type/:id/repost`, `{ on }`). One tap passes a post on to one's friends, on whose Home it then
stands with the reposter's face and name over it, and lists it on one's own profile under Reposts, a section its owner
can hide. Nobody but the reposter's friends is told on Home who it was, and a repost opens nothing: a post only its
writer's friends may read stays theirs. In the phone app one's own posts cannot be reposted.

## The round menu

In the phone app a finger held on a post, on Home, on its page, in a list or in Community, opens a wheel of petals
under it (`mobile/src/feed/PostWheel.tsx`; the wheel itself is `mobile/src/theme/Wheel.tsx` and knows nothing of posts).
It is one round plate of glass the post shows through (`mobile/src/theme/WheelPlate.tsx`), on which one green light goes
with the finger from petal to petal, red where something is taken away or reported. What the finger is on is named over
the plate, where no hand lies.
Without lifting, the finger slides onto a petal and lets go to choose it; lifted before it has moved, it leaves the wheel
open to be tapped, as the "⋯" beside a post does. The round middle, Android's Back and a tap beside the wheel lead out.

| Ring | Clockwise from the top (the other way round in a right-to-left language) |
| --- | --- |
| Somebody else's post | React ›, Comment, Share ›, Repost, Gift, More, Not for me ›, Save |
| One's own | React ›, Comment, Share ›, Edit, Delete, More, Save |
| React | the reader's six faces and "now" |
| Share | the seven people and groups written with last, More (the share sheet) |
| Not for me | Mute, Report, See less, Not interested; away from a wall, Report alone stands in its place |

- A petal with "›" opens its ring in the first one's place, when the finger rests on it or lifts there. The middle then
  leads back.
- Straight up and on past the rim is the shortest way of all: a 😍 stands waiting there over React, and a finger that
  comes to it gives it at once, as two taps on the post do, without lifting. It is there until the post has a reaction of
  the reader's, so it never takes one away or changes it.
- Clear view stands behind More on Home, and is not offered to a screen reader. It shows the post with nothing over it
  (`mobile/src/feed/page/ClearView.tsx`): two fingers going apart on the post open it too, and a tap, two fingers coming
  together or a swipe up or down bring everything back. Its pages are still turned there, and its voice plays on.
- The wheel adds nothing else of its own: every other petal does what a button beside the post or the "⋯" does, by the same code, so
  whoever cannot hold a finger still, or uses a screen reader, misses nothing. Blocking, taking one's name out, the link
  and other apps stay behind More, which is the "⋯".
- Petals keep their places, since the hand learns them; what a post does not offer is left out. A ring has at most eight,
  as many as a hand tells apart by direction alone. The hand comes from below and hides the foot of the ring, so what is
  done most stands round the top.
- The words are sized for the whole ring at once (`mobile/src/theme/wheelWords.ts`), and a test holds every language to
  its petals on narrow phones and with large text.

## Screening

Every way words or pictures reach readers goes through one gate
(`trust/post-gate.ts`): a new post, a draft published, an edit that adds words
or pictures to a published post, a picture post and its caption. The gate is
the per-level velocity cap (#295), the duplicate/burst spam check on the new
words (title, text, alt texts, credit and poll choices — only what an edit changed), and the
AI screening (#293) after the post lands, which flags for the review queue and
never blocks. A draft is counted when it is published, not when it is saved; a
post refused for its shape or its pictures is refused before it counts.

The gate is for people posting. Staff (admin roles) editing somebody else's
post or caption are not: nothing is counted against them or remembered as their
words, and their edit is not flagged under the author's name. Staff publishing
somebody's draft put the author's words up, so those are screened as the
author's, and counted against nobody.

## Reports

A report on a written post freezes it as the reporter saw it: the words, the
title and credit, its poll's choices, the post it quotes, and the pictures in
order with their alt text (`moderation/evidence.ts`). Those pictures are kept from every cleanup while
the evidence is, so editing them off or deleting the post takes nothing from
the case. Moderation taking a picture down removes every post it is on,
written or picture post, and every other upload of the same bytes
(`moderation/content-removal.ts`).

## On the wall (`GET /feed`)

A written post is a card with `targetType: 'library'` and `href:
/app/library/:id`, pictures or not, so the apps installed before pictures still
open it. Each card carries `images: [{ url, alt, width, height }]` (in order, at
most four), `imageAlt` (the first picture's alt text) and `meme`; `imageUrl` is
the first picture, which is where those older apps already look for one. An old
picture post carries its one picture in `images` too, with no alt text or size.
`kind` is the post's type (`gotin`, `story`, `poem`) or an old picture post's
category (`image`, `meme`).

The halves go by what a post has:

| Filter | Shows |
| --- | --- |
| `section=gotin` (Sayings `gotin`, Stories `cirok`, Poems `helbest`) | written posts with words that are not memes |
| `section=dimen` | every post with pictures, old picture posts included |
| `kind=wene` (Photos) | written posts with pictures not marked as memes, old picture posts of category `image` |
| `kind=mim` (Memes) | written posts marked as memes, old memes |

A photo with a paragraph under it is in both halves, and once on the full wall.

### Paging and order

The apps ask for 8 posts first and 10 at a time after that (`FEED_FIRST_PAGE`,
`FEED_NEXT_PAGE` in `shared/src/feed-sort.ts`), two screens before the reader
reaches the end. Each page carries `next`, an opaque cursor for the page after
it (null at the end); a cursor from one order is refused with `BAD_CURSOR` in
another. Newest and oldest page by exact time and id, so a post written while
someone reads never pushes a post they saw onto the next page. Older apps still
send `offset` and get the same posts as before.

`sort` is `foryou` (the apps' default for a known adult and a signed-out
visitor), `newest` (their default for everyone else), `oldest`, `popular` or
`discussed`; a request without it reads newest first, as it always did.

For you (`api/src/feed/forYou.ts`) ranks the posts of the last 7 days, at most
400, and then carries on with everything older, newest first. A post's score is

    (1 + reactions and reposts + 2 × comments) ^ 0.75
      × 2 for the reader's own posts and their friends'
      × 1.25 for an author who joined in the last 14 days
      ÷ (hours since posting + 2) ^ 1.2

The same author never appears twice in a row. The page where the 7 days end
carries `olderFrom`, the index of its first older post, and the apps draw a
"You're all caught up" line above it. A For you walk is scored as of the time
it started, so reactions given while someone scrolls do not reshuffle the pages
still to come; the apps also skip a post they already show.

Only open signals count: reactions, reposts, comments, friendships and time.
Nothing about what someone looked at or for how long, and gifts bought with
money never lift a post. It runs in Postgres on the wall's existing indexes,
with no outside service. Newest first is one tap away in the sort menu.

A reader not known to be an adult opens on newest first instead, and For you is
theirs to choose. Their newest-first pages carry `olderFrom` too, where the
last 7 days end, so the apps can stop their wall there for a rest.

## Home as pages (`GET /home`)

The phone's Home shows the same posts one to a screen. `GET /home?scope=all|following`
(`friends`, from apps installed before, means `following`) takes the wall's `section`, `kind`, `sort` and `period`, keeps every rule of the
wall about whose posts a reader may see, and answers pages
(`shared/src/home-feed.ts`): a post as `GET /feed` sends it with its words
(`words`, up to 700 characters with their line breaks), a proverb or riddle in
the reader's own written form after every 8 posts (every 5 when fewer than 10
are left), and a place to rest after 30 posts, or after 20 for anyone not known
to be an adult. The first answer holds 6 pages and the others 12. `GET /feed`
stays as it is for the website and older apps.

A signed-in reader is shown each post once. The phone tells which posts it
showed (`POST /home/seen`, up to 50 at a time), and they do not come again.
When nothing is left Home says so and ends. A visitor has no such record and
reads the wall newest first; an adult who picks another order in the menu gets
the wall's own pages, seen posts included.

**A known adult's order** (`api/src/feed/homeOrder.ts`) is chosen among the
newest 400 unseen posts of the last 14 days. A post's score is

    how well it was met × 0.5 ^ (hours ÷ half-life) × closeness × 1.25 for an author's first 14 days

- How well it was met: points per adult who saw it, against what is normal for
  a post with or without pictures, held between 0.4 and 2.5. Each person counts
  once per act: reaction 1, save 2, repost 2, commenting 2, a person the author
  answered 1, a poll vote ½, "not interested" −1, a report −8 (none if a
  moderator found nothing wrong). Once at least four people, and a tenth of
  those who saw it, turned a post down, each "not interested" counts four times.
  Only adults' acts and views count.
- The half-life is 48 hours below 50 posts a day, 24 up to 1,000, then 12.
- Closeness: 2 for friends, 1.6 for a post a friend reposted, 1.3 for someone in the same learning circle.

The pages are then set one after another: a friend's post first, nobody twice
in 8 pages while there is anyone else, never three of a kind in a row, and
three to six friends' posts in ten, reposted ones among them. Whoever reposted
a post counts as standing on its page too. The fifth place of every ten goes to the
new post furthest from the first views every post is owed: a tenth of a day's
adult readers, 25 at most, twice that for a member's first three posts.

**Days between the posts** (`api/src/feed/dayOrder.ts`, `dayPlan.ts`). On a known adult's For You, in its own order and with nothing
narrowed, somebody's day comes by after the third post and after every eight from then, where the phone says it can show one
(`days=1`). Only days shared with everyone come, of people the reader does not follow (the row of faces above Home has the
others) and who are neither muted, turned down nor across a block. One that was opened, or has stood on the screen for a
moment, does not come again. A day's score is

    how well it was met × 0.5 ^ (hours ÷ 8) × 1.25 for an author's first 14 days × closeness × a little chance

- How well it was met: reaction 1 (😍 1½), passed on in a chat 2, a report −8, per adult who saw it, against what is normal for a
  video or for a still day. A video also gets ½ for each who saw its end, more for a long one, whose end fewer people see, and
  loses ½ for each who left within two seconds.
- Closeness: 1.5 where the reader reacted to that person's days before, 1.3 for someone in the same learning circle, 1.15 for the
  same written form of Kurdish.
- Every third place goes to the day furthest from its first 30 viewers. Nobody comes twice in one visit, and never three of a
  kind in a row. Once three people, and more than three in a hundred of those who saw it, reported one, it comes no more.

Everybody's days and their numbers are read once a minute for all readers together; what is each reader's own is asked of the
best 150 of them and the 60 that need viewers most.

**What friends reposted** in the last 14 days comes to Home for every reader, on both of its sides and however old the
post is, as if it were posted when it was last reposted. A post the reader has seen does not come back, and none is
shown twice. Each friend brings their latest 20 at most; none come from somebody the reader muted or wants less from, or
who has a block with the post's writer. The card carries `repostedBy`: up to three of those friends, the latest first,
and how many there are.

**What a reader turned down** (`api/src/feed/quiet.ts`) shapes their own pages
alone, and its author is never told:

- "Not interested" takes that post away. For a known adult it also leaves out a
  share of what is like it: one mark lets through about six in ten of that
  person's posts and nine in ten of that kind of post, more marks fewer, but
  never under 15 in a hundred. A friend's posts are touched half as much, and a
  mark fades by half every 30 days. Somebody who is no friend also rests for a
  day after a mark.
- "Less from" (`PUT` and `DELETE /me/less-from/:userId`) lets none of a person's
  posts through for 14 days and about one in seven after that, on every wall.
- A mute (`/me/mutes/:userId`) lets none through.

Posts are left out by a share, not by a lower score: where little is posted, a
low score still reaches the page. Which ones is fixed by the reader and the post
together, so a page read again shows the same. `GET /me/quieted` lists everybody
muted or wanted less of, for the settings page where either is undone.

**Anyone not known to be an adult** reads the newest unseen posts first. Nothing
is scored for them, their acts and views count in nobody's order, and "Not
interested" takes away only the post it is said of.

**Tags** move a known adult's pages a little. "Not interested" also counts against the post's tags, and reacting to,
commenting on, saving or reposting other people's posts counts for theirs: a post with a tag one often does that with
stands a little higher, never by more than 30 in a hundred (`taste` in `api/src/feed/homeOrder.ts`).

Only what people did openly, how many adults a post was shown to and which
posts a reader was already shown are used. How long anyone looked, or what they
passed over, is never recorded, and gifts bought with money never lift a post.

What a reader was shown is one row a day (`home_seen`), deleted after 30 days
(`gdpr/retention.ts`), in their data export and gone with their account. A post
shown on Home counts as one view, and opening it afterwards as the same one.
`library_posts.seen_by_adults` and `image_posts.seen_by_adults` hold the count
of adults, without who they were.

The cursor carries the rest of the reader's order, so reactions and new posts do
not move the pages still to come, and no session is kept on the server. Every
post is checked against the wall's rules again when its page is read. The
request log leaves cursors out (`observability/redact.ts`).
