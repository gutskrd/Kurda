# Children’s data in Hevalo: assessment and rules

Hevalo is not a children’s app, but a parent can make a profile for a child of 6 to 12, and teens of 13 to 17 have
their own accounts. Where a country’s law sets the account age at 14 (South Korea and Canada, `childProfileUntil` in
`shared/src/country-rules.ts`), a parent there can make a profile for a child of 13 as well, and everything on this page
applies to it the same way. This page is the record of how children’s data is handled: the part of the data protection impact
assessment (GDPR art. 35, and the UK Age Appropriate Design Code) about child profiles, whose whole is
[`dpia.md`](dpia.md), the retention policy and consent method the US children’s privacy rule asks for (COPPA, 16 CFR
312, as amended in 2025), and what to do with a parent’s request. The public version is the “Children” part of
hevalo.app/privacy; the two must say the same thing. Review this page once a year and whenever a feature reaches
children.

## 1. What is processed, and why

| Data | Why | Kept |
|---|---|---|
| First name or nickname, birth month and year, preset avatar | to greet the child, apply the age rules, show the profile to the family | while the profile exists |
| Lessons, answers, the daily words met up to December 2026, XP, streaks, badges, garden | the learning itself and the parent’s week view | while the profile exists |
| Minutes in the app per day | the parent’s daily limit and bedtime | while the profile exists |
| Time zone and app language, as the child’s phone sets them | to end the child’s day, bedtime and daily limit on their own clock; to show the app in their language | while the profile exists |
| Devices signed in (random id, last use) | keep the child signed in; let the parent sign a device out | 180 days after last use |
| Notification token, only if the parent allows reminders | learning reminders | until reminders are off or the device is signed out |
| Consent record (parent, time, notice version, created or deleted) | proof of the parent’s consent | 3 years, without the child’s name or birth date |

Never collected from a child: email address, phone number, photo, voice, location, contacts, internet address,
advertising or analytics identifiers, anything typed for others to read. Nothing is used for advertising, profiling
for marketing, or sold.

**Legal basis.** The parent’s consent (GDPR art. 6(1)(a) with art. 8) and our agreement with the parent to provide
the learning they asked for (art. 6(1)(b)). Under COPPA the data is used only to provide the service and for its
internal operations, and is disclosed to no third party beyond service providers acting for us.

## 2. Consent

- Only an adult account with a confirmed email address in good standing can make a child profile.
- Before the profile is made, the add-a-child screen gives the direct notice: what is collected (the table above), why,
  that it is never shown outside the family, never used for ads or sold, which kinds of service providers handle it,
  the parent’s rights, and a link to hevalo.app/privacy#children. The parent ticks a consent box and confirms.
- Right after, a confirmation email goes to the parent with the same notice, the date, and a one-tap link to delete the
  profile. This is the confirmatory step of the “email plus” method, which COPPA allows when, as here, a child’s
  information is used only internally and not disclosed.
- If Hevalo ever discloses children’s information to a third party for its own use, or adds features where a child can
  make information public, the consent method must be raised to one COPPA accepts for disclosure, and separate consent
  asked. Today neither happens.
- A child plays with others only in games joined by code where nobody writes to anyone: quiz night, last letter,
  who-am-I, word battle and rhyme match. Without the parent’s say, only a game the parent or someone in the family
  hosts for friends and family; a friendship or a group never lets a child into anyone else’s. Games with a code are
  off until the parent turns them on on the child’s page; then the child may also join anyone’s open game of these
  kinds, with a code someone else gives them. Anyone outside the family sees “Player N” and the child’s answers, never
  a name, picture or account id, and nobody can write to the child, so no personal information leaves the family; the
  switch is the parent’s own yes for open games. Turning it off keeps the child out of them again: every time the
  child’s phone looks at or plays a game that is not over, the server asks the join rule afresh, so a child already
  in an open game, or in a game hosted by someone who has left the family, leaves it at once and it is gone for them
  (`childMayStay`, mp/service.ts and play/lobby.ts).

## 3. Risks and what reduces them

