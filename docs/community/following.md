# Following, followers and friends

Anyone follows anyone, with one tap and no answer to wait for. Two people who follow each other are friends. A profile
shows three numbers beside the face: posts, followers and following; the last two open the lists of people.

## What each act does

| Act | What is left |
| --- | --- |
| Follow somebody | You follow them; if they follow you already, you are friends |
| Unfollow a friend | They still follow you, and you are no longer friends |
| Remove a follower | They no longer follow you. They are not told |
| Block | Neither follows the other, and neither finds the other. They are not told |

Chats, private groups, each other's days, circles and gardens belong to friends, so they end with the friendship and come
back with it. Following alone brings somebody's public posts and days to Home and nothing private. Home's Following side
holds the posts of everybody the reader follows, friends among them, and their own.

One row in `friendships` holds a pair: `pending` means that only `requested_by` follows, `accepted` that both do. The rules
of where two people stand are in `shared/src/follow.ts`; the acts are in `api/src/friends/service.ts`, and the lists and
their numbers in `api/src/friends/follow-lists.ts`.

## Who sees whom

- The lists are as private as the profile they belong to, and a number counts exactly the people its list shows.
- People under 18, and accounts whose age is not known yet, stand in no list but their own friends'.
- They follow whom they like, but are never told that somebody follows them, so every friendship of theirs is one they
  began. The follower is not told why: they see what they would see with an adult who has not followed back.
- Before they follow somebody, the phone asks once more and says what friends can do.

## New followers

They stand together in one row at the top of Messages and of the friends page until the list has been opened
(`users.followers_seen_at`). There is no push and no notification for each of them.

## Limits

A person follows up to 1,000 others and 200 new ones a day (`shared/src/limits.ts`). How many follow one person has no
limit.
