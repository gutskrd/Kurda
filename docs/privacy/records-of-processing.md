# Record of processing activities

The record GDPR art. 30(1) asks of a controller. Hevalo’s processing is continuous and includes children’s data, so
the exemption for small organisations (art. 30(5)) does not apply. Each activity says why, about whom, what, who
receives it, where it goes and how long it is kept, from the code. The privacy policy (`privacy.*` in the website’s
catalogues) must say the same; the risks behind each are in [`dpia.md`](dpia.md).

## The controller

| | |
|---|---|
| Controller | Zagrosian, trading as Hevalo, registered in the Netherlands; name, address, registration number and contact addresses in `shared/src/provider.ts` |
| Representative in the EU | not needed: established in the Netherlands |
| Representative in the UK (UK GDPR art. 27) | not needed while Hevalo is not offered in the UK ([`regions.md`](regions.md)); appointed before it reopens there |
| Data protection officer | none appointed (see `dpia.md`) |
| Lead supervisory authority | Autoriteit Persoonsgegevens |

## Processors, by role

Each acts only on Hevalo’s instructions under a data processing agreement. The owner keeps, with the business
records, each one’s agreement and transfer safeguard: Data Privacy Framework certification of the right entity, or
the European Commission’s standard contractual clauses with a short transfer assessment.

| Role | Where | Receives | Safeguard |
|---|---|---|---|
| Hosting: servers, database, queue and cache | United States | everything the server holds | Data Privacy Framework (the provider’s certification is renewed each December: confirm it on the official list), with the 2021 standard contractual clauses as fallback; the agreement is part of the terms of service |
| Network company: website delivery, file storage, the human check | worldwide | the website’s requests, stored pictures and recordings, the human check’s browser details and internet address | Data Privacy Framework, with the standard contractual clauses taking over if it lapses; the agreement is part of the subscription terms. For the human check the company is also a controller of the signals it uses to improve bot detection, under its own privacy notice |
| Email | United States | addresses and the emails sent and received | standard contractual clauses (controller to processor, processor to processor) plus the Data Privacy Framework; the provider signs the agreement at sign-up and a copy is in its dashboard. Choosing its EU sending region does not move stored data |
| Notification delivery | United States | push tokens and the notification text (for a message: who wrote it and its first words) | standard contractual clauses in the provider’s terms of service, which also state Data Privacy Framework compliance; the text then goes through Apple’s and Google’s own push services |
| AI picture check | United States | the picture alone, made smaller; nothing about the person | standard contractual clauses in the provider’s data processing addendum accepted with its commercial terms; it is not on the Data Privacy Framework list, so a short transfer assessment is kept |

Apple and Google decide for themselves what they do when someone signs in with them, buys in their stores or gets
their notifications, and are not processors. No error-tracking, analytics or advertising service is used.

## Activities

