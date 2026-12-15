# How hard each exercise is, and how able each learner is

Every graded first answer teaches the app two things: how able this learner is in
this course, and how hard this exercise is. Both are kept as one number each and
nudged after every answer, the way chess ratings move after a game
(`shared/src/difficulty.ts`, stored by `api/src/review/difficulty.ts`).

## The model
- **Chance of a right answer:** `guess + (1 − guess) / (1 + e^(difficulty − ability))`.
  `guess` is one over the number of options for multiple choice and zero for
  anything typed, so a lucky tap on a three-way choice counts for less.
- **After each answer:** both numbers move by the surprise (right minus expected),
  in opposite directions, by a step that shrinks as each has more answers
  (`1 / (1 + 0.05n)`). Early answers move a lot; a well-known item barely moves.
  Both stay within ±4.
- **Starting guesses:** a learner starts at 0. An exercise starts from its
  features (`seedDifficulty`): its kind (a choice is easier than a typed
  answer, a dictation harder still), how it asks (picture easiest, to-Kurdish
  hardest), its length and how far into the course it sits.

## What counts
Only the answers that also feed review scheduling: a first answer in a lesson
(review items mixed in included), a jump test's answers and answers synced from
offline play. A second try, a repeat of the same answer and a self-rated spoken
answer move nothing. Offline answers are rated in exercise order, so two
learners syncing at once never wait on each other.

## What learners see
- **"A hard one":** an exercise at least 20 learners have answered, which this
  learner is less than half likely to get right, is labelled before they answer
  it, on web and phone. A second try or a look back from an earlier lesson keeps
  its own label instead.
- A right first answer to it earns one more line: "That was a hard one, and you
  got it." A miss says nothing extra: the label already said it was hard.

## What authors see
Each exercise card in the admin lesson editor shows how it has gone: "Answered
134 times · 41% right first time · harder than most". The last part ranks it
against the course's other exercises with at least 20 answers; below that it
says there are too few answers to judge. A new draft shows the answers its
published version had, named by version, until its own come in.

## Data
`learner_ability` (one row per learner and course) and `exercise_difficulty`
(one row per exercise). A learner's ability is in their data export and goes
with their account. An exercise's numbers hold no one's identity.

## Later
The same numbers can pick placement and jump-test items near each learner's
level, and order a lesson so most items sit near an 80% chance of success.
