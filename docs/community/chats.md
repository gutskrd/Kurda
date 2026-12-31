# Reactions, answers, voices and backgrounds in chats

Direct chats and group chats share all of them: the marks and their rules are in `shared/src/chat-reactions.ts`, the quote of an
answer in `shared/src/chat-cards.ts`, and the server's half in `api/src/chat/{reactions,quotes}.ts`, with each chat's own
service deciding who may act.

## On the phone

- Holding a message lifts it over the thread, with the reader's own faces above it and what can be done below: Reply first,
  then copy, favourites, unsend or report.
- Pulling a message to the left answers it too. Pulling to the right is left to the system, which goes back with it.
- The message being answered stands over the text field, and is kept with the draft.
- A message the server was not reached for stays in its chat, also after the app was closed, and goes out by itself once there is a
  connection (`mobile/src/chat/outbox.ts`): never twice, since the chat is read first, and not after a day, when it waits for the
  writer. It is kept on the phone for the account that wrote it and removed at sign-out. Comments do the same
  (`mobile/src/comments/waiting.ts`).
- A tap on a quote goes to the message, through up to twelve older pages, and marks it for a moment.
- A tap on the faces under a message opens who reacted.

The website shows quotes and the emoji, and reacts with the emoji alone.

## Reactions

One a person and message. Nine emoji: the six of a friend's day, made with one's own face or sent plain, and ❤️ 😢 🙏, which
nobody makes a face for. A picture taken on the spot is a reaction of its own (`now`).

| Method | Path | Notes |
| --- | --- | --- |
| PUT | `/chat/:userId/messages/:messageId/reaction` | `{ emoji, pictureKey?, plain? }`; `emoji: null` takes it off |
| GET | `/chat/:userId/messages/:messageId/reactions` | the people the reader is told about, newest first |
| PUT, GET | `/groups/:id/chat/:messageId/reaction(s)` | the same in a group |

**Who sees a face.** Everybody in the chat sees who reacted and with which emoji. The face itself is shown to its owner's
friends, and to the others when both are known to be adults (`faceToSql`). Whoever may not see it gets the emoji, and nothing
at all where there is only a picture. Nobody is shown the reaction of somebody they blocked, or who blocked them. The camera
says who will see it before the picture is taken, the picture is checked like any other, and whoever is shown a face can report
it.

Under a message stand up to three rounds, one a person, and a number for the rest (`messagePile`).

## Answers

A message can carry the id of one it answers (`replyTo` when it is sent). Only a message of the same chat counts: any other
id is left out and the message goes without it. Readers get a small copy of the original: who wrote it, its first 200
characters, or its sticker. Once the original is unsent, removed, or from somebody the reader has blocked, the quote only says
that it is gone.

## Voice messages

Recorded in the phone app, up to five minutes, and listened to there and on the website (`shared/src/chat-voice.ts`,
`api/src/chat/voices.ts`, `mobile/src/chat/voice/`).

- **Speaking.** A tap on the microphone records with nothing held, to be listened to first or sent. Held, it records for as
  long as the finger stays; letting go sends, and sliding it aside throws the voice away. A voice that reached five minutes waits
  to be sent and never goes by itself.
- **Listening.** The next one of the same person that was not heard yet follows by itself. A dot marks those; only the reader's
  own phone knows, and nobody is told.
- **Ninety days.** After them the file is deleted, and the message says that it no longer plays, with one tap to ask for it
  again. The message keeps its length and its bars, so a thread is drawn without fetching anything.
- **Where it lies.** In the private bucket, never at a public address. The phone puts the file there itself with a link signed
  for its type and its size, and by way of the api where that fails. Sending the message reads the file back and refuses one
  that is no recording or too long. Listening takes a link that works for a quarter of an hour, given only to somebody who may
  read the message.
- **In a group** there is a microphone only while everybody in it is a friend of the speaker, or all are known to be adults
  (the same rule as for a face), and the same is asked again of whoever listens.
- **Nobody of the team listens** unless somebody in the conversation reports it. The report keeps the recording for as long as
  its case; anything else about it goes when it is unsent, after its ninety days, and with the account.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/chat/voices` | `{ type, bytes, bars }`: a place for the file, and a link to put it there |
| PUT | `/chat/voices/:id` | the file itself, for a phone that cannot reach the storage |
| POST | `/chat/:userId/messages`, `/groups/:id/chat` | `{ voice: id }` sends it |
| GET | `/chat/:userId/messages/:messageId/voice`, `/groups/:id/chat/:messageId/voice` | the link to listen to it |

At 32 kbit/s a minute is a quarter of a megabyte. A person can send a hundred a day, twenty in the first week of an account.

## Backgrounds

A chat with one person or a group can have a background (`shared/src/chat-backgrounds.ts`, `api/src/chat/backgrounds.ts`,
`mobile/src/chat/ground/`), one at a time and the same for everybody in it: one of the shop's profile backgrounds made as tall
as a phone, a story's cover, or somebody's own photo. An open chat is told of a change and reads it again.

- A Hevalo+ member puts it there, in a chat with a friend or in a group they may write in. Another one takes its place. Each
  person has at most three chats with one of theirs; on a fourth, the app shows the three and moves on by itself once one is
  taken off. A chat that is no longer open to whoever put it there (they left the group, a block, a closed account) shows none
  and does not count.
- It stays when the membership ends. Once taken off, only a member can put one there again.
- In a chat of two either person can take it off; in a group, whoever put it there and the group's owner and admins.
- A photo is uploaded with `POST /images/upload?use=chat` and checked as any picture is; while it waits for a person, only its
  owner sees it. It passes only between people known to be adults: a younger person in the chat sees the plain page, and nobody
  is told so. It can be reported, and one report hides it from the others until somebody has looked. The file goes with the
  background, and with the account.
- The ready-made pictures lie on the website (`/cosmetics/chat/`, small ones to choose from in `small/`), so they cost nothing to
  send and new ones need no app update. `node scripts/generate-chat-grounds.mjs` makes them.

## Limits

Reactions in direct chats and groups share one daily limit, as high as the one on posts (`likes_per_day`). There is no push for
a reaction: it shows in an open chat at once, and otherwise when the chat is next opened.
