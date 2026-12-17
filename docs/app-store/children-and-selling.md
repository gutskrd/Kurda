# Store answers for the version with child profiles and Hevalo+

What to change in App Store Connect and the Google Play Console for child profiles and families, and later for
Hevalo+ and Zêr. Version 1.1.0 has child profiles and sells nothing: fill in the children's answers for it, and leave
every part marked **when selling** for the version that sells. Everything not named here stays as in
[`launch.md`](launch.md). The reasons behind the
children’s answers are in [`../privacy/children.md`](../privacy/children.md). Fill these in on the day that version is
submitted, not before: the answers must describe the build under review.

## App Store Connect

### Age rating (App Information → Age Rating → Edit)

| Question | Answer | Why |
|---|---|---|
| Parental controls | **Yes** | parents link teens and manage child profiles: daily time, bedtime, what a teen may use |
| Age assurance | No | the birth month is declared, not checked |
| Unrestricted web access | No | |
| User-generated content | Yes | posts, comments, pictures, voice notes |
| Social media | Yes | the feed |
| Social media disabled for users under 13 | No | Apple means its age-range check, which this version does not make; child profiles have no social features all the same |
| Messaging and chat | Yes | direct messages and groups (never for child profiles) |
| Shared location | No | |
| Advertising | No | |
| Profanity, horror, alcohol, drugs, medical, wellness, sexuality, guns | None | |
| Cartoon or fantasy violence | None | |
| Realistic violence | Infrequent | the legends and the history behind them tell of killings and of Halabja, in words |
| Dating and relationships | No | |
| Gambling | No | Zêr can never be turned into money |
| Simulated gambling | None | |
| Contests | None | leagues and quiz nights reward Zêr, never money or goods |
| Loot boxes | No | nothing random is sold; quest chests are earned |

The result stays **13+**: social media and the history put it there. Do not choose “Made for Kids” and do not
override the rating. What this means for families: a child can use Hevalo on a parent’s phone at any time; on a
child’s own iPhone, a parent who limits apps by age in Screen Time allows 13+ apps or allows Hevalo by name.

### App Privacy (App Privacy → Edit)

No change: every type is already declared in [`privacy.md`](privacy.md), including Purchases → Purchase History.
Child profiles add no new type (a nickname is Name, the birth month is Other Data, learning is Product Interaction).
“Data used to track you”: still none.

### In-App Purchases and Subscriptions (when selling)

Created from the list that comes with the purchase build (the plans and Zêr packs in
[`../money/hevalo-plus.md`](../money/hevalo-plus.md)). The Paid Apps agreement, with bank and tax details, must be
active first (`launch.md`, section 1).

| Product | Type | Reference id | Price |
|---|---|---|---|
| Hevalo+ 1 month | auto-renewing subscription | `app.hevalo.plus.monthly` | €12.49, first 7 days free |
| Hevalo+ 12 months | auto-renewing subscription | `app.hevalo.plus.yearly` | €77.99, first 7 days free |
| Hevalo+ 6 months | auto-renewing subscription | `app.hevalo.plus.halfyear` | €46.99, first 7 days free |
| Family monthly, up to 6 people | auto-renewing subscription | `app.hevalo.family.monthly` | €19.99 |
| Family yearly, up to 6 people | auto-renewing subscription | `app.hevalo.family.yearly` | €179.99 |
| 100 Zêr | consumable | `app.hevalo.zer.100` | €0.99 |
| 500 Zêr | consumable | `app.hevalo.zer.500` | €4.99 |
| 1,000 Zêr + 100 bonus | consumable | `app.hevalo.zer.1100` | €9.99 |
| 2,000 Zêr + 400 bonus | consumable | `app.hevalo.zer.2400` | €19.99 |
| 5,000 Zêr + 1,500 bonus | consumable | `app.hevalo.zer.6500` | €49.99 |

100 Zêr is one euro, or one dollar in the US store, at the same price points.

The server checks every purchase with Apple before anything is granted, and the products must keep these ids. To let
it do that (the owner sets these up; nothing here is in the repository):

1. **The In-App Purchase key.** Users and Access → Integrations → In-App Purchase → generate a key. The issuer id
   shown above the keys, the key's id and the downloaded `.p8` go into the API's `APPLE_IAP_ISSUER_ID`,
   `APPLE_IAP_KEY_ID` and `APPLE_IAP_PRIVATE_KEY` on the hosting dashboard (the `.p8` on one line, `\n` for each
   line break). The Sign in with Apple key is a different key and stays where it is.
2. **Server notifications.** App Information → App Store Server Notifications → Version 2, for both the production
   and the sandbox address: `https://<api host>/iap/notifications/apple?token=<IAP_NOTIFICATION_TOKEN>`, the token
   being 24 or more random characters also set on the dashboard. Renewals, lapses and refunds then reach the server,
   which asks Apple about each before acting.
3. **Family Sharing** stays off for the subscriptions: Hevalo's own family plan covers a family, and a subscription
   shared by the store would belong to nobody's Hevalo account.
