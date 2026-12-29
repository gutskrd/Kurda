# Community

The first of Home's three sides (Community, Following, For You): what everybody shares, two cards side by side, in an order that gives new people a turn.
The rules live in `api/src/feed/communityOrder.ts` and `communityPlan.ts`, the phone's part in
`mobile/src/feed/community`.

## The grid

`GET /home?scope=community` answers posts only, eighteen at a time, and after the last of them one page that says the
reader has seen what there is. The first answer also names the kinds there are enough of; the row over the grid offers
those, everything, and the newest first. After the kinds come the tags at least six posts carry, each with its picture.
A reader who came from a tag finds it chosen and in sight.

A card is a post's first picture or its words on their paper. A mark in its corner says there are several pictures, the
other of two sides stands small in the same place, and a poll shows its answers. How many people reacted is shown from
three up; whose faces they are is not. Pictures here are the small copies ([image-posts.md](image-posts.md)); the whole
one is fetched when its post is opened.

A known grown-up's grid is ordered: how well a post was met lately by grown-ups, drawn anew at each opening so a new one
finds its place, with friends and whoever the reader follows standing back, new members standing forward and nobody shown twice in twelve cards. It
never goes by how long anybody looked, and a paid gift lifts nothing. Everybody else has the newest first.

## Holding a card

A finger held on a card opens the post's round menu under it (`library.md`, "The round menu"). A reaction given there
blooms on the card. After Not interested, See less or Mute the card goes, the cards of its six close up, and a card at the
foot of the screen says what was done, with Undo. The people one sees less of are listed under Settings, where that can be taken back.

## Opening one

A tap opens the post on a page of its own that goes on through the grid in its order. Going back finds the post last
looked at.

## Finding posts

Search looks through posts beside people, words, lessons and games: the first four found stand among everything else as
the same cards, and "See all" gives them the page. A tap opens one, and a swipe goes on through what was found. The name
of a tag leads to the grid narrowed to it.

`GET /home/search?words=` answers pages like the grid's, the newest first, under the same rules about who may see what.
Every word has to be in the post's title or the first thousand letters of what it says; a word of one or two letters has
to stand by itself. The database compares a text without its accents and marks, so "newroz piroz" finds "Newroz pîroz"
and ي finds ی. Each post keeps its compared words (`words_key`), with an index over them, so a search costs one short read
however many posts there are.

What somebody looked for is not kept: the request log leaves the words out, and there is no list of popular searches.
Recent searches stay on the phone. Somebody who types that they may want to hurt themselves is shown where help is, and
those words are neither sent nor remembered (`shared/src/post-search.ts`).
