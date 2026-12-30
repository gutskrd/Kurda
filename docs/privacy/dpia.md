# Data protection impact assessment

The impact assessment for everything Hevalo processes, children’s and teens’ data included: GDPR art. 35, the Dutch
authority’s list of processing that always needs one (it names profiling such as following pupils’ performance, and
communication data), and standard 2 of the UK Age Appropriate Design Code (the Children’s code), whose 15 standards
are mapped in section 6. Hevalo is not offered in the UK for now ([`regions.md`](regions.md)); the Children’s code
stays as the design standard it is measured against. Child profiles have their own, more detailed record in [`children.md`](children.md);
security measures are in [`security-program.md`](security-program.md); every processing activity with its retention
is in [`records-of-processing.md`](records-of-processing.md). Facts here come from the code and cite where it lives;
when the code changes what is collected, who sees it or how long it is kept, this page changes the same day.

| | |
|---|---|
| Controller | Zagrosian (trading as Hevalo), Netherlands; details in `shared/src/provider.ts` |
| Assessment date | 16 December 2026 |
| Next review | 16 December 2027, or before any feature that changes what minors share or who can reach them |
| Data protection officer | none appointed: the core activities are not large-scale monitoring or large-scale special-category data (art. 37); the owner carries the tasks |
| Status | drafted; to be read and signed by the owner (section 10) |

## 1. Why an assessment is needed

Hevalo is a Kurdish-learning service with a community: posts, comments, pictures, direct and group messages, pen-pal
letters, online games and leagues. It is offered to adults, to teens of 13 to 17 with their own accounts, and to
children of 6 to 12 through profiles a parent makes. Several markers of high risk apply at once: children’s data,
contact between people who did not know each other before, automated decisions on pictures, and an age that rests on
what the person declares. That makes an assessment mandatory, and it is where each design choice below is defended.

## 2. The processing

**Who.** Adults; teens of 13 to 17; children of 6 to 12 in parent-made profiles; parents; guests trying the app on a
phone; people who write to Hevalo or send a copyright notice; staff.

**What.** Account data (email address, username, display name, birth month and year, language, time zone, password
hash, the Apple or Google account linked); learning (lessons, answers, XP, streaks, badges, the garden, game results,
last active); what people add and send (bio, country, profile picture, tags, posts, comments, pictures, voice notes,
messages, letters, gifts, reactions, and Roj: a day’s picture, words or an adult’s short video for friends, or from an adult for everyone unless they choose friends, with who opened it, and the faces people react with); friends, followers, whom they follow, and blocks; device and security records (a random id per device, push
tokens, sign-in times, internet address and country, a hashed note of the network); moderation records; purchase
records; feedback. Sensitive tags (ethnicity, gender, age group) only from 16, with explicit consent
(`api/src/tags/service.ts`). No precise location, contacts, advertising identifiers or third-party analytics anywhere.
The full list with retention is in [`records-of-processing.md`](records-of-processing.md).

**How age is established.** Only the birth month and year are asked, before anything social, and recomputed on every
request (`shared/src/age.ts`, `api/src/users/age.ts`): nothing is stored as a flag, so protections lift at 18 by
themselves. An account whose month is not recorded yet counts as a minor (`notKnownAdultSql`) and social routes answer
it with 428 until it is given (`requireBirthMonth`). Under 13 no account is made (`assertOldEnough`, run before
anything else at sign-up, `api/src/auth/routes.ts`), and the device remembers that answer for 30 days so it cannot
simply try another date. On the website the human check loads only after the age step. An account made through Apple
or Google sign-in exists before the month is asked (`api/src/auth/oauth.ts`); one that never gives it is deleted after
7 days, and one that gives a month under 13 is erased at once (`api/src/users/birth-month.ts`). A superadmin can
correct a birth month, with a reason that is recorded; a correction to under 13 closes the account. No age is
checked against a document or a store signal; the phone app is not offered in the United States until a store age
check is read (`docs/app-store/launch.md`, section 0), and Brazil is closed outright (`docs/privacy/regions.md`).