| Activity | Purpose and basis | People | Data | Recipients | Kept |
|---|---|---|---|---|---|
| Accounts and sign-in (`api/src/auth`, `api/src/users`) | running the account; contract | members | email, username, display name, birth month and year, language, time zone, password hash, linked Apple or Google account, consent version | hosting; email | until the account is deleted, after a 14-day grace; a username held 60 days; an address an account is being moved to, until a week after its three-day link has ended; an Apple or Google account with no birth month deleted after 7 days |
| Learning (`api/src/streaks`, `api/src/xp`, `api/src/garden`, `api/src/road`) | the lessons and progress; contract | members, guests, children | lessons, answers, the daily words met up to December 2026, XP, streaks, badges, the garden, game results, last active | hosting | until deletion; afterwards learning history without name, email or writing (not for children) |
| Community (`api/src/social`, `api/src/library`, `api/src/images`, `api/src/chat`, `api/src/groups`, `api/src/letters`, `api/src/mp`, `api/src/together`, `api/src/joint`, `api/src/leagues`, `api/src/stickers`) | what members choose to share; contract | members | profile, posts, comments, pictures, voice notes, reactions, gifts, stickers kept as favourites, stickers they made, messages, voice messages, letters, groups, friends, followers and whom they follow, whom a text mentions, blocks, game moves, circles, league places, what each laid on a page made together (and, passed on but not kept, where on it their finger is) | hosting; network company (files); AI picture check (pictures) | until the member deletes it or the account; a voice message 90 days; an unfinished page made together 30 days after anybody last touched it |
| What Home has shown (`api/src/feed/homeSeen.ts`) | showing nobody the same post twice, and ordering adults’ Home by how well a post was met for how many adults saw it; contract | members of 13 and over | which posts were shown to a member on each day, never for how long or what they passed over; per post, a count of the adults who saw it, without who they were (a minor’s views are not in it) | hosting | the list 30 days, or until deletion of the account; the count as long as the post |
| Roj, a day shared with friends, or by an adult with everyone (`api/src/roj`) | showing friends, or from an adult everyone with an account unless they choose friends, a picture, a few words, or a card of something finished for 24 hours, and keeping the days a member chooses as memories; contract | members of 13 and over | one or two pictures, or from an adult a video of up to 15 seconds with its sound and without the place and phone it was recorded on, and how much of it each person watched; the words and stickers laid over them, and a painted word on some made up to December 2026; on a card, the title of the lesson or chapter finished, or how the garden looked at that moment, never a score, rank, age or place; who opened one, when, and their reaction; the faces a member takes to react with, at most one kept for each of six emoji, and one taken for a single day, post or message (no face recognition is run on them); the names of memories; who each Roj is for and who may react to it; which Roj a message answers; how many were shared that day | the member’s friends, or everyone signed in with their own account for its 24 hours where an adult chose that; only the member sees who opened one and how they reacted, faces included (a member under 18 only who reacted); a face on a post is shown to its owner’s friends, and to the writer when both are known to be adults, everybody else getting the emoji and a number; one in a chat or a group to its owner’s friends there, and to the others when both are known to be adults, everybody else getting the emoji; hosting; network company (files); AI picture check (pictures, and ten pictures of a video) | it can be seen for 24 hours; it is deleted after 30 days with its pictures, its video and the list of who opened it, or at once when the member deletes it; a day in a memory stays until it leaves the memory or the member deletes it or the account; one under an open report stays until the decision; a kept face stays until its owner takes it again or deletes it or the account, and one taken for a single day, post or message goes with that reaction, day, post or message |
| Sensitive tags (`api/src/tags`) | shown on the profile at the member’s wish; explicit consent, 16 and over | members of 16 and over | ethnicity, gender or age-group tag | hosting | until removed or deletion |
| Certificates (`api/src/certificates`) | proving a finished road; contract | members, children | name on the certificate, road, stamp; a child’s public page shows the first name and the initial of the last name | hosting | until withdrawn or deletion |
| Child profiles (`api/src/family`) | a child’s learning and the parent’s controls; the parent’s consent and contract | children of 6 to 12, parents | as `children.md` section 1 | hosting; email (to the parent); notification delivery (if reminders are allowed) | while the profile is used; deleted after 12 months unused; consent record 3 years without the child’s name or birth date |
| A teen’s linked parent (`api/src/parental`) | limits and switches the teen agreed to; contract | teens, parents | the link, the controls, minutes used each day | hosting; email | the link while it lasts; minutes 35 days |
| Country rules (`shared/src/country-rules.ts`, `api/src/plugins/auth.ts`) | following the law of the country an account is used from for its age: parts closed until a later age, a higher sign-up age; legal obligation | members | the country the account was last used from, as the network company’s edge names it (`users.seen_country`), and the US state only where a state rule names it (`users.seen_subdivision`) | hosting | with the account, replaced when it is used from another country or state, deleted with the account |
| Notifications (`api/src/push`, `api/src/notifications`) | the reminders and news members asked for; contract | members, children with a parent’s yes | push tokens, preferences, a send log | notification delivery | a token until the session ends; the send log tallied into counts without people |
| Email (`api/src/email`) | confirmations, notices, replies; contract and legitimate interests | members, parents, people who write | addresses, messages | email | mail received two years; an address that bounced or opted out kept so it is never written to again |
| Moderation (`api/src/moderation`, `api/src/message-access`) | a safe service and the duties of the DSA; legitimate interests and legal obligation | members, reporters, reported people | reports, cases, flags, evidence snapshots, picture checks, sanctions, statements of reasons, appeals, the Access log, the ban registry’s keyed hashes | hosting; AI picture check (pictures only) | evidence and flags a year after the decision; refused pictures 182 days; preserved child-abuse evidence 365 days after the decision unless a legal hold is recorded; the Access log and the admin audit trail two years; the ban registry while the ban stands |
| Child-abuse reports (`docs/security/csam-reporting.md`) | reporting to hotlines and the police; legal obligation or legitimate interests | uploaders of such material | the account’s identifiers, addresses, the case and, where asked, the files | the hotline or police the report goes to | as moderation evidence above |
| Security and fraud (`api/src/security`, `api/src/net`, `api/src/risk`, `api/src/antibot`, `api/src/fraud`) | protecting accounts and keeping banned people and bots out; legitimate interests | members, guests | sign-ins with time, internet address and country, device ids and names, hashed network notes, risk decisions, purchase holds | hosting; network company (the human check) | security log 90 days, a year for warnings, the address in it 30 days; devices 180 days after last sign-in; network notes and risk decisions 90 days |
| Purchases (`api/src/iap`, `api/src/wallet`) | selling Zêr and Hevalo+ to adults; contract and tax law | adult buyers | store receipts, subscriptions, the Zêr ledger | hosting; the app stores (own controllers) | receipts and subscriptions seven years; the ledger with the account |
| Usage figures (`api/src/analytics`, `api/src/plus/funnel.ts`) | improving Hevalo; consent for detailed events (16 and over, none asked today), legitimate interests for totals | members | events with consent; daily totals without people otherwise | hosting | events 90 days; totals without people |
| Copyright notices (`api/src/copyright`) | notice and action; legal obligation and legitimate interests | senders, posters | the notice’s contents, a hashed internet address | hosting; email | three years after settled |
| Feedback and crash reports (`api/src/feedback`, `api/src/observability/client-errors.ts`) | improving Hevalo; legitimate interests | members | ratings and comments; app version and error, without the account | hosting | feedback until deletion; server logs up to 30 days |
| Data rights (`api/src/gdpr`) | exports, deletion, corrections; legal obligation | members, parents | the export file; correction records on the audit trail | hosting; email | an export 7 days |
| Guests (`api/src/users`) | trying the app; legitimate interests and contract | guests | learning progress, a hashed phone id | hosting | 60 days unused |
| Staff (`api/src/admin`) | running the admin console; legitimate interests | staff | account, roles and permissions, second-factor secret and passkeys, the admin audit trail with the session, network hash, country and device of each action | hosting | the account while staff; the audit trail two years |

Backups at the hosting company are overwritten within 7 days.

## Security measures

As [`security-program.md`](security-program.md) describes: staff roles with a second factor, encrypted connections,
hashed passwords, encrypted secrets, logged staff reading of messages, least data, and retention jobs.

## Owner’s confirmation

Checked against the processors’ agreements and safeguards:

Name: ______________________________ (owner, Zagrosian)

Signature: __________________________ Date: ______________
