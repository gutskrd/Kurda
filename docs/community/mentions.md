# Mentions

An “@name” in a bio, a post, a comment or a chat stands out in green, and a tap on it opens that person. It does so only
where the person can be mentioned by whoever wrote it; every other “@name” stays plain text.

## Who can be mentioned

| Their setting (`users.mention_rule`) | By whom |
| --- | --- |
| Everyone (the default) | Friends, anyone in the same chat or group, and any known adult |
| Friends | Friends |
| Nobody | Nobody |

Somebody under 18, or whose age is not on record, counts as “Friends” at most: an adult they do not know can neither
mention them nor find them by typing an “@”. A profile that nobody may see, a block and a closed account end mentions too.

The rule is asked again each time a text is read. Changing the setting, blocking somebody or ending a friendship therefore
turns the names already written back into plain text, and changing it back brings them back.

## What is kept

One row in `mentions` for each person a text calls, with the place it stands in. The person is kept, not the name: when
somebody changes their username, old texts do not lead to whoever takes it next. A text keeps at most ten
(`shared/src/mentions.ts`).

## Taking your name out

Whoever is mentioned finds “Remove my mention” in the menu of that profile, post or comment, with Undo after it. The word
stays as its writer wrote it and no longer leads anywhere, also after the writer edits the text. A chat message is taken
back by its writer.

## Being told

A mention in a bio, a post or a comment tells the person once, in the “Friends” kind of notice and as a push, as soon as
they can open what it is in: a post whose picture is still being checked tells nobody yet. Nobody is told of somebody
they muted, about one writer more than ten times a day, or by a writer who has reached fifty people that day. A chat
message tells of itself.

## On the phone

Typing an “@” offers people in a row over the keyboard: those in the chat first, then friends, then who you follow, and
from the second letter any adult whose name starts so. A name in your own green bubble is underlined, since green would
not show there; on a post's paper the green is as deep or as light as that paper needs (`mentionInk`). In a small
picture of a post the names stand out, but the picture is pressed as one thing.

Letters, a day's words and the words of games take no mentions. The website shows names as plain text.