**Country rules.** Where a country’s law sets a later age for social features or a higher age for an account, the
rule follows the country the account is used from, as the network company’s edge names it on each request; the
account keeps the last one (`users.seen_country`), so a rule still holds when a request arrives without a country.
In three US states (Mississippi, Tennessee, Georgia) whose laws ask for a checked age for every account holder, the
social parts are closed for everyone and Hevalo is for learning only; the state is kept only there
(`users.seen_subdivision`), and no other state is ever stored.
The rules live in one table (`shared/src/country-rules.ts`, explained in [`regions.md`](regions.md)); the server
refuses closed parts with `403 CLOSED_HERE` and hides people under a closed rule from search, suggestions, rankings
and walls, and the apps put a calm sentence naming the age in place of what is closed. A VPN gets around it, as it does
for every service; age itself is still the self-declared month.

**Age assurance per feature.**

| Feature | Who may use it | How their age is known |
|---|---|---|
| Lessons, solo games, dictionary, stories | everyone, guests included | not needed |
| Child profile | children of 6 to 12 | the parent states the month; the profile lives under a confirmed adult account (`api/src/family/children.ts`) |
| Account with posts, friends, messages, groups | 13 and over | self-declared month |
| Roj, a day shared for 24 hours with friends, or by an adult with everyone, and memories | 13 and over; closed to guests and children’s profiles (`api/src/family/child-gate.ts`), by a parent’s posts switch, and where a country closes posting | self-declared month |
| Letters to new pen pals | 16 and over by band; 13–15 only with a linked parent who allows letters | self-declared month; for 13–15 also a linked parent account |
| Open games where players write | the host’s band: 13–15, 16–17 or adults | self-declared month |
| Learning circles with non-friends | the letter bands: 13–15, 16–17, adults | self-declared month |
| Buying Zêr or Hevalo+ | known adults only (`api/src/iap/service.ts`) | self-declared month, and the app store’s own account |
| Sensitive tags, analytics consent | 16 and over | self-declared month |

**Recipients.** Processors acting only on Hevalo’s instructions, by role: hosting and database (United States);
website delivery, file storage and the human check (worldwide); email (United States); notification delivery (United
States); the AI picture check (United States, sent only the picture). Apple and Google act for themselves when someone
signs in with them, buys in their stores or gets their notifications. Authorities receive data only where Dutch or EU
law requires it, and child-abuse hotlines receive reports filed by hand (`docs/security/csam-reporting.md`). No error
tracker, analytics or advertising company receives anything.

## 3. Legal basis, feature by feature

Where processing rests on consent, a member under 16 cannot give it alone (art. 8 GDPR with art. 5 UAVG). Hevalo does
not ask them: analytics and sensitive tags are refused under 16 (`api/src/users/routes.ts`, `POST /me/consent`), and
for a child of 6 to 12 the parent gives it.

