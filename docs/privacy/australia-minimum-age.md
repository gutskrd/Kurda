# Social media minimum age: self-assessment (Australia)

Since 10 December 2025, a provider of an age-restricted social media platform must take reasonable steps to stop
Australians under 16 from having accounts on it (Online Safety Act 2021, s. 63D). Each provider decides for itself
whether its service is one; eSafety publishes its views but does not declare services in or out. This is Hevalo's
decision and the reasons for it. It is kept with the business records and sent to eSafety if eSafety asks.

| | |
|---|---|
| Provider | Zagrosian (trading as Hevalo), Netherlands; details in `shared/src/provider.ts` |
| Service | Hevalo: the website hevalo.app and the Hevalo apps for iPhone and Android |
| Assessed | 19 December 2026 |
| Next review | 19 December 2027, and sooner on any trigger in section 6 |
| Answers eSafety | the owner, at the contact address in `shared/src/provider.ts` |
| Status | drafted; to be read, completed (section 5) and signed by the owner (section 8) |

## 1. The question

Is Hevalo an "age-restricted social media platform" (s. 63C)? A service is one when a significant purpose is to enable
online social interaction between end-users, end-users can link to or interact with each other, and they can post
material on it. Since 26 March 2026 the Online Safety (Age-Restricted Social Media Platforms) Amendment Rules 2026
also require an account-based recommender or one of the listed features used while signed in.

Hevalo meets those tests in part. Members post, comment, add friends and write to each other, and adults can pick a
For you order on the Home wall, which ranks posts. So the answer does not rest on those tests. It rests on the
exclusion in rule 5(1)(e) of the Online Safety (Age-Restricted Social Media Platforms) Rules 2025: a service whose
sole or primary purpose is supporting the education of its end-users is not an age-restricted social media platform.
A service may have other purposes beside its primary one.

## 2. Conclusion

**Hevalo is not an age-restricted social media platform.** Its primary purpose is teaching Kurdish, so it falls within
the education exclusion. Its other purposes serve that one: practising Kurdish with friends and family, sharing
writing in Kurdish, and playing Kurdish word games together.

## 3. Reasons

eSafety assesses a service as a whole. One test it suggests is whether people would keep using the service if the
features that let them interact were taken away. These are the points weighed:

| What was looked at | What Hevalo shows |
|---|---|
| What the service is built around | The lesson road (units, review mixed into every lesson, difficulty that follows each learner), stories with glosses, the dictionary, the alphabet, proverbs and riddles, and word games built from Hevalo's own Kurdish words, stories and proverbs. The garden, streaks, quests and leagues are rewarded by learning (lessons, practice, stories and the word games), never by posting (`shared/src/quests.ts`, `api/src/xp/rules.ts`). |
| The first thing a newcomer does | A first lesson, before making an account, on the website and on the phone. The welcome flow then asks which Kurdish to learn, where to start and when to learn. |
| Without the social parts | Everything a learner does each day still works: lessons, review, stories, the dictionary, solo games, streaks and the garden. Many people already use Hevalo this way: children's profiles (6 to 12), which have no social parts at all; under-15s in Turkey, and in Greece from 1 January 2027; under-18s in the United Arab Emirates and Azerbaijan; and everyone in Mississippi, Tennessee and Georgia, where Hevalo is for learning only (`shared/src/country-rules.ts`). |
| How it is presented | Named "Hevalo: Learn Kurdish", with its App Store listing set up under Education (`docs/app-store/launch.md`); the front page reads "Learn Kurdish with a friend." with "Start learning Kurdish" as its first button; the terms call Hevalo "a community for learning". |
| How it earns | Learning is free. There are no ads, and no data is sold. Hevalo+ sells comfort, looks, family, hosting and more than one round of each game a day, never learning itself (`docs/money/hevalo-plus.md`). Income does not depend on time spent on the wall. |
| What the social parts are for | Using Kurdish with real people: stories, poems and pictures on the wall, letters to a pen pal of the same age band, games opened with a code, and learning circles with weekly goals. |
| Where members land | Signed-in members open on Home. At the top of Home is the day's learning row: the streak, the day's quests and one button to the next lesson. The wall is below it. |
| How it is used | The numbers in section 5. |

