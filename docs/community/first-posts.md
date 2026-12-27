# A newcomer's first post

The first thing a new member shares is answered by a person. The rules live in `shared/src/first-post.ts`, the server's
part in `api/src/library/first-posts.ts` and `first-post-routes.ts`.

## For readers

For `FIRST_POST_DAYS` (14) days a member's first post says "First post" on the wall, to everyone but its author. On its own page,
where an empty thread would stand, a reader finds three warm words in the Kurdish they are learning, each with its
meaning. A tap sends the word as an ordinary comment. The offer goes once the reader has commented, once
`FIRST_POST_ANSWERS` (3) people have, or where the reader may not comment. Nobody is counted, thanked or named for it.

## For staff

A first post that nobody has answered for `FIRST_POST_QUIET_HOURS` (6) hours waits in the console under "First posts". Whoever
holds "Welcome newcomers" (`people.welcome`: administrators, moderators and support) answers it as themselves, under
their own name; there is no ready-made or automatic answer. The posts of under-18s are never listed, since only
their friends read them.

## Nobody has to prove they are Kurdish

Before a comment or a group message that tells somebody they are not Kurdish, or mocks how they speak it, is sent, the
phone asks once: "Nobody here has to prove they are Kurdish", with "Change it" and "Send anyway"
(`shared/src/no-proof.ts`, in every app language). Nothing is refused, kept or reported, and chats between friends are
left alone. Hateful words are the word filter's (see [library-moderation.md](library-moderation.md)).
