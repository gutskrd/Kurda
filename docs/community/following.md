# Following, followers and friends

Anyone follows anyone, with one tap and no answer to wait for, unless their account is private. Two people who follow each other are friends. A profile
shows three numbers beside the face: posts, followers and following; the last two open the lists of people.

## What each act does

| Act | What is left |
| --- | --- |
| Follow somebody | You follow them; if they follow you already, you are friends |
| Follow a private account | They are asked. You follow them once they say yes |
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
- Search never shows them, not even their exact username, and says so where nobody is found: an adult holds up their friend
  code for the younger one to scan, and two people under 18 share their profiles with each other.
- In a game, friends, family and the people of a private group read each other's names, and so does a whole table of known
  adults. With somebody under 18 there, everybody else is a number, and the lobby says why (`identities` in
  `api/src/play/access.ts`).

## Private accounts

A known adult makes their account private in Settings, Privacy and social (`users.private_account`). From then on:

- Following it is asked for: a row in `follow_requests`, answered on a page of its own. Letting somebody in makes them a
  follower, or a friend where the owner follows them already. This holds for somebody the owner follows too: their account
  stays private until they answer.
- Whoever was turned down is not told and goes on reading "Requested"; asking again within 30 days is taken quietly. A slip
  can be put right within the hour.
- Its posts, days, highlights, lists and the rest of its profile are for its followers. Everybody who may see the profile
  finds its front: name, picture, own words and the three numbers. In lists of posts this is `writtenForSql`
  (`api/src/users/age.ts`).
- Its comments under somebody else's post are read by that post's readers (`commentedForSql`).
- Who follows already stays, and can be removed. Opening the account lets in whoever waits, up to 200 of the latest.
- A request counts among the 1,000 somebody may follow, and a block ends it both ways.

Under 18 only friends see what somebody posts, whatever is stored. Their accounts are stored as private all the same, so one
stays private on the day its owner turns 18, until they open it.

## New followers

They stand together in one row at the top of Messages and of the friends page until the list has been opened
(`users.followers_seen_at`). Who hears of a new follower at once is in `docs/notifications.md`.

## Limits

A person follows up to 1,000 others and 200 new ones a day (`shared/src/limits.ts`). How many follow one person has no
limit.