| Risk | Likelihood before | Measures | Remaining |
|---|---|---|---|
| A stranger contacts a child | high on a social app | children cannot chat, post, add friends, write letters, appear in rankings or be found; they play online only in games where nobody writes to anyone, hosted by their family unless a parent turns on games with a code, and stay nameless to anyone outside the family; enforced on the server for every route | low |
| Staff read a teen’s letters or messages without need | medium | read only when someone in the conversation reports one, an automatic check flags one, or a superadmin opens a 24-hour safety review for a reason from a fixed list; every reading on the Access log, which only superadmins read and which is kept two years (security-program.md) | low |
| A teen’s day is seen by more people than they meant, or stays longer | medium | a Roj reaches only accepted friends, for 24 hours; everyone is where a known adult’s starts, and is neither offered to anyone else nor taken by the server from them (`api/src/roj/service.ts`); a teen may close reactions to it altogether; a friend who passes it on in a chat opens it to nobody who is not the teen’s friend too (`api/src/chat/shared.ts`); it is deleted after 30 days, or at once by the teen, unless the teen keeps it in a memory, which their friends can open until it is taken out; before the first one the app says who will see it and for how long; the teen sees who reacted, never who only opened it or how many, and nobody else sees either; pictures are checked first and contact details in the words are refused; a parent’s posts switch closes it, without showing the parent any of it; children’s profiles have none (`api/src/roj`) | low |
| A teen’s face, sent as a reaction, is seen by others or kept against their wish | medium | on a day, only the friend it answers sees it, not that friend’s other friends; on a post, only the teen’s own friends, never a stranger who wrote it, and everybody else gets the emoji and a number (`namedReactorSql`, `api/src/social/post-reactions.ts`); in a chat or a group, only the teen’s own friends in it (`faceToSql`, `api/src/chat/reactions.ts`); the camera says who will see it before the picture is taken; checked first like any picture, cut to its middle square, and deleted or taken again by the teen at any time, which takes it off every day, post and message it stands on; the plain emoji is always there instead; no face recognition; closed by the parent’s posts switch with the rest of Roj, and absent from children’s profiles (`api/src/roj/faces.ts`) | low |
| A child’s data is seen outside the family | medium | no public profile; the name is never shown outside the family, except that a certificate page the family shares shows only the first name and the initial of the last name; family boards visible only to members | low |
| A child spends money or is pushed to | medium | nothing can be bought on a child profile; a parent approves and pays; no ads; no paid random rewards | low |
| A child is nudged to over-use the app | medium | the parent’s daily limit and bedtime; no streak repairs sold; reminders only if the parent allows, never after 20:00, during the bedtime or once the daily limit is reached | low |
| Someone who is not the parent makes a profile | low | only confirmed adult accounts; confirmation email to that account; the profile lives under the parent’s account | low |
| Data kept longer than needed | medium | 12 months of no use deletes the profile (the parent is emailed a month before); deletion is immediate and complete | low |
| A breach exposes children’s data | low | the security program (security-program.md); little data held; no contact details for children | low |
| Data leaves the EEA (servers in the United States) | certain | standard contractual clauses or the EU–U.S. Data Privacy Framework with every provider; data minimised | low; lower still if the servers move to an EU region |

The child is told, in words they can follow, inside child mode: “A grown-up in your family made this profile for you.
They can see how much you learn and for how long. Nobody else can see you here.”

## 4. Retention and deletion (the written retention policy)

- A child profile is kept while the parent keeps it. Unused for 12 months, it is deleted, after the parent is
  emailed at 11 months with a link to keep it.
- When the parent deletes the profile, or deletes their own account (at the end of its 14-day grace period), or
  the profile expires, everything about the child is deleted at once: profile, learning, devices, tokens, purchases
  requests. No anonymous learning history is kept for children.
- What remains: the consent record without the child’s name or birth date, for three years, to show consent was
  given and withdrawn. Copies in the hosting company’s backups are overwritten within 7 days.
- At 13 the parent is told and may turn the profile into a teen account linked to them; the teen account then follows
  the rules for teens.

## 5. A parent’s request

Requests come in the app (see, download, delete) or by email to the address on the privacy page.

1. Confirm the request comes from the parent: it must come from the email address of the parent’s Hevalo account,
   or the parent must sign in.
2. See or copy: send the download from the app, or make it for them, within a month.
3. Delete: delete in the admin console (the same complete deletion as the app) and reply when done.
4. Record the request and the answer in the support log, without the child’s details.

## 6. Who handles children’s data for us

The hosting company (servers and database, United States), the company that delivers the website and stores files,
the email company (emails go only to the parent), and the services that deliver notifications. None may use the data
for anything but providing their service to Hevalo. Children never upload pictures, so the picture-checking service
never receives anything from a child.

## 7. Before release, and every year

- [ ] The privacy page’s “Children” part matches this page and the code, and its “Keeping it safe” part says when
      staff may read letters and messages as `api/src/message-access` enforces it.
- [ ] `CURRENT_POLICY_VERSION` (`api/src/gdpr/consent.ts`) is moved to the release date, so everyone agrees to the
      new policy again.
- [ ] Every provider above has a data processing agreement with standard contractual clauses (most are part of their
      terms; download and keep a copy of each).
- [ ] The store answers in docs/app-store/children-and-selling.md are filled in.
- [ ] Integration tests that a child is refused across every social route pass.
- [ ] Yearly: re-read this page, the security program, and the providers’ terms; note the date here.
