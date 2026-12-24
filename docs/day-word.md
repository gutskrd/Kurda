# The day's word

Every day everyone meets the same Kurdish word, on one card on Home (and on the children's home). The thing, its name
and its meaning stand there at a glance; the learner hears the word, and may go and find the thing in their own day. It
is what the app is built around: one word a day, heard, found, and seen in the days of friends.

The rules live in `shared/src/day-word.ts`, the colours of the cards in `shared/src/art/day-card.ts`; the server's part
is `api/src/dictionary/day-words.ts`, the phone's is `mobile/src/dayword/`.

## A day

1. On some days an earlier word asks first, on the same card: its name, and three things to choose from. A right answer
   lets it rest longer (1, 3, 7, 16, 35, then 80 days); after another answer it comes back the next day, and the right
   thing simply shows itself. Today's word then takes its place. At most one word asks a day, and never the day's own.
2. Today's word needs nothing opened. Its speaker says it in the learner's own Kurdish; a tap on the thing also opens it
   large, with both Kurdishes. Someone who reads the app in Kurdish sees the other Kurdish's word as its meaning.
3. "Take a photo" opens the camera with the word already on the picture. Friends who found it today stand beside the word.
4. Once it has stood on the card the word is met, and joins "My words": a card in its own colour for each.

A missed day costs nothing: there is no chain of days, no count others see, no reward and no push. Nothing is locked
until something is posted. A word is met on the phone's own day, also without a connection, and handed in for up to
`DAY_WORD_LATE_DAYS` days afterwards.

## Which words

`dayWord(day)` picks from `DAY_WORDS` by the date alone, so the server, both apps and a phone without a connection all
agree. The dictionary's word of the day is the same word. Every word has a painted picture and a name in both Kurdishes,
and there are enough of them that none comes back for half a year.

People photograph these things, teenagers too, so a word may never ask for a picture of a person or of something
private: no parts of the body, nothing worn next to the skin, no bed or bathroom, no home from the street, no
school, letters, tickets, money or medicine. Nor may it send anyone near something dangerous, such as fire or a wild
animal. A test keeps those words out.

Two days running never bring things of the same kind or cards of the same colour. A word that leaves the list is
skipped where someone had met it, and a day it was found on keeps showing it.

Its sound is a recording from the audio studio, one for each Kurdish: every day word is listed there, so a voice can
record the ones still missing. Where there is no recording there is no speaker; no machine reads the word out.

## Who may do what

| | The word, its sound, My words | Take a photo |
|---|---|---|
| Members of 13 and over | yes | yes, seen by whoever may see their day |
| Guests | yes | after making an account |
| Children | yes | no camera |
| Where posting is closed (by country, a parent or a held account) | yes | no |

## What is kept

`user_day_words` holds, per person, each word met, the day it was met, how many times it was known and when it last
asked. It is in the person's export and goes when the account goes.