| Feature or purpose | Basis (GDPR art. 6) | Notes |
|---|---|---|
| Account, sign-in, lessons, progress, streaks, the garden, certificates | 6(1)(b) contract | the core learning service |
| Profile, posts, Roj, comments, pictures, voice notes, friends, messages, voice messages, groups, letters, games, circles, leagues | 6(1)(b) contract | what the member chose to use; leagues are opt-in for minors |
| Applying the age rules (who sees and reaches a minor) | 6(1)(b) contract and 6(1)(f) legitimate interests in protecting minors | art. 25 design duty |
| Reminders and notifications | 6(1)(b) contract | each kind has its own switch; minors’ quiet hours are fixed |
| The For you order of the Home wall | 6(1)(b) contract | uses only what people did openly, on the phone’s Home also how many adults a post was shown to (`api/src/feed/forYou.ts`, `api/src/feed/homeOrder.ts`); minors start on Newest |
| What a member turned down: posts “not interested”, people muted or wanted less of | 6(1)(b) contract | shapes only their own pages, for “not interested” marks an adult’s alone; the author is never told; undone in Settings or with the account (`api/src/feed/quiet.ts`) |
| The tags of posts an adult openly reacted to, commented on, saved or reposted | 6(1)(b) contract | read when their own Home is put in order and kept nowhere; lifts posts with the same tags a little; never for anyone not known to be an adult (`api/src/feed/homeOrder.ts`) |
| Which posts Home has shown a member | 6(1)(b) contract | so that nothing comes twice; kept 30 days, never how long someone looked (`api/src/feed/homeSeen.ts`); a minor’s list does only that and is in no order or count |
| Child profiles | 6(1)(a) the parent’s consent (art. 8) and 6(1)(b) the agreement with the parent | `children.md` |
| A teen’s linked parent (learning time, limits, switches) | 6(1)(b) contract with the teen, who links and can leave | the parent never sees messages, letters, posts or friends |
| Moderation: reports, the word filter, the spam check, contact-detail checks, the AI picture check, cases, sanctions, statements of reasons, appeals | 6(1)(f) legitimate interests in a safe service; 6(1)(c) where the DSA (arts 16–17, 20) or, for UK users, the Online Safety Act requires it | the picture check is an automated decision under art. 22(2)(a): necessary for the contract, with a person on request |
| Child-abuse evidence and reports | 6(1)(c) where a law that binds Hevalo requires the report; otherwise 6(1)(f), protecting children | data about suspected crimes: art. 10 GDPR with art. 33 UAVG; counsel to confirm (section 8) |
| Staff reading letters and messages | 6(1)(f), and 6(1)(c) for a legal request | only as `api/src/message-access` allows |
| Security log, device and network notes, rate limits, the human check, bot and cheating signals, the ban registry | 6(1)(f) legitimate interests in security and keeping banned people out | balancing in the privacy policy; right to object |
| Alerts on adults giving gifts to minors | 6(1)(f), protecting minors | flags for a person; nothing automatic follows |
| Buying Zêr and Hevalo+ | 6(1)(b) contract; 6(1)(c) for keeping purchase records seven years | adults only |
| Sensitive tags | 9(2)(a) explicit consent, 16 and over | removable at any time |
| Detailed usage events | 6(1)(a) consent, 16 and over; none is asked today | totals without people otherwise, 6(1)(f) |
| Data export, deletion, corrections | 6(1)(c) legal obligation | arts 15–17, 20 |
| Copyright notices | 6(1)(c) and 6(1)(f) | DSA art. 16; the US copyright notice procedure |
| Support mail, feedback, crash reports | 6(1)(f) | crash reports carry no account |
| What is kept on the device (sign-in, settings, the under-13 stop) | 6(1)(b) and 6(1)(f) | strictly necessary storage; the under-13 stop is in section 8 |

**Why the community rests on the contract.** Writing to others in Kurdish, in posts, letters, chats and games, is
part of how Hevalo teaches and is offered as such; each part is optional, and a linked parent can switch off a teen’s
chats, letters, posting, online games and new friends. Whether that holds as necessary for the contract for members
under 16 is the point most open to challenge; the restrictive defaults in section 5 and the parent’s switches are
what make it proportionate. The For you order is not needed for the contract with a minor, which is why minors start
on Newest and choose it themselves.

## 4. Necessity and proportionality

- **Minimum data.** Only the birth month and year, never the day; no phone number is asked; children give no contact
  details at all and their sessions keep no internet address or device name (`api/src/family/sessions.ts`).
- **No secondary use.** No advertising, no selling, no tracking across apps; the iOS manifest declares no tracking and
  the Android advertising id is blocked (`mobile/app.json`).
- **Short retention.** Every kind of record has an end (`records-of-processing.md`), enforced by daily jobs
  (`api/src/jobs/retention-jobs.ts`, `api/src/gdpr/retention.ts`).
- **Transparency.** The privacy policy follows arts 13–14 in plain words, with a part for children and teens; the
  add-a-child screen and the parent’s email are the direct notice; the child mode tells the child who sees what.
- **Rights.** Export and deletion are in Settings on both apps; a parent can export and delete a child’s profile; a
  suspended or banned person can still export or delete.

## 5. Risks and measures

Likelihood and severity are judged for the people affected, before and after the measures.

