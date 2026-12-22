# Significant changes: a parent's yes through the store

Where the law has the app stores ask (Texas, Utah and Louisiana so far, and others as their laws start), a supervised
minor may use a significant change to an app only once a parent says yes. The store asks the parent; the app keeps the
new part closed until the answer is yes. The code is in `mobile/src/storeConsent/`, the list of changes in
`mobile/src/storeConsent/changes.ts`, and the iPhone part in `mobile/modules/hevalo-parent-ask/`.

## What counts

Hevalo decides. A change is significant when it is one of the changes named in
[`../privacy/online-safety-assessments.md`](../privacy/online-safety-assessments.md): **a new way for people to reach
each other** (a new kind of message, a new place to meet people, voice or video between members), or **a change to who
may use a feature** (opening a feature to a younger band, loosening a parent switch's default). A change in what Hevalo
collects or shares about a minor counts too.

New lessons, stories, words, games of a kind that already exists, fixes, speed and looks do not count.

Version 1.1.0, the first store release, has none: everything in it comes with the download, which the parent already
approved where the store asks.

## How the app behaves

| | iPhone | Android |
|---|---|---|
| Who is asked about | a minor (the store's age range is under 18) whose account the store says needs a parent's yes (`requiredRegulatoryFeatures`, iOS 26.4 and later; on iOS 26.2 and 26.3, an account the store says is eligible for age features) | a supervised account Play reports a status for |
| A change the learner had from their first download | open: the keychain records the first version the phone ran | as Play reports it |
| Before anyone asks | the new part shows **Ask your parent first** with **Ask my parent**, which sends the store's own request to the parent's phone | Play asks the parent by itself |
| Waiting | **Waiting for your parent**; it opens when the answer arrives | **Waiting for your parent** with **Check again** |
| A parent says no | **Your parent said not yet** with **Ask again** | the same screen with **Check again** |
| An adult | opens; the store's one-time notice of the change shows where the law asks for it | opens |
| Age unknown, or no store law | opens | opens |

Everything else in the app keeps working while a change waits. One request covers every change still waiting. On
iPhone the answers are kept in the keychain, so a reinstall keeps them; Apple stops the whole app from opening if a
parent later takes the consent back. On Android, Play's answer is the record: the app reads it at start and on
**Check again**, and a change opens once Play's approval date reaches its effective date (with a day's grace for time
zones).

## Shipping a significant change

1. Add an entry to `SIGNIFICANT_CHANGES`: a stable `id`, the first app `version` that carries it, the `effective` date
   (the release day, from 00:00 UTC), the `features` it opens, and a `description` key.
2. Add the description key to `mobile/src/i18n/translations.ts` and all 10 catalogues: one plain sentence a parent can
   judge, for example "Learners can now send voice notes to friends." Kurdish lines go to native review.
3. Wrap each new place in `<StoreConsentWall feature="…">`, or check `useStoreConsent(feature).state === 'open'`
   before showing a way in.
4. **owner**, Play Console → Age signals → significant changes: add the change with the same
   effective date and the English sentence (other languages if offered). Play takes at most 3 upcoming changes, up to
   90 days ahead, more than 2 days apart.
5. App Store Connect has no step: the app asks through the store at the time.
6. Test it (below) before the release goes out.

## Testing

- **iPhone** (TestFlight, iOS 26.2 or later): a sandbox child account in a Family Sharing group with a sandbox parent.
  Install the build before the change, then the one with it; open the new part, send the request, and run yes, no and
  ask again from the parent's phone. Check that an account whose first build already had the change is not asked.
- **Android** (internal test track): a supervised test account. Add the change in Play Console, install, and check
  waiting, a parent's yes and a parent's no with **Check again**, and that a fresh install after the effective date
  opens without a second request.
- Without a store answer the app treats the learner as not supervised, so a test on a simulator or an ordinary
  account opens everything.

## Not covered

- Answers are kept per phone on iPhone: a learner who moves to a new iPhone is asked again, unless the store still
  holds the parent's yes.
- The website is not held: the store laws cover apps from the stores, and Hevalo's own parent controls still apply
  there.
- A parent who takes consent back is enforced by Apple, which stops the app from opening. The server answers that
  notice and does nothing more, since it cannot tie a store account to a Hevalo account.