4. **Sandbox testers** for the team. Reviewers and testers buy with test money on the live app; the server accepts
   that only for the Hevalo usernames listed in `IAP_SANDBOX_ACCOUNTS` (the review demo accounts and the team's own).
5. On the dashboard, `IAP_PURCHASES_OFF` goes to `false` (in `render.yaml`) once the keys above are set; until then
   the phone app shows no checkout at all. Each store opens on its own: with Apple's keys alone the iPhone app sells,
   and the Android app keeps its checkout shut until the Play service account is set too.

### App Review Information

- Keep the two demo accounts, and add to demo account 1 a child profile, with the family PIN written in the notes.
  When selling, demo account 1's username goes into `IAP_SANDBOX_ACCOUNTS`, so the reviewer's test purchases land.
- Add to the notes the second paragraph below, and the first one only when selling:

  > Zêr packs and Hevalo+ are sold in the app through the App Store, only to accounts of 18 or over: Profile → Shop
  > shows the packs and Hevalo+, and the Hevalo+ page has Restore Purchases, Manage subscription, the renewal terms
  > and the Terms and Privacy links. Nobody under 18, and no child profile, is shown anything to buy.

  > Children under 13 cannot make an account. A parent can make a child profile (ages 6 to 12) in Settings → Family;
  > the parent consents on that screen and gets a confirmation email. A child profile is learning only: no chat,
  > posts, friends, letters, rankings, uploads or purchases. Online, a child plays only games where nobody writes to
  > anyone, hosted by the family unless the parent allows open games, and is shown to others as “Player N”. Switch to it from
  > Settings → Family → the child; the family PIN in these notes returns to the parent. Hevalo has no ads and no
  > third-party analytics, and children’s data is used only to run their learning.

### Availability

Unchanged: still without the United States until the age-range check is built (`launch.md`, section 0), and without
the countries Hevalo is not offered in (the United Kingdom, Brazil, Indonesia, Vietnam and North Korea:
[`../privacy/regions.md`](../privacy/regions.md)), on Google Play too.

## Google Play Console (Policy → App content)

### Target audience and content

- Target age groups: **6–8, 9–12, 13–15, 16–17, 18 and over**. Not “5 and under”.
- This puts Hevalo under the **Families policy** as an app for children and older people. What it asks, and how
  Hevalo meets it:
  - a neutral age question: sign-up asks the age and month with nothing chosen beforehand, and anyone under 13 is
    sent to a parent;
  - no advertising id or device identifiers sent from children: the advertising-id permission is blocked in the
    build, and Hevalo uses no advertising or analytics libraries;
  - no ads: none anywhere;
  - children’s data disclosed and handled lawfully: the privacy page’s “Children” part;
  - no anonymous chat for children: children cannot chat at all, and chat is never anonymous.
- Tick the box agreeing to the Families policy. Leave “Teacher Approved” alone.

### Ads

“No, my app does not contain ads.”

### Content rating (IARC questionnaire)

Category **Reference, News, or Educational**. Answers:

- Violence: only described in words, in a historical or folk-tale setting; nothing shown.
- Sexuality, language, drugs, gambling, crude humour: none.
- Users can interact or exchange content: **yes** (messages, posts, groups).
- Shares the user’s location with others: no.
- Allows purchases of digital goods: **no** for 1.1.0; **yes** when selling (Hevalo+ and Zêr).
- Random items bought with real money: no.

### Data safety

As in [`privacy.md`](privacy.md), with these lines added or confirmed:

- Financial info → **Purchase history** (when selling): collected, not shared, optional (only when someone buys),
  for App functionality.
- Personal info → Name, Email address, User IDs; Other info (birth month and year): unchanged.
- Data is encrypted in transit: yes.
- People can ask for their data to be deleted: yes, in the app, and at `https://hevalo.app/privacy#rights`.
- Account deletion web address: `https://hevalo.app/privacy#rights`.

### Monetisation (when selling)

Products created in the Play Console from the same list as on iOS; the payments profile with the business’s bank
account must be set up first (`launch.md`, section 8). The packs are in-app products (the app consumes them once the
server has granted them); each plan is a subscription with one auto-renewing base plan, the monthly one with its
first-month offer. Then:

1. **The service account.** Setup → API access: link a Google Cloud project, enable the Google Play Android Developer
   API there, create a service account and a JSON key for it. In Users and permissions, invite the account's email
   with “View financial data” and “Manage orders and subscriptions” for Hevalo. The JSON key (as is, or base64) goes
   into `GOOGLE_PLAY_SERVICE_ACCOUNT` on the hosting dashboard.
2. **Real-time developer notifications.** In that Cloud project, a Pub/Sub topic with the publisher role granted to
   `google-play-developer-notifications@system.gserviceaccount.com`, and a push subscription to
   `https://<api host>/iap/notifications/google?token=<IAP_NOTIFICATION_TOKEN>`. Monetisation setup → Real-time
   developer notifications: that topic, then “Send test notification”.
3. **License testers** (Setup → License testing) for the team and the reviewers, whose Hevalo usernames are listed in
   `IAP_SANDBOX_ACCOUNTS` as on iOS.

## Before pressing Submit on either store

- [ ] The privacy page with its “Children” part is live on hevalo.app.
- [ ] The data processing agreement of each provider is downloaded and kept (hosting, website and storage, email,
      notifications, picture checks); most are part of their terms.
- [ ] Nothing marked **when selling** is filled in for 1.1.0, and no in-app products are attached to it.
- [ ] The checklist at the end of [`../privacy/children.md`](../privacy/children.md) is ticked.
