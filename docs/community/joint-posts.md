# Posts made together

Two to five friends lay lines, notes, stickers and photos on the same pages at the same time, each may say something on it,
and whoever started it posts it as one post of them all (`shared/src/joint.ts`, `api/src/joint/`). Until then it is a *board*, which only they see.

## How five hands never undo each other

- Every line, note, sticker and photo is a *thing* of its own with an id its phone made up. Only whoever laid it can change
  or take it away; the server refuses anybody else. So going back and forward again walks through one's own things alone,
  and no two people's changes can meet.
- The server keeps a batch of changes in one go and numbers it (`seq`). Each phone takes the batches in that order. When a
  number is missing, or the phone was away, it asks for what changed after the last one it has
  (`GET /joint/:id?since=`, `shared/src/joint-board.ts`). A batch sent twice changes nothing.
- A thing keeps the place it was laid at (`n`), also when it is taken away and put back.
- Photos lie under everything drawn, so nobody's photo covers another's drawing.

What counts goes over HTTP. What only has to be seen now, the line under a pen, a sticker being carried, which page
somebody is on, goes over the live connection and is kept nowhere (`api/src/joint/live.ts`). It is passed on only between
people who are on the board, and only while they may post.

## Who can be on one

Friends of whoever asks, five at most. Everybody on it must be friends with everybody else or a known adult, so somebody
under 18 is only ever among their own friends. No guests, no children's profiles, and a parent's "posts" switch closes it.
A block parts the two everywhere, also in what is already posted; the person who started a board stays on it.

## The page on the phone

`mobile/src/joint/JointPage.tsx` is one sheet that never scrolls, with the pages under it and the tools at its foot. Drawing
uses the same canvas, tools and tray as drawing alone (`mobile/src/draw/`).

- **What one does shows at once** and is sent when it can be (`session.ts`): without a connection one goes on, a small clock
  stands beside the faces, and what was made meanwhile goes out when it is back. What the server refuses disappears again,
  with the reason.
- **Back and forward** (`desk.ts`) walk through one's own steps only, and turn to the page where the change is. A step that
  would take away a page a friend has used since is left out.
- **Where everybody is** (`together.ts`): the faces at the top say who is here and who is ready, the small ones on the page
  strip say on which page, and one beside a pen, a note or a sticker says whose hand it is in. Lines grow and things move as
  the friend's finger does, a little behind it, and stand still where they were put. A face on the page fades once its hand
  rests and is gone a few seconds later, so that it covers nothing.
- **A face for everybody** (`Thrown.tsx`): while a friend is here, the smiley beside the pages opens the six faces; one tapped
  rises over every phone's sheet from the hand of whoever threw it, wearing their picture, and is gone again. It travels with
  the word of where a hand is and is kept nowhere.
- **Something new** goes to the free place nearest to the middle of what is in sight (`places.ts`), so that two people who
  start writing at once don't write over each other.
- **One's own words** are opened by a tap and moved by a drag; a friend's things do not answer to a finger.
- **One recording each** (`MyVoice.tsx`), taken as for any post. It belongs to the person and not to a page
  (`joint_people.voice_key`, `PUT /joint/:id/voice`), so undo leaves it alone and another take stands in for it. It goes up
  as soon as it is taken; one that cannot waits on the phone, also when the page is closed. A small loudspeaker marks the
  face of whoever has spoken, and they are heard from their face in the list of who is here.

"Together" on the "+" screen leads there through `JointStart.tsx`, which shows first what one is asked to, then what is not
finished, then the friends to ask. An invitation opens `JointScreen.tsx`: "No, thanks" takes one off it, closing it leaves
it waiting.

## Posting it

Each says when they are done. Changing something of one's own takes that back; what others add does not, since anybody can
take their part out at any time. It can be posted once everybody who laid or said something is done. Whoever was asked
and never came, or did neither, is not in it. With only one person's things on it, it is an ordinary post of theirs, and
their recording is that post's.

The post belongs to whoever started it (`library_posts.author_id`), with the others in `made_with`. It stands on every
maker's profile and in Following for whoever follows one of them. A reader must be let in by **every** maker
(`api/src/library/readable.ts`), so one private account keeps it private. Nobody changes its pages afterwards.

The board stays beside its post, so that a part can come out later (`DELETE /library/posts/:id/part`), and so that a report
shows who made what. When the last of the others has gone, the board goes and the post is an ordinary one. An open board
nobody touched for 30 days is deleted.

Being asked, a friend's yes or no, and the post going out are each told once, as a push and in the notifications: the request to
whoever is asked, the answer to whoever asked them (`joint_people.asked_by`), the post to everybody in it but its starter. A phone
with that board open shows none of them over it, since the page itself does.

## Reading it

A sheet several people made is always shown whole, as it was laid out: on Home, on its own page, small on a card, on a
profile and in a chat. Photos lie on it as prints with a white edge, under everything drawn, and a tap on one opens it large.
In the place of a writer's face and name stand two faces and "Rojda and Zelal" or "Rojda and 2 more"; a tap on them shows
everybody. Whoever can no longer be shown is named last, as unavailable. Nobody edits such a post: its author may delete it
or change who may reply, and each of the others may take their own part out from the post's menu. The team sees a reported
one maker by maker, each picture with whoever laid it, so that nobody answers for what another drew.

What friends said on it stands over the names on Home as their small faces side by side (`mobile/src/feed/voice/`), or, where
nothing else is on it, as the large picture of whoever speaks with the others under it. They are heard one after another in
the order they came onto it, the starter first, by the same rules as one person's voice, and a tap on a face hears that one. Answers
carry `voices: { by, url, ms, bars }[]` for these and `voice` for an ordinary post.

## Keeping it safe

- Notes go through the chat's word filter and a letter's rules about links and addresses.
- Photos are checked as any upload is. One that waits for a person is shown to the others only when it is cleared.
- The whole drawing and all its words are checked once more when it is posted.
- The first few recordings of a person wait until somebody of the team has listened to them, as on any post; until then only
  they hear it, and a post with one on it waits with it.
- Somebody on a board can report another's part of it (`joint_part`). The team can take that part off and leave the rest.

## What it costs

A drawing hand sends about five small messages a second to four phones at most, and one request about every second. For
1,000 people a month that comes to about a quarter of a dollar in traffic.
