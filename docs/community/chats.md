# Reactions and answers in chats

Direct chats and group chats share both: the marks and their rules are in `shared/src/chat-reactions.ts`, the quote of an
answer in `shared/src/chat-cards.ts`, and the server's half in `api/src/chat/{reactions,quotes}.ts`, with each chat's own
service deciding who may act.

## On the phone

- Holding a message lifts it over the thread, with the reader's own faces above it and what can be done below: Reply first,
  then copy, favourites, unsend or report.
- Pulling a message to the left answers it too. Pulling to the right is left to the system, which goes back with it.
- The message being answered stands over the text field, and is kept with the draft.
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

## Limits

Reactions in direct chats and groups share one daily limit, as high as the one on posts (`likes_per_day`). There is no push for
a reaction: it shows in an open chat at once, and otherwise when the chat is next opened.