| Risk | Before | Measures in the code | After |
|---|---|---|---|
| An adult reaches a teen to groom them | high | minors are never in search or in lists of people other than their friends’, are never told that somebody follows them and are never suggested (`api/src/social/service.ts`, `api/src/friends/service.ts`); direct messages need friendship (`api/src/chat/service.ts`); a group with a minor in it holds only that minor’s friends, checked when the minor is added and whenever anyone joins (`api/src/groups`); letters, circles with non-friends and open written games stay within age bands; 13–15 get new pen pals only with a linked parent’s yes; phone numbers, emails, links and handles are refused in letters and held for a moderator in chats with a minor; a one-time safety note in a minor’s first chat and first group; reports involving a minor go up in priority | medium |
| An adult poses as a teen to reach teens | medium | the bands above; reports; blocks; the contact-detail holds; parents’ switches | medium: the age is declared |
| A child under 13 opens a teen account | medium | the age asked before anything else, with nothing pre-chosen; the stop kept on the device for 30 days with a way to ask a parent; under-13 answers erased at once | medium |
| A minor’s profile or writing is seen by strangers | high | under 16 the profile is for friends only; 16–17 may open it to signed-in members after an explanation; never on the public web; what a minor writes reaches only them and their friends (`writtenForSql`); leagues show a minor by name only to friends; rankings list adults only | low |
| Someone sees a Roj it was not meant for, or keeps seeing it | medium | shown to accepted friends only, except an adult’s, which starts at everyone and can be kept to friends: then to anyone signed in with their own account, for its 24 hours, through the green line round the adult’s face in the app, or between the posts of For You for other known adults, which the line beside the choice says; the choice stands beside the button that shares it, can be changed while the day runs, and is refused by the server for anyone not known to be 18; never among a profile’s posts, on the web or in search; a memory is for friends only; a block or the end of the friendship closes it at once, also in a chat that answered it (`api/src/roj/access.ts`); passing one on in a chat sends its address and opens it to nobody: whoever gets it is asked for by their own right each time, and without one is told neither whose it is nor what is in it (`api/src/chat/shared.ts`); over after 24 hours and deleted after 30 days with its pictures unless the member keeps it in a memory; deleting one removes the pictures from the network company’s copies too (`api/src/roj/cleanup.ts`, `api/src/roj/pictures.ts`). A friend can still take a picture of their screen | low |
| A mention brings strangers to somebody who does not want them, or singles them out | medium | everybody chooses who may mention them, nobody included, and can take their name out of any one profile, post or comment; somebody under 18, or whose age is not known, can be mentioned only by friends and by those in the same chat or group, and is not offered to strangers who type an “@”; a block, or closing oneself to mentions, turns names already written back into plain text at once; nobody is told of what they could not open, of a member they muted, or more than ten times a day about one writer (`api/src/social/mentions.ts`) | low |
| A minor feels watched or pushed to share every day | medium | only the member sees who opened a Roj, and a member under 18 sees only who reacted, with no count of who looked; the member chooses who may react, nobody included; somebody under 18 who opens the day of an adult who is no friend cannot react to it and is never named or counted to them; nobody is notified of a new one, of a view or of a reaction; no streak, count or ranking rests on it; a finished lesson, chapter or garden goes on the day only when the member puts it there, and earns nothing; at most 20 a day; reacting with a face is a choice, the plain emoji is always there | low |
| A member’s face reaches more people than they meant, or is used to recognise them | medium | a face to react with is seen by its owner and the friend whose Roj it answers, never by that friend’s other friends (`api/src/roj/access.ts`); on a post, by its owner’s friends, and by the writer when both are known to be adults, while everybody else gets the emoji and a number, whoever the post is open to (`api/src/social/post-reactions.ts`); in a chat or a group, by its owner’s friends there, and by the others when both are known to be adults, while anyone else gets the emoji alone, and nobody across a block gets either (`faceToSql`, `api/src/chat/reactions.ts`); the camera says so before the picture is taken; only the middle square is stored, so what stood around is not kept (`api/src/media/imageProcess.ts`); it is checked first, and its owner can take it again or delete it at any time, which takes it off every Roj, post and message it stands on; the owner of a Roj or a post can take a reaction off it, and whoever is shown a face can report it; no face recognition is run on any picture | low |
| A minor sees harmful content | medium | every picture is checked before it is shown (`docs/security/image-scanning.md`); minors see adults’ public posts but nothing ranked from what they looked at; reports; the self-harm report path shows help first | medium |
| Child-abuse material is shared | medium | the picture check’s minor-safety category blocks and preserves; children cannot upload; the CSAM action and a written filing procedure; no matching against known-image lists | medium |
| A minor is pushed to over-use or to spend | medium | no notifications at night (21:00–07:00 under 16, 22:00–07:00 at 16–17, local time), during a parent’s bedtime or past their daily limit; streak reminders off by default and never after 20:00; at most three of Hevalo’s own pushes a day; no news or offers to anyone not known to be an adult; Home starts on Newest; no upsells, no sales of Zêr or Hevalo+ under 18; fixed chest contents; gift limits (`shared/src/gift-safety.ts`); a parent’s purchases switch also stops spending Zêr | low |
| An adult uses gifts to win a minor’s trust | medium | gifts to a minor only from a friend and at most 200 Zêr; moderators alerted when an adult gifts to several minors outside their family, or often to one | low |
| Staff read private messages without need | medium | case and safety-review rules, a fixed list of reasons, daily and hourly caps, every reading on the Access log, which only superadmins read and which is kept two years | low |
| A picture check is wrong | medium | anything uncertain waits for a person; a refusal names its reason and can be looked at again by a person; statements of reasons and appeals for six months | low |
| A breach or leak | low | `security-program.md`: roles and a second factor for staff, hashed passwords, encrypted secrets, little data held | low |
| Data leaves the EEA | certain | standard contractual clauses or the Data Privacy Framework with each processor; data minimised; the picture check gets only the picture | low |

