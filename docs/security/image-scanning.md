# The picture check

Every picture someone shares is checked before anyone else can see it: a post's pictures, a Roj's, a face to react to a
friend's Roj or a post with, a profile or group picture, and a drawing on a letter (`PICTURE_SURFACES`,
`shared/src/picture-review.ts`; a Roj's pictures and faces are held to the rules of a post's). Children's profiles cannot
upload pictures at all. This page says what the check does and, as plainly, what it does not.

## What runs

- **The AI check** (`api/src/moderation/vision-scanner.ts`). The picture alone, turned upright and made smaller (768
  pixels on its longest side), goes to an AI vision service working for Hevalo, with a fixed instruction. Nothing about
  the person goes with it: no account, name or words. The service answers, for each category, how sure it is that
  the picture shows it: none, possible, likely or certain. The categories are sexual, suggestive, minor safety (any
  sexualised, nude or partly nude picture of someone who may be under 18), violence, self-harm, hate, drugs and
  shocking.
- **The decision** (`decidePicture`, `api/src/moderation/image-scan.ts`), the same for every picture:

  | Finding | Outcome |
  |---|---|
  | minor safety at possible or above | never shown; kept privately as evidence; an urgent case opens (below) |
  | sexual, violence, self-harm, hate or shocking at likely or certain | refused, with the reason; its owner can ask a person to look; a letter's drawing is held for a person instead |
  | any of those at possible, suggestive at possible, or drugs at likely | held: only its owner sees it ("Being checked") until a person decides |
  | nothing | shown at once |

- **What its owner hears.** A refusal says why at once (`PICTURE_REJECT_REASONS`), that the automatic check decided and can
  be wrong, and offers a person to look; a new profile or group photo says it in a sheet over the page. Only a refusal
  under child safety names no reason, and leads to the rules instead. When a person keeps a refusal, their notice says
  under which rule.
- **Exact copies.** The same bytes as a picture already refused are refused again without a new check (whoever was refused
  them can still ask a person, until one has answered), and the same
  bytes as a picture already cleared are not checked twice (`pictures-service.ts`). This compares Hevalo's own
  pictures with each other only. A face is cut to the middle square of the picture sent before it is checked and stored, so
  a clear one says nothing of the rest: the same file shared as anything else is checked whole.
- **People.** Held pictures, refusals their owners ask about and reported pictures wait on the admin console's
  Picture checks page for a moderator. That page also says what the check did in the last 30 days, and how many refusals
  a person found nothing wrong with: the measure of whether it is too strict. A picture reported by three learners within a day is hidden until one decides.
- **Faces.** While a face is held, refused or taken down, whoever would see it on a Roj or a post gets the emoji alone, and
  of a face taken on the spot nothing: only that the Roj was opened, or one more in the post's number
  (`api/src/roj/access.ts` `reactedJoinSql`).

## When the check cannot answer

Nothing uncertain is ever cleared (`api/src/moderation/image-moderation-service.ts`):

- without the service's key, in production every picture waits for a person, and the server says so in its start-up
  log (`picture-checker.ts`);
- an error, a timeout, a refusal or an answer that does not fit the schema holds the picture for a person;
- past the service's daily limit, every picture waits for a person; one account past its own daily limit, or with five
  pictures already waiting, is asked to wait.

## Child-abuse material

A `minor_safety` finding stores the picture only in private storage with `preserve_evidence` set, opens a priority 0
case and emails every moderation admin (`pictures-service.ts`, `alerts.ts`). Such a picture is decided only from its
case, never from the quick picture review. A moderator who confirms it takes the CSAM action, and the superadmin files
the report by hand: see [csam-reporting.md](csam-reporting.md). Nothing is reported outside Hevalo automatically.
Preserved evidence is deleted 365 days after the decision unless a legal hold is recorded on the case.

## What it does not do

- **No matching against lists of known abuse images.** Hevalo has no access to such a list and compares no picture
  with one. If one is added later, it belongs in this page and in the privacy texts on the day it runs.
- **No face recognition.** Hevalo never works out who is in a picture: a face is checked for the categories above like any
  other picture, and is not measured, compared with other faces or used to tell people apart.
- **No automatic check of recordings.** People listen instead (below).
- **No guarantee.** The AI check can miss things and can be wrong; reports, the hold for anything uncertain and people
  reviewing are what stand behind it.

## Recordings

A voice on a post or a comment (`shared/src/post-voice.ts`) is checked by people, because no service understands Kurdish
well enough to be trusted with it:

- **Somebody's first three** (`VOICES_HEARD_FIRST`) are held like a picture the check was unsure of: only their writer
  hears them until a moderator has listened on the console's Picture checks page. A post with one waits whole; a comment
  with one goes up without it when it has words. Later ones go straight up, and the team's own do not wait.
- **Reports** work as for pictures: three learners within a day hide a recording until a moderator decides, and one taken
  down can be appealed.
- A held or refused recording is moved off the public bucket (`picture-release.ts`), so its old address stops working.
- Its row in `image_scans` has the surface `voice` and `people` as its model.

A voice message in a chat (`docs/community/chats.md`) is private, as its words would be: nobody listens to it first, and one
report lets the team hear it.

## Videos

A video on somebody's day (`docs/community/day-videos.md`) is checked twice over: ten of its pictures go through the AI check
like any picture, and somebody's first three videos wait until a moderator has watched and heard them. The case is the video's;
its first picture follows whatever is decided. Its row in `image_scans` has the surface `video`, and the worst of the ten
pictures counts. Where nothing could be checked, it waits for a person.

## Where it is recorded

Each check is a row in `image_scans` with the findings, the model, what it cost and how the picture came to be held;
`media_uploads.scan_status` says whether a picture may be served. Refused pictures are kept privately for 182 days, for
a review and an appeal, then deleted.
