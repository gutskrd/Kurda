# Reporting child sexual abuse material

What happens when a picture or message on Hevalo may show a child being sexually abused, and who reports it where.
Hevalo blocks and preserves such material automatically, but sends nothing outside Hevalo by itself: every report to a
hotline or the police is filed by hand, by the person named below. Read with the moderation playbook in the admin
console (`admin/src/pages/Playbook.tsx`), which gives moderators the same steps.

## Who does what

| Role | Does |
|---|---|
| Moderator | Decides the case and takes the CSAM action in the admin console. Never files and never keeps a copy. |
| Superadmin (the owner) | Files every report, records its reference, and holds the reporting accounts with the hotlines. |
| A second superadmin, named in writing by the owner | Files when the owner cannot within the time below. Until one is named, the owner arranges cover before any absence of more than a day. |

## How material reaches a moderator

- **The picture check.** A picture the AI check finds at least possibly sexualised with someone who may be under 18
  (the `minor_safety` category) is never shown. It is stored only privately, marked as evidence, and opens an urgent
  case (`api/src/moderation/image-scan.ts`, `pictures-service.ts`).
- **Reports.** A report in the child-safety category, from anyone, opens a priority 0 case
  (`shared/src/reports.ts`, `api/src/moderation/rules.ts`).
- **A moderator's own finding** in any case.

Every priority 0 case emails every moderation admin once, without the content (`api/src/moderation/alerts.ts`). Cases
that come in within ten minutes of an alert go out together in the next email, which opens the queue, so a burst of
reports cannot flood the moderators or use up the day's email. Its target is a decision within an hour
(`PRIORITY_SLA_HOURS`).

## Steps

1. **Do not download, forward or screenshot it.** Look in the console only as much as the decision needs.
2. **Take the CSAM action** on the case (`csamAction`, `api/src/moderation/case-escalations.ts`). It hides the content and
   every copy of its files, moves the files from public storage into private evidence storage, closes the account for
   good at once with the standard statement for the child-safety rule, adds the account's identifiers to the ban
   registry so it cannot come back, and opens a filing task with the hotline links.
3. **If a child may be in danger now**, call the police or emergency services where the child is likely to be, before
   anything else below.
4. **File the report**, within 24 hours of the CSAM action, with every body below that the content or account has a
   link to:

   | Where | Body | When |
   |---|---|---|
   | United States | the CyberTipline of the National Center for Missing & Exploited Children | the uploader, the child or the upload is linked to the US, and whenever the link is unknown, since it passes reports on to police in other countries |
   | United Kingdom | the National Crime Agency, by the route in Ofcom's guidance on reporting child sexual exploitation and abuse | the uploader, the child or the upload is linked to the UK |
   | United Kingdom | the Internet Watch Foundation, as well | the material may still be online somewhere else, such as a link that was shared |
   | The Netherlands and the rest of the EU | the national hotline of the country concerned, found through INHOPE; for the Netherlands, where Hevalo is established, the Dutch member hotline, and the Dutch police when a child may be in danger | the uploader, the child or the upload is linked to that country |

   The links are on the filing task and in the playbook (`CSAM_REPORTING_LINKS` in `shared/src/reports.ts`).
5. **Give what the form asks for**, from the case: the time of the upload (UTC), the username, user id, email address
   and sign-up date of the account, the internet addresses in its security log (sealed: the superadmin opens each with
   a reason, which is recorded), and the case id. The files go only
   through the hotline's own upload, and only if it asks for them: open them from the case's evidence link and upload
   them straight away, then delete anything the browser kept. Never by email, never on a shared drive.
6. **Record the filing**: write the hotline's reference on the filing task (`fileEscalation`). The case is then done.
   Keep nothing about the content in email, chat or notes.

## Keeping the evidence

The files and the case snapshot stay in private storage for 365 days after the decision, then the retention sweep
deletes them (`pruneEvidence`, `api/src/moderation/queue-service.ts`). When an authority asks for the evidence to be
kept longer, or a filing leads to an investigation, the superadmin records a legal hold on the case first; held
evidence stays until the hold is lifted.

## The account

The CSAM action's ban is permanent and zero tolerance: it takes effect at once and, when there are two moderators, a
second one confirms it afterwards. The ban registry keeps keyed hashes of the email address, sign-in, verified phone
number, phones and push tokens while the ban stands (`api/src/moderation/ban-registry.ts`).

## Yearly test

Once a year, and before each store submission, the superadmin runs the whole procedure on a test server, never on
production and never with real material:

1. Make the test server's picture checker answer `minor_safety` for one harmless test picture, and upload it.
2. Check that it is not shown to anyone, that an urgent case opens and that the alert email arrives.
3. Take the CSAM action on the case, and check that the file left public storage, the test account was closed and
   the filing task lists the links.
4. Open each hotline's reporting page from the task and check that Hevalo's reporting accounts still work, without
   sending a report. Record "test" as the reference.
5. Write the date and anything that did not work in the yearly review table of `docs/privacy/security-program.md`.
