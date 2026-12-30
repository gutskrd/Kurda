# Review inside every lesson

Every lesson also brings back a few words the learner met before and is due to
recall, so what they learned last week comes back without a separate Review
session. Spaced recall inside the lesson is what moves words into long-term
memory; a review left to its own screen is the part most learners skip.

## What a lesson draws
- **How many:** a quarter of the lesson's own items, at most four
  (`lessonReviewCount` in `shared/src/lesson-review.ts`). A 12-item lesson gets
  three. A short lesson of three or fewer gets none.
- **Which:** the learner's most overdue review items from published lessons of
  the same course, never from the lesson being played, and only types that grade
  well out of context: multiple choice, translate, match pairs, writing. Listening
  stays in its own lesson, and speaking has a place of its own (below).
- **Never:** in the very first lesson, or in a lesson outside a course.
- **Where:** spread evenly through the lesson (`mixReview`), never first or last,
  so the lesson opens on its own new material and ends on it too.

The draw is fixed when the session starts (`lesson_session_reviews`, with its
order) so a resumed lesson shows the same items in the same places.

## How a review item behaves
- It is labelled "From an earlier lesson" on web and phone.
- It is graded and scheduled like any review: a right answer advances its SM-2
  interval, a wrong one lapses it to tomorrow.
- A miss never costs a heart and earns no "miss" line. Forgetting an old word is
  the reason it came back, not a mistake in this lesson.
- It counts in the lesson's score and accuracy (out of the lesson's items plus
  its reviews), and a perfect lesson needs it right too.
- It shows no "new word" chips: the learner met it before.

## A line said from memory
One of those places goes to a spoken line of a finished lesson, when one has
waited long enough: the next day, then a week, then a month after it was last
said well (`SAID_AGAIN_HOURS`). A line that did not go well comes back the next
day. The one said most often comes first, then the one met last.

- **How it is asked:** by its meaning ("Say this in Kurmancî"), with the line and
  its voice hidden. Both come after the learner has said it, to compare, or before
  it for a learner who taps "Show me". The same line is still repeated after its
  speaker the first time, and asked from memory whenever a lesson is done again or
  speaking is practised.
- **Where the meaning comes from:** the course already asks what almost every
  spoken line means, and the right answer is the meaning, so it is translated
  already (`api/src/content/line-meanings.ts`). A line nobody asks about never
  comes back this way.
- **Its score:** the learner alone judges it, so it counts only when it went well.
  An honest "Not yet" costs nothing and brings the line back sooner.
- **Never:** for a learner who has turned speaking off, or for a line their short
  first lesson did not reach.

## Later
The scheduler is stock SM-2 today. A per-learner forgetting model (see
`adaptive-difficulty.md`) can run in shadow beside it first, then decide the
draw once it predicts recall better on real answers.
