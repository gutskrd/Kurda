# The day's word

Every day everyone meets the same Kurdish word, behind a window on Home (and on the children's home). The learner opens
the window, hears the word, and may go and find the thing in their own day. It is what the app is built around: one
word a day, heard, found, and seen in the days of friends.

The rules live in `shared/src/day-word.ts`, the window and its wall in `shared/src/art/day-window.ts`; the server's part
is `api/src/dictionary/day-words.ts`, the phone's is `mobile/src/dayword/`.

## A day

1. On some days an earlier word asks first: its name, and three open windows to choose from. A right answer lets it rest
   longer (1, 3, 7, 16, 35, then 80 days); after another answer it comes back the next day, and the right window
   simply shows itself. At most one word asks a day, and never the day's own.
2. Today's window is shut until it is tapped. It opens, says the word in the learner's own Kurdish, and shows its meaning.
   Someone who reads the app in Kurdish sees the other Kurdish's word as its meaning.
3. "Take a photo" opens the camera with the word already on the picture. Friends who found it today stand beside the word.
4. The word joins "My words", a wall with one window for each word met.

A missed day costs nothing: there is no chain of days, no count others see, no reward and no push. Nothing is locked
until something is posted. A word is met on the phone's own day, also without a connection, and handed in for up to
`DAY_WORD_LATE_DAYS` days afterwards.

## One source for the word

`dayWord(day)` picks from `DAY_WORDS`, the words that have a painted picture and a name in both Kurdishes, by the date
alone, so the server, both apps and a phone without a connection all agree. The dictionary's word of the day is the same word.

Its sound is a recording from the audio studio, one for each Kurdish: every day word is listed there, so a voice can
record the ones still missing. Where there is no recording there is no speaker; no machine reads the word out.

## Who may do what

| | Window, sound, My words | Take a photo |
|---|---|---|
| Members of 13 and over | yes | yes, seen by friends only |
| Guests | yes | after making an account |
| Children | yes | no camera |
| Where posting is closed (by country, a parent or a held account) | yes | no |

## What is kept

`user_day_words` holds, per person, each word met, the day it was met, how many times it was known and when it last
asked. It is in the person's export and goes when the account goes.
