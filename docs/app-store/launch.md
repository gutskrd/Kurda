# Submitting Hevalo to the App Store and Google Play

What has to be true, and what has to be filled in, before the iOS build is sent
for review, and the Android build after it (section 8). The code side is checked against the review guidelines in this
repository's tests and audits; this page is the part that lives outside the
code: App Store Connect, the server's settings, and the content. What goes into
the listing itself, word for word in every language, is in
[`listing.md`](listing.md); the App Privacy answers are in
[`privacy.md`](privacy.md). This version, 1.1.0, has child profiles and sells nothing: the children's answers
(age rating, review notes, Play's target audience and content) are in
[`children-and-selling.md`](children-and-selling.md), whose selling parts wait for the version that sells.

Tick each line before pressing Submit. A line marked **owner** can only be done
by the account holder.

## 0. What Apple asks of every submission in 2026

- Builds uploaded since 28 April 2026 must be made with Xcode 26 against the
  iOS 26 SDK; from April 2027 it is the iOS 27 SDK. The build service's
  default image for this app's SDK (Expo 57) is on Xcode 26, so nothing has to
  be set; a build made on an older image is refused at upload.
- The age rating questionnaire has asked about social media since July 2026,
  and the answer is required since September 2026. Two more content
  descriptors, Shared Location and Dating and Relationships, are asked from
  16 November 2026 and must be answered for every app by 12 January 2027.
  The answers for Hevalo are in section 2.
- Some US states have the stores give a new account's age category to apps, and
  put duties on the app as well as on the store: read the age category, and ask
  a parent through the store before a significant change for a minor. Checked on
  27 December 2026:

  | State | Law | From |
  |---|---|---|
  | Texas | SB 2420 | 4 June 2026, while an appeal runs |
  | California | AB 1043 (as amended by AB 1856) | 1 January 2027; the phone's system gives the age bracket |
  | Alabama | HB 161 | 1 January 2027 on paper; not enforced before its rules are made |
  | Utah | SB 142 | 6 May 2027, moved from 2026 |
  | Louisiana | HB 570, moved by Act 185 of 2026 | 1 July 2027 |

  Look at the dates again before the United States is opened. The app reads the
  category (`expo-age-range`,
  `mobile/src/auth/storeAge.ts`): where the store shares it, the age step of
  sign-up, of a guest's account and of the birth month prompt asks for the
  account's range once and takes no age above it. Android does this as built.
  On iPhone it also needs the entitlement, which the build service cannot
  switch on by itself, so it goes in only once the App ID has it:
  1. **owner**: Apple Developer → Certificates, Identifiers & Profiles →
     Identifiers → `app.hevalo.mobile` → tick **Declared Age Range** → Save.
  2. Add `"com.apple.developer.declared-age-range": true` to
     `ios.entitlements` in `mobile/app.json`. If the next build says the
     provisioning profile lacks it, remove the App Store profile with
     `npx eas-cli credentials` and build again, which makes a new one.

  Asking a parent before a significant change for a minor is built
  ([`significant-changes.md`](significant-changes.md)); 1.1.0 has no such
  change, so nothing is asked yet. Leave the United States out of the
  countries the app is offered in on both stores (section 2, Availability,
  and section 8) until the entitlement is on and a TestFlight walk with a
  sandbox child account has passed. Mississippi, Tennessee and Georgia need
  nothing in the stores: Hevalo is for learning only there on its own
  (`regions.md`). Brazil stays out as a closed country
  ([`../privacy/regions.md`](../privacy/regions.md)).

  Turkey, Greece, the United Arab Emirates, Azerbaijan, Australia, South
  Korea, Canada and, from 13 May 2027, India stay in both stores' availability:
  there Hevalo closes its social parts by age on its own (`regions.md`, “Open,
  with rules by age”), and nothing in the listings changes for them.

- [ ] Australia: the owner reads, completes and signs the self-assessment that
      Hevalo's sole or primary purpose is education
      ([`../privacy/australia-minimum-age.md`](../privacy/australia-minimum-age.md)):
      fill in section 5 from the admin console's Analytics, Learning beside
      posting, then sign and date section 8 and keep a copy with the business
      records for eSafety's questions.

## 1. Accounts and agreements (owner)

- [x] Apple Developer Program membership is active (it renews each August).
      Zagrosian (KvK 42217689) is an eenmanszaak, and Apple takes only legal
      entities as organisations, so the membership is the owner's own, as an
      individual: the store names the owner as the seller and Hevalo as the
      app. Having Zagrosian named as the seller needs a legal entity, such as
      a BV, and the membership moved to it through Apple's developer support.
- [ ] App Store Connect → Business: the free apps agreement is accepted. The
      **Paid Apps** agreement, with bank and tax details, is only needed once
      something is sold; nothing is in 1.1.0. When it is, the bank details are
      the business's own ING account, entered there by the owner; account
      numbers never go into this repository.
- [ ] **App Store Small Business Program**, applied for by the account holder
      on Apple's developer site before the first sale: Apple then keeps 15% of
      each sale instead of 30%. The application lists every developer account
      the owner controls or is linked to, because their earnings count
      together toward the program's limit of $1 million a year. It applies
      only from approval onward; a sale made before it pays 30%.
- [ ] App Store Connect → the app → App Information → **Digital Services Act**:
      trader status declared, with the address, telephone number and email
      from the trade register (they are in `shared/src/provider.ts`). Apple
      shows these on the product page in the EU. Without it the app is not
      offered in the EU.

## 2. The app record

- [ ] New app: platform iOS, name **Hevalo: Learn Kurdish**, primary language
      English (U.S.), bundle id `app.hevalo.mobile`, SKU `hevalo-ios`.
      If the name is taken, the store says so on this screen; the listing's
      other languages carry their own names (`listing.md`).
- [ ] Category: **Education**. No secondary category: a second one adds little to search, and Games would put the app under a parent's time limit for games.
- [ ] Version `1.1.0` (matches `mobile/app.json`).
- [ ] **Privacy Policy URL** `https://hevalo.app/privacy`, **Support URL**
      `https://hevalo.app/faq#faq-contact` (the FAQ's "How can I contact
      you?", with the support address and the languages it is answered in),
      Marketing URL `https://hevalo.app`. All three must be live from the
      production branch before review.
- [ ] **App Privacy** answers copied from [`privacy.md`](privacy.md), row for
      row. "Data used to track you": none.
- [ ] Every language in [`listing.md`](listing.md) added under App
      Information and the version page: name, subtitle, promotional text,
      description, keywords, what's new. `node scripts/check-listing.mjs`
      first, so nothing is refused for its length.
- [ ] Screenshots: the seven `ios-*.jpg` in `docs/app-store/screenshots/` into
      the **6.9-inch iPhone** slot, in their numbered order. The store makes every
      smaller iPhone's from them. No iPad set: the build is iPhone-only
      (`supportsTablet: false`), so an iPad runs it in its iPhone window, and
      the store asks for iPad screenshots only from apps built for iPad.
- [ ] **Age rating** questionnaire, answered as in
      [`children-and-selling.md`](children-and-selling.md): with child profiles,
      Parental controls is **Yes**, and the rest is as below. The result is
      **13+**: an account needs a birth month that makes its owner 13 or over,
      and a child under 13 learns only in a profile a parent makes, so the app
      is not in the Kids category.

  | Question | Answer | Why |
  |---|---|---|
  | Parental controls | Yes | parents link teens and manage child profiles |
  | Age assurance | No | the birth month is declared, not checked |
  | Unrestricted web access | No | links open the browser, nothing browses inside the app |
  | User-generated content | Yes | posts, comments, pictures, voice notes |
  | Social media | Yes | a feed with reactions and comments |
  | Social media disabled for users under 13 | No | child profiles have no social features, but the store means the age-range check, which 1.1.0 does not make |
  | Messaging and chat | Yes | direct messages and groups, never for child profiles |
  | Advertising | No | |
  | Realistic violence | Infrequent/Mild | the legends and the history behind them tell of killings and a massacre (Halabja), in words, never shown |
  | Profanity, horror, alcohol, medical, wellness, sexuality, cartoon or fantasy violence | None | the app's own content; what members post is moderated |
  | Gambling, simulated gambling | No | |
  | Contests | None | leagues pay Zêr, which is not money |
  | Loot boxes | No | a quest's chest is earned, never bought, and holds Zêr |
  | Shared location | No | a member's country is chosen by them, never read from the phone |
  | Dating and relationships | No | |

- [ ] **Availability**: every country and region except the **United States**
      (section 0), the closed countries (the **United Kingdom**, **Brazil**,
      **Indonesia**, **Vietnam** and **North Korea**:
      [`../privacy/regions.md`](../privacy/regions.md)), and **China
      mainland**: the country list names Taiwan, Palestine and Kurdistan as
      countries, which that storefront refuses.
- [ ] Export compliance: the build already declares
      `ITSAppUsesNonExemptEncryption = false` (only the system's HTTPS).
- [ ] Accessibility Nutrition Labels (optional): fill in only what was tried
      on a phone with the TestFlight build (section 6) — VoiceOver, larger
      text, dark interface, reduced motion — and leave the rest unanswered.

## 3. What the reviewer needs (App Review Information)

Most of the app sits behind an account, and a new account waits for an emailed
code. A reviewer cannot receive that code, so give them accounts that are
already through it.

- [ ] **Demo account 1**: an adult account (a birth month that makes it
      18 or over), email confirmed, with at least one friend, one group, a few
      posts in its feed, a letter on its window, a garden with something growing, and some Zêr
      to spend in the shop. Sign in with it on a phone once before submitting.
- [ ] **Demo account 2**: the friend, so that chat, gifts and a game against a
      person can be tried. Give it Hevalo+ from the admin console (the person's
      page), so it can host and play every game as often as the review needs. Put
      both sign-ins in the notes, never in this repository.
- [ ] **owner**: the contact the reviewer can reach (name, telephone, email),
      kept in App Store Connect only.
- [ ] Add to demo account 1 a child profile, with the family PIN in the notes
      (`children-and-selling.md`, App Review Information).
- [ ] Notes for the reviewer, in these words or close to them:

  > Hevalo is a Kurdish-learning app with a community. Guest mode ("Try it
  > first" on the first screen) opens lessons, the
  > dictionary and solo games. Each game has one free round a day, and joining
  > a friend's game is always free. Demo account 2 is a Hevalo+ member, so it
  > can play and host every game as often as you like.
  > Community features need an account; two are provided above.
  >
  > User-generated content (Guideline 1.2):
  > - Report: the "…" menu on any post, comment, message or group, and the
  >   "…" at the top of any profile → Report.
  > - Block: the "…" at the top of a profile → Block; the list is in
  >   Settings → Privacy and social → Blocked people.
  > - Messages, letters and group names pass a word filter when they are
  >   sent, posts and comments a spam check, and every picture is checked
  >   before anyone else sees it; reported content is reviewed by a person
  >   within 24 hours and removed, and the account that posted it is
  >   restricted or closed.
  > - Terms are agreed to at sign-up; they are in Settings → About →
  >   Terms of use.
  > - Contact: support@hevalo.app, also in Settings → Help and feedback → Contact support.
  >
  > Account deletion (Guideline 5.1.1(v)): Settings → Account → Delete account. It is
  > also offered on the email-code screen of a new account.
  >
  > Letters (pen pals): a learner can send one letter at a time to another
  > learner chosen at random, and only within the same age band (13–15,
  > 16–17, adults), and 13–15s get new pen pals only when a linked parent
  > allows letters. Letters carry no links or contact details, pass the same
  > word filter, and every letter can be reported and its writer blocked.
  > Direct messages are between friends only: two people who follow each
  > other. People under 18 are never told that somebody follows them. A group
  > chat with someone under 18 in it holds only
  > that person's friends, and a phone number, email, link or handle in a
  > chat with someone under 18 is held until a moderator has looked at it.
  >
  > The "How are you enjoying Hevalo?" stars are our own feedback form; they
  > never lead to the App Store, and the store's rating prompt is the system's.
  >
  > Sign in with Apple is offered wherever Google is.
  > Nothing is sold in this version: there are no in-app purchases.
  > The app has no advertising and no third-party analytics.
  >
  > Pictures (Guideline 5.1.2(i)): before a person's first picture is shared,
  > the app asks whether an AI service may check it against the rules first,
  > and says that only the picture is sent, never who they are. "Not now"
  > leaves pictures off; the privacy policy says more under "Decisions made
  > automatically".

  Then the child-profile paragraph from `children-and-selling.md` (App Review
  Information), without its selling paragraph. Say that pictures are checked
  automatically only while the picture checker is on (section 5).

## 4. Server settings (owner, on the hosting dashboard)

Nobody has signed in with Apple or Google on the live server yet (its logs
have no such request), so none of these has been proven by use. Check each on
the dashboard before submitting, and sign in once with Apple from the
TestFlight build (section 6).

- [ ] `APPLE_CLIENT_IDS` contains `app.hevalo.mobile`. Without it the server
      answers every Sign in with Apple with "not configured", the button the
      reviewer is most likely to try fails, and the app is rejected under 2.1.
- [ ] `APPLE_TEAM_ID` (`C66L2R2VX2`), `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`: the
      Sign in with Apple key. Without them a deleted account's Apple sign-in
      is not revoked with Apple, which the deletion guideline asks for. Set
      them before review: only sign-ins made after the key exists can be
      revoked.
- [ ] Email delivery works (the email service's key is set and the sending
      domain verified): a new email account cannot get past its code without
      it.
- [ ] Media storage works: a profile picture and a voice note upload from the
      TestFlight build.
- [ ] `GOOGLE_CLIENT_IDS` contains the web, iOS and Android client ids, and the
      build has `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and
      `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Without them the Google button is
      hidden, which is allowed, but it should be a choice.
- [ ] `IAP_PURCHASES_OFF` stays `true` for 1.1.0: the app shows no checkout.
      A child profile never shows prices, offers or a way to ask for them. The
      store keys, and turning it off, belong to the version that sells
      ([`children-and-selling.md`](children-and-selling.md)).
- [x] The evidence bucket (`S3_EVIDENCE_BUCKET`) is writable, so data exports
      and report evidence are kept off the public bucket. Done: the server's
      start-up log says "private storage ready".
- [x] The server's plan does not sleep (a paid instance, checked 13 November
      2026): a reviewer who meets a cold start of half a minute on the first
      screen reports the app as not loading.

## 5. Content and moderation

- [ ] Lessons are published (the course is all drafts until each lesson is
      reviewed and published in the admin).
- [x] Stories are published (seen on the live server in December 2026).
- [ ] The games that are listed have their content approved. The phone lists
      a game only once it can be played, so nothing in the build says "coming
      soon".
- [ ] Somebody reads the report queue in the admin every day from the day of
      launch. The promise in the review notes is 24 hours.
- [ ] Pictures: no picture is shown to anyone else before it is checked
      (`api/src/moderation/picture-checker.ts`). With the picture checker's key
      set on the server the check is automatic; without it every picture waits
      for a person on the admin's Picture checks page, and the server's
      start-up log says so. The phone's question before a first picture names
      an AI service, so the checker should be on for launch; if it is not,
      somebody clears that page several times a day.

## 6. The build

The build is made from `main`, so everything meant to ship is merged first.

```bash
cd mobile
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

The first build asks for the Apple account once and makes the certificates,
the provisioning profile and the push notification key itself.

- [ ] **owner**: once the app record exists, put its Apple ID (App Store
      Connect → App Information → Apple ID) next to the team id under
      `submit.production.ios` in `mobile/eas.json`, as `ascAppId`, so later
      submissions do not ask for it. The team id (`appleTeamId`) is already
      there, from the developer account's membership page.
- [ ] Links: the first build with `ios.associatedDomains` in `mobile/app.json`
      also switches on Associated Domains for the App ID. If it says the provisioning profile lacks that,
      remove the App Store profile with `npx eas-cli credentials` and build
      again, which makes a new one.
- [ ] Tried once on an iPad as well: App Review opens iPhone apps on an iPad,
      and every screen has to work in that window.

- [ ] A reviewer's walk before every submission, repeated until one finds
      nothing: every tab, every button on it, and each path below, on a
      simulator or the web build, fixing what breaks between rounds. Review
      checks that the app works and follows the rules, not whether it is
      good, so a dead button or a missing link fails it where a plain screen
      does not. The owner's own walk on TestFlight is the last gate.
- [ ] Installed from TestFlight on a real iPhone and walked through once:
      sign up, the emailed code, a lesson, a profile picture (the picture
      check question once, then the photo prompt),
      a voice note (microphone prompt, then refuse it once and see the app
      carry on), a post, a report, a block, notifications on, sign out,
      delete account.
- [ ] The same walk with the system text size at its largest, and once in a
      right-to-left language.
- [ ] Scan a friend code from Friends (camera prompt), and once more with the
      camera refused, to see the scanner offer the phone's settings.
- [ ] Take a photo from the "+" on Home, put it on the day, take another and
      make a post of it, and once more with the
      camera refused, to see it offer the phone's settings and the photos
      already on the phone.
- [ ] Opened once in airplane mode: the launch says the phone is offline and
      goes on by itself once the connection is back.
- [ ] A child profile made from Settings → Family, switched to, and back to the
      parent with the PIN.
- [ ] No in-app purchase products attached to the 1.1.0 submission.

### If the review comes back

- Answer in the Resolution Center the same day, saying what changed or why
  the app already meets the guideline; a clear answer often clears it within
  hours without a new build.
- Expedited review only for a real deadline: a fix for a crash in the live
  version, or a dated event such as the Newroz festival. It is limited, and
  asking without need costs the next real one.

## 7. The day it is approved

- [ ] The website stops saying the apps are coming: the hero line, the status
      line, About's "Coming next", the FAQ's "Is there an app?" and the
      footer's store column (`web/src/i18n/*`, keys `landing.hero.note`,
      `landing.status.app`, `about.next.apps`, `faq.app.a`, `footer.iosSoon`).
- [ ] `ios.appStoreUrl` in `mobile/app.json` is filled in, so "Rate Hevalo"
      appears in Settings and opens the store page; until then the row is not
      shown. The update screen's "Update now" uses the same address, and opens
      hevalo.app until it is set.
- [ ] Once a new version is live in a store, set it as the newest version in
      the console's App updates page so older apps offer it. Raise the oldest
      allowed version only when an old app must stop being used: anyone on an
      older one sees only the update screen until they update. Only builds from
      the first store release onwards can be asked.

## 8. Google Play (owner, after the iOS build is through)

The same build makes the Android app (`app.hevalo.mobile`). Play asks for
much of what the App Store does, in its own words.

- [ ] A Play Console developer account. Google offers organisation accounts
      to businesses with a D-U-N-S number, checked against the trade-register
      details (`shared/src/provider.ts`), and then shows Zagrosian as the
      developer; ask for the number for the eenmanszaak first. If Google does
      not take it, a personal account names the owner, as on the App Store.
- [ ] **Trader status**, declared in the Play Console's account details as soon
      as the account exists: a trader, since Hevalo sells in the EU, with the
      address, telephone number and email in `shared/src/provider.ts`. Google
      asks every developer for it by 1 February 2027 and may block updates or
      take the app down without it. From 1 March 2027 a trader's details stand
      on the store page, a personal account's address among them.
- [ ] **Push on Android**: Android phones get their notification token through
      Firebase. Create a Firebase project for `app.hevalo.mobile`, download its
      `google-services.json`, and add it to the build service as a file
      variable named `GOOGLE_SERVICES_JSON` (visibility: secret), so the build
      reads it without it ever being in this repository (`mobile/app.config.ts`).
      Then upload the Firebase service-account key (FCM V1) under the build
      service's credentials for Android. Without both, Android builds run but
      receive no reminders.
- [ ] **Google sign-in on Android**: the Android OAuth client in the Google
      Cloud project needs the SHA-1 of Play's app-signing key (Play Console →
      Test and release → App integrity), not only the upload key's. Without it
      the Google button fails on every phone that installed from Play.
- [ ] **owner**: a shared link, an invite or a friend code opens the app on an
      iPhone, through `web/public/.well-known/apple-app-site-association`. For
      Android to do the same, send the **SHA-256** of Play's app-signing key
      (the same page). It goes into `assetlinks.json` beside that file, and the
      addresses into `android.intentFilters` in `mobile/app.json`. Until then
      those links open the website there.
- [ ] Store listing: name, short description (80), full description (4000),
      in the languages of `listing.md`; the 512 × 512 icon
      (`play-icon.png`), the 1024 × 500 feature graphic and the seven phone
      screenshots, all in `docs/app-store/screenshots/` (`play-*.jpg`, in
      their numbered order).
- [ ] **Data safety** form, answered from [`privacy.md`](privacy.md) (its
      Google Play part names the two lines only Android adds): the same data,
      collected for the same purposes, encrypted in transit, none of it shared
      or sold, and deletion offered inside the app.
- [ ] **Account deletion** web address (asked for in the data safety form):
      `https://hevalo.app/privacy#rights`, whose "Your rights and choices"
      part says how to delete an account and what happens in the 14 days
      after. Anyone can also delete it on the website, under Settings,
      without the app.
- [ ] **Content rating** questionnaire (IARC), answered as in
      [`children-and-selling.md`](children-and-selling.md), with purchases of
      digital goods **no** for 1.1.0.
- [ ] **Target audience and content**: the age groups and the Families policy
      as in [`children-and-selling.md`](children-and-selling.md); child
      profiles make Hevalo an app for children as well as older people.
- [ ] The privacy policy address, the same as on iOS.
- [ ] **Countries / regions** (Production → Countries / regions): every one
      but the closed countries (the **United Kingdom**, **Brazil**,
      **Indonesia**, **Vietnam** and **North Korea**:
      [`../privacy/regions.md`](../privacy/regions.md)), and for now the
      **United States** (section 0).
- [ ] A closed test first: Play asks new personal accounts for twelve testers
      over fourteen days before production; an organisation account can go to
      production straight away, but one internal test round on real Android
      phones is still worth it (the walk in section 6).
- [ ] **The first build is uploaded by hand**: Play's publishing API, which
      the submit command uses, takes builds only for an app that already has
      one. Download the first `.aab` from the build service and upload it to
      the internal testing track in the Play Console; later builds go with the
      submit command below.
- [ ] **Payments profile** (only once something is sold): the business's ING
      account, entered by the owner in the Play Console's payments settings.
- [ ] **Google Play's 15% service fee**, set up in the same days: the first
      $1 million a year is charged at 15% once the developer account is in an
      account group in the Play Console, and that group lists every account
      the owner controls. Subscriptions are at 15% from the first day anyway.
- [ ] The day it is live: `android.playStoreUrl` in `mobile/app.json` is filled
      in, so "Rate Hevalo" appears on Android, and the website's store column
      lists Google Play.

```bash
cd mobile
npx eas-cli build --platform android --profile production
npx eas-cli submit --platform android --profile production
```

## Selling (Hevalo+ and Zêr)

Nothing is sold in 1.0.0 or 1.1.0. The checkout is in the build and stays
shut: purchases go through the store's own purchase sheet only (Guideline
3.1.1), only to known adults, and the server opens the checkout only once the
store credentials are set and `IAP_PURCHASES_OFF` is off. These are created in App Store Connect
first:

| Product | Type | Reference id | Price |
|---|---|---|---|
| Hevalo+ 1 month | auto-renewing subscription | `app.hevalo.plus.monthly` | €5.99 a month, with an introductory offer: 7 days free |
| Hevalo+ 12 months | auto-renewing subscription, same group | `app.hevalo.plus.yearly` | €34.99 a year, with an introductory offer: 7 days free |
| Hevalo+ 6 months | auto-renewing subscription, same group | `app.hevalo.plus.halfyear` | €20.99 every 6 months, with an introductory offer: 7 days free |
| Family monthly, up to 6 people | auto-renewing subscription, same group | `app.hevalo.family.monthly` | €8.99 a month |
| Family yearly, up to 6 people | auto-renewing subscription, same group | `app.hevalo.family.yearly` | €54.99 a year |
| 100 Zêr | consumable | `app.hevalo.zer.100` | €0.99 |
| 300 Zêr | consumable | `app.hevalo.zer.300` | €2.99 |
| 500 Zêr | consumable | `app.hevalo.zer.500` | €4.99 |

Each subscription is created with **multiseat purchases turned off** (the
subscription → Purchase Options → Edit → "No, don't allow multiseat
purchases"). The store turns them on by default, so a school or a company
could otherwise buy many seats of one plan and hand them out, and Hevalo has
no screen for a seat a learner was given, no school terms, and a rule that
only known adults buy, which a seat handed to a pupil would go around. Selling to schools is a later decision for the owner,
made together with those three.

The packs are shared `ZER_PACKS`; each product grants the Zêr its id names,
and the same price points serve the US store in dollars.
Zêr is the one currency: Gewher was folded into it at five Zêr to one, and
100 Zêr is one euro (or dollar). Every Zêr price in the apps and on the
website already shows what it is worth, "≈ €3" for 300 Zêr and "≈ €2.50" for
250 (shared `zerValue`); once the store's own price for the smallest pack is
known on the phone it is said in the reader's store currency instead. Only
Hevalo+ members earn Zêr; anyone can buy it.

Pricing and the legal links are where reviews most often stop a build, so every
plan shows the price it bills with its period ("€34.99 a year") as its
strongest price, what that comes to a month quieter beside it, and no price
struck through: a crossed-out price reads as one once charged. A price a
reviewer queries is confirmed in the Resolution Center as intended.

The paywall (the Hevalo+ page) shows the price, the period, that it renews
until cancelled, the introductory price and what follows it, and links to the
Terms and the Privacy Policy, with Restore Purchases under them; a member finds
"Manage subscription", to the store's own page, there and from Settings →
Account → Hevalo+. The privacy page's payments section says how paying works.
