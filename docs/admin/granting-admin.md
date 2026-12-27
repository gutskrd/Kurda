# Granting admin access

The first admin can't be created from the admin panel — something has to grant it.
The API reconciles an allowlist of addresses on every boot.

## How to grant

Set `BOOTSTRAP_ADMIN_EMAILS` on the **API** service (comma-separated), then restart:

```
BOOTSTRAP_ADMIN_EMAILS=someone@example.com,someone-else@example.com
```

Each listed address is granted the `admin` and `superadmin` roles. `superadmin` is the
owner's role: it holds every permission (see **What each person can see and do**), and
nothing in the console can narrow it.

Roles are re-read from the database on **every request**, so a grant takes effect
immediately — no re-login or token refresh.

## The account must confirm its email first

A grant only happens once the account has **confirmed** that address. Listing an
address does nothing on its own; the code sent to that inbox has to have been
entered. This is what binds admin to the real mailbox owner rather than to whoever
first typed the address into a signup form.

So the order is:

1. Register the account normally and **complete email verification**.
2. Add the address to `BOOTSTRAP_ADMIN_EMAILS`.
3. Restart the API — or simply verify, which reconciles on the spot.

If an address is listed but its account hasn't verified yet, the API logs a warning
and grants nothing. The allowlist is re-checked **whenever an address is confirmed**,
so verifying after the API started grants immediately — no restart needed. It is also
re-checked on every boot, so a restart works too.

## What it will not do

- **It never revokes.** Removing an address stops future grants but leaves existing
  roles alone, so a config slip can't lock everyone out. Revoke deliberately (panel
  or database).
- **It skips deleted and banned accounts**, so a disabled account can't be quietly
  re-elevated.
- **It doesn't put addresses in the repository.** This repo is public; committing
  them would advertise exactly which accounts to attack. They belong in config.

## Audit

Every grant is written to the append-only `admin_audit_log` (action
`admin.bootstrap_grant`, actor `00000000-0000-0000-0000-000000000000` for the
system) in the same transaction as the role change — if the audit write fails, the
grant rolls back, so there is no unlogged elevation. Visible under **Audit** in the
admin app.

Each entry carries a fingerprint of itself and of the entry before it, so an entry
changed, removed or slipped in behind the console's back breaks the chain
(`api/src/admin/audit-chain.ts`). **Audit → Check the trail** walks it on demand. A
nightly job walks it too: it notes the newest entry's fingerprint in
`admin_audit_seals`, and as a file under `audit-seal/` in the private bucket when there
is one. A broken chain is a critical alert, emailed within minutes.

Someone who holds the database could rewrite both the trail and its seals there. The
files in the bucket are what they cannot reach, so give `audit-seal/` a retention lock
at the storage provider.

## The role is not the whole story

Sensitive admin routes additionally require enrolled **TOTP 2FA** (`requireAdmin`).
Holding the role gets you into the panel; those endpoints still demand a second
factor, so a stolen session alone isn't enough.

## A console session works in one browser only

At sign-in the browser makes a signing key it can use but not read out, and the
session is tied to it (`api/src/auth/session-key.ts`, `admin/src/sessionKey.ts`).
Every request carries a signature made for that request alone, good for a minute and
taken once. A session token copied out of the browser, or from a log, opens nothing on
another device; trying one raises "A session was used without its key" in the security
log. A fake sign-in page is stopped by something else: a passkey answers only to the
console's real address, so sign in with a passkey rather than a code.

- **My security** shows which sessions are locked. A browser that cannot keep a key (some
  private windows) still signs in, without the lock.
- Clearing the browser's data ends the session, since the key goes with it.
- The key cannot protect a computer that is itself taken over: software running there can
  use the browser as its owner does. Lock the device, and end the session from another one
  if it is lost.

## Who may use the console at all

Only staff: an account holding a staff role (`admin`, `superadmin`, `moderator`,
`support`, `content_editor` or `founder`) that is neither deleted nor banned
(`api/src/admin/owner-access.ts`). To everyone else the console gives nothing away:

- **Signing in** (`POST /admin/auth/login`) answers exactly as a wrong password does
  — same status, same message, no session — whether the account exists, the
  password was right, or the account is staff.
- **Every staff route** answers a signed-in account that is not staff exactly as a
  route that does not exist (`404 NOT_FOUND`).

### A second lock: `ADMIN_ACCESS_EMAILS`

Set `ADMIN_ACCESS_EMAILS` on the **API** service (comma-separated) and only those
addresses may use the console, whatever roles anyone else holds; each account must
also have confirmed its address. A role granted by mistake, or a moderator left
over, then opens nothing. Put every admin's address on it, yours included — anyone
missing is answered like a stranger. Leave it unset and every staff role may sign in.

## What each person can see and do

The owner decides on the **Team** page (`#/team`), which only the owner can open. Every
page and route needs one permission from the catalogue in
`shared/src/staff-permissions.ts`; the API checks it on every request, and the console
hides what a person may not open.

1. **Roles** bring a preset: content editor, moderator, support and voice actor.
2. **Single permissions** are then added or taken away for one person, for good or until a
   date. They win over the roles.
3. **Recording and removing takes** can be limited to chosen voices, so someone can record
   Xezo and nobody else.

Each change needs a reason and a fresh second-factor check. It takes effect on the
person's next request, and lands in the audit log and the security log. Nobody changes
their own access, and opening private messages and the Team page itself stay with the
owner.

## Notes

The **Notes** page (`#/notes`) keeps two kinds, and members of Hevalo see neither:

- **For the team:** everybody on the team with the permission "Notes" reads them. Only the
  writer changes the words; the writer and the owner may pin or delete them.
- **Only for me:** the writer alone reads them, the owner included among those who cannot.

A note may be about one account. It then also stands on that account's page, for people who may
open accounts, and is deleted with the account. The audit log says who wrote, changed or deleted
a note and never what it said. When somebody leaves the team for good by deleting their account,
their own notes go and their notes for the team stay without a name.

What is written about an account is that person's data: write only what they could read, because
they may ask what is kept about them. It is not in the download a member makes of their own data.

A person may keep 500 notes of up to 4,000 characters (`shared/src/staff-notes.ts`).

## A free username change

Whoever holds the permission "Free username changes" (moderators, support and the owner) sends
somebody one from the Profile tab of their page, with a reason that their history keeps. It takes the
place of the Zêr or the wait a change would cost, once, whenever they use it. They get a
notification that they have it, never the reason. One at a time; not for guests or children's
profiles, and only the owner can send one to themselves.

## The team that writes and records lessons

Someone who records their part of a conversation, or writes lessons, does not
need to be an admin. The owner gives them the **content editor** or **voice actor** role
on the Team page. A content editor opens the lessons, the stories and the audio studio,
and nothing about people or money; a voice actor records only the voices linked to
their account.

- The account must have **confirmed its email address** first, and must not be
  banned.
- They sign in at the console with their own account and set up their own 2FA
  code the first time.
- If `ADMIN_ACCESS_EMAILS` is set, add their address there too, or the console
  answers them like a stranger.
- Taking the role away works the same way and takes effect at once; their
  recordings stay.

Each conversation in a lesson is recorded part by part on **Record audio →
Record conversations**. There, each person chooses their part, hears the line
before each of theirs, and records it; **Send … part** gives a link to the
other person's part, to send to whoever records it.

The parts are the characters themselves (Xezo, Hamo and Hevalo, each at most
once), called by their own names. Learners see the characters together,
looking at each other, and each line is said by the character whose part it
is, whoever recorded it.