The For you order is the one place where Hevalo has the kind of feature the 2026 amendment names. It ranks posts only
by freshness, hearts, comments and friends, and on the phone's Home by how many adults a post was shown to and by what an adult turned down; never by how
long someone looked (`api/src/feed/forYou.ts`, `api/src/feed/homeOrder.ts`). Minors start on Newest, and Australians under 16 never get it (section 4).

## 4. What Hevalo does for Australians under 16

eSafety gives features switched off by age little weight when it judges a service's purpose. These measures are kept
for safety, not as the reason for the conclusion, and they also keep the features the minimum age aims at away from
Australian teens:

- **Under 13:** no account of their own. A parent may make a child profile (6 to 12), with no posts, messages,
  friends, letters or rankings (`docs/privacy/children.md`).
- **13 to 15 in Australia:** the Home wall reads newest first, shows only the last seven days and then ends, with no
  ranking and no endless scroll. Letters to new pen pals are closed (`shared/src/country-rules.ts`, `AU`;
  `api/src/feed/routes.ts`, `api/src/feed/home.ts`).
- **Every minor, everywhere:**
  - profiles are friends-only under 16;
  - minors are never told that somebody follows them, and are never suggested or found in search;
  - messages go only to friends, and groups hold only a minor's own friends;
  - games with people they do not know stay within their age band, and contact details are refused in what anyone
    writes;
  - no notifications at night (21:00 to 07:00 under 16) and no marketing notifications.

  The full record is `docs/privacy/online-safety-assessments.md`, section 1.

## 5. Evidence at signing

From the admin console, Analytics, **Learning beside posting**, over the last 90 days. A learner day is one person
finishing a lesson, practice or story on a day; a posting day is one person posting or commenting on a day.

| | |
|---|---|
| Learner days | ________ |
| Posting days | ________ (____ % of the learner days) |
| Active in a month (same page, Active in a month) | ________ |

## 6. What would change the answer

Review this assessment, and sign it again, when any of these happens:

- posting days pass one quarter of learner days over 90 days;
- a new way for people to reach each other, or a new feed or order on the wall;
- the rules or eSafety's guidance change, or eSafety names a learning service like Hevalo as age-restricted;
- eSafety writes to Hevalo.

If eSafety writes, answer within the time its notice sets: failing to answer a notice is an offence in itself. Send
this assessment with the numbers in section 5.

If eSafety's view is that Hevalo is age-restricted, the steps are already prepared:

1. Raise Australia's own-account age to 16 in `SIGNUP_AGES` (`shared/src/country-rules.ts`), so new sign-ups under 16
   are refused.
2. Tell Australian account holders under 16, offer them their data, and close their accounts.
3. Update this page and `docs/privacy/regions.md`.

## 7. Other Australian rules, for the record

- **Online safety industry codes** (age-restricted material, applying since 9 March 2026): the heavier duties, such
  as age assurance, fall on services that allow pornography, self-harm or high-impact violence material. Hevalo's
  terms ban all three and they are removed when reported or found, so its duties are the baseline ones: terms,
  reporting tools and answering complaints.
- **Children's Online Privacy Code** (from 10 December 2027): it binds APP entities under the Privacy Act 1988. A
  business with annual turnover of AUD 3 million or less, and not related to a larger one, is not an APP entity.
  Check again if turnover nears that figure or the small-business exemption changes.

## 8. Sign-off

I have read this assessment, checked it against Hevalo as it is today, and agree with its conclusion.

| | |
|---|---|
| Name | ______________________________ |
| Role | Owner, Zagrosian (trading as Hevalo) |
| Signature | ______________________________ |
| Date | ______________________________ |

## Sources

- Online Safety Act 2021 (Cth), ss. 63C and 63D.
- Online Safety (Age-Restricted Social Media Platforms) Rules 2025 (F2025L00889), rule 5(1)(e), and its Explanatory
  Statement.
- Online Safety (Age-Restricted Social Media Platforms) Amendment Rules 2026 (F2026L00370).
- eSafety: "How to assess if a service is an age-restricted social media platform"; "What do the social media age
  restrictions mean for educators?"; "Which platforms are age-restricted?".
- OAIC: "Children's Online Privacy Code: services bound by the Code".