## 6. The Children’s code, standard by standard

| # | Standard | What Hevalo does | Gaps and residual risk |
|---|---|---|---|
| 1 | Best interests of the child | Learning comes first: no ads, no selling of data, no paid random items, nothing sold under 18; children’s profiles have no social contact | Teens’ social features (letters, groups, games) are kept because they serve learning, inside the limits in section 5 |
| 2 | Data protection impact assessments | This page, `children.md`, and the online safety assessments | Reviewed yearly and before features that reach minors |
| 3 | Age appropriate application | A declared birth month applied on every request; unknown age treated as a minor; bands 13–15 and 16–17 for strangers’ contact; child profiles for 6–12 | No age check beyond the declared month: the main residual risk (section 8) |
| 4 | Transparency | The policy’s “Children” part, the add-a-child notice and the parent’s email; the age step says what the age decides; a one-time safety note in a minor’s first chat and first group; the child-mode note | Kurdish texts await a native speaker’s review |
| 5 | Detrimental use of data | Quiet hours for minors, reminders off by default, no streak length or “last chance” to minors (`api/src/notifications/streak-reminder.ts`), the push cap, no upsells | The phone’s Home ends once everything new was seen and offers a rest after 20 posts; the website’s wall still loads more as one scrolls; streaks, XP and leagues exist for all |
| 6 | Policies and community standards | The terms’ rules are enforced by reports, moderation, statements of reasons and appeals (`api/src/moderation/notices.ts`) | One-person moderation team; the 24-hour promise depends on daily reading |
| 7 | Default settings | Minors: profile friends-only, leagues off, streak reminders off, analytics off, no sensitive tags, Home on Newest; children: visibility nobody, hidden username, leagues off | 16–17 can open their profile to members after an explanation |
| 8 | Data minimisation | Month and year only; children give no contact details; no location; recordings of speaking exercises never leave the phone | — |
| 9 | Data sharing | Processors only, by role; nothing to advertisers; children’s data only to hosting, email to the parent and notification delivery | Transfers to the United States (section 8) |
| 10 | Geolocation | No location permission; the country of a sign-in, from the network, in the security log, and the last country an account was used from, kept only to follow that country’s rules for its age | — |
| 11 | Parental controls | A teen always sees which parents are linked and can ask to leave (it ends after 7 days); the parent sees learning only; the child mode says a grown-up can see their learning | — |
| 12 | Profiling | No profiling for ads; the For you order uses only open signals and is a minor’s own choice, and on the phone’s Home it is for adults alone; analytics need consent from 16 | The order still exists for adults; reminder wording is picked from counts of what helped, without people |
| 13 | Nudge techniques | The notifications screen has one “Continue” and the system asks; no reward for saying yes; changing a minor’s profile to members comes with an explanation first; sensitive tags need a ticked box | — |
| 14 | Connected toys and devices | Not applicable | — |
| 15 | Online tools | Report and block on every post, message, letter, group and profile; export and delete in Settings; a parent’s tools for a child’s profile; Account standing for decisions and appeals | — |

## 7. What changed with this assessment

Written on 16 December 2026 together with these changes, so the assessment describes the service as it now runs:
groups with a minor limited to that minor’s friends; contact-detail holds in chats with a minor; profiles friends-only
under 16; new pen pals for 13–15 only with a parent’s yes; circles with non-friends in the letter bands; the under-13
stop kept on the device for 30 days; the website’s human check after the age step; accounts without a birth month
deleted after 7 days; quiet hours and no marketing for minors; Home on Newest for minors; a child’s certificate page
showing only a first name and initial; a parent’s purchases switch stopping Zêr spending; gift alerts; preserved
evidence deleted after 365 days unless held; the audit trail and Access log kept two years and read only by
superadmins; birth-month corrections by a superadmin.

## 8. Residual risks, and what is decided about them

| Residual risk | Level | Decision |
|---|---|---|
| Ages are declared, not checked; an adult can claim to be a teen and a child can claim to be 13 | medium | Accepted for now, with the bands and parent gates above. Where a store shares its age range, the phone app takes no age above it (Android now, iPhone once its entitlement is on), and asks a parent through the store before a significant change for a supervised minor ([`../app-store/significant-changes.md`](../app-store/significant-changes.md)); the US store launch waits for the iPhone entitlement and a test with a child account. Revisit if the UK under-16 rules or the EU proposal reach Hevalo |
| Teens still meet same-band strangers in letters and open written games (13–15 or 16–17) | medium | Accepted: both are moderated, reported and filtered, and contact details are refused in both |
| Leagues are not split by age; a minor’s name is hidden from non-friends there | low | Accepted |
| The word filter’s slur list is short and has no Kurdish, Arabic or Persian entries yet; no text check for sexual, hateful or self-harm meaning; grooming is caught only through contact details, the word list and reports | medium | Lengthen the slur list in every supported language; add a text check only when one works in Kurdish |
| No matching of pictures against lists of known abuse images | medium | Accepted at Hevalo’s size; plan for it if Ofcom’s measures come to apply |
| Messages are not end-to-end encrypted, so staff can read them in the cases allowed | low | Accepted: needed for safety, limited and logged |
| Transfers to processors in the United States | low | Keep a transfer register with each processor’s safeguard; prefer EU regions when offered |
| Scanning private messages with the word filter and contact-detail checks, and keeping the under-13 stop on the device, under the EU rules on confidentiality of communications | unknown | Ask counsel (also listed for the owner) |
| Processing data about suspected crimes when filing child-abuse reports from the Netherlands | unknown | Ask counsel to confirm the basis (art. 10 GDPR, art. 33 UAVG) |
| Teens hold and spend Zêr bought by adults and received as gifts | low | Accepted with the gift limits, alerts and the parent’s switch |
| The contract as the basis for teens’ social features under 16 (section 3) | low | Accepted with the defaults and switches; revisit if Dutch or EU guidance on children’s contracts changes |

No residual risk is high, so prior consultation with the Dutch authority (art. 36) is not needed on this assessment.
That conclusion is the owner’s to confirm.

## 9. Before each release that reaches minors

- [ ] This page, `children.md` and the online safety assessments still describe the code.
- [ ] The privacy policy and terms say the same; if they change in a way that matters, `POLICY_VERSION` moves.
- [ ] Integration tests for the age rules and the child gate pass.

## 10. Sign-off

Measures approved, residual risks accepted as above:

Name: ______________________________ (owner, Zagrosian)

Signature: __________________________ Date: ______________

Next review due: 16 December 2027
