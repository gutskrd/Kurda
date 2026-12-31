# Countries Hevalo is not offered in

Hevalo is offered from the Netherlands to learners almost everywhere. Where a country's rules ask for more than a
one-person business can carry yet, Hevalo is closed there instead of half-following them. The list lives in
`shared/src/regions.ts` (`CLOSED_REGIONS`) and every part of Hevalo reads it from there.

## Closed now

| Country | Closed since | Why |
|---|---|---|
| United Kingdom (`GB`) | 16 December 2026 | UK GDPR art. 3(2) reaches a service that tracks the learning of people in the UK, and art. 27 then asks a non-UK business to appoint a representative there; the "occasional" exemption does not fit daily processing that includes children’s data. The Online Safety Act adds yearly written assessments, a UK section in the terms and Ofcom’s codes, and the Children’s code and the coming age-check rules apply too. Closed until those can be met properly. |
| Brazil (`BR`) | 17 December 2026 | The ECA Digital (Law 15.211/2025, in force since 17 March 2026) reaches any digital service children in Brazil are likely to use. It asks for age checks that do not rest on a typed date, accounts of under-16s linked to a parent, and parental supervision tools, and the stores add age rules of their own there from January 2027. Closed until Hevalo has a store or other checked age signal. |
| Indonesia (`ID`) | 17 December 2026 | PP Tunas (Government Regulation 17/2025) covers every platform children use; a platform that has not filed its self-assessment by 31 December 2026 is treated as high-risk and may not serve under-16s. Every foreign private operator must also register as an electronic system operator (PSE), and unregistered services are blocked. Registering and assessing in Indonesian is not proportionate for the audience there. |
| Vietnam (`VN`) | 17 December 2026 | Decree 147/2024 (in force since 25 December 2024) lets only accounts verified with a Vietnamese phone or ID number post or comment, and has parents register the accounts of under-16s. Hevalo can do neither. |
| North Korea (`KP`) | 17 December 2026 | EU sanctions (Regulation 2017/1509) ban providing computer and related services to persons in North Korea; breaking them is an offence under the Dutch Sanctions Act. Not a closure that rules can lift: it lasts as long as the sanctions. |

Jersey, Guernsey and the Isle of Man are not part of the United Kingdom and stay open.

Russia and Turkey stay open on purpose. EU sanctions on Russia reach its government and companies, not private learners; sell nothing to Russian organisations. Turkey keeps everything social closed to under-15s (next section). Its law also asks for the age to be checked with the e-Devlet age token, which a provider can read only once the Presidency of Cybersecurity shares its technical guide; Hevalo will ask for the guide and build that check once it has it. Until then the age is the month the member gave, as everywhere else.

## Open, with rules by age

In some countries Hevalo is offered, but the law sets a later age for the parts where people reach each other, or a
higher age for an account of one’s own. These rules live in `shared/src/country-rules.ts` (`SOCIAL_RULES`,
`SIGNUP_AGES`); the server enforces them and both apps read them from there. Learning (lessons, solo games, stories,
the dictionary and the garden) never closes. “Social” below means messages and groups, letters, posts and comments,
online games, and finding and adding friends: the same parts a linked parent can switch off.

| Country | Who | What is closed | Since | Why |
|---|---|---|---|---|
| Turkey (`TR`) | under 15 | everything social | in force | Law 5651 as amended by Law 7578 (2026): social network providers may not serve under-15s. New accounts since 1 November 2026, existing ones by 31 March 2027; applied to every account now. |
| Greece (`GR`) | under 15 | everything social | 1 January 2027 | The minimum age of 15 for online social networking: profiles, posts, comments, likes and followers, with existing under-15 accounts locked. |
| United Arab Emirates (`AE`) | under 18 | everything social | in force | The Child Digital Safety Law and its resolution: no social accounts under 15 and restricted ones to 18, parental consent or not. Learning stays. |
| Azerbaijan (`AZ`) | under 18 | everything social | in force | The under-16 ban, with a guardian’s consent required to 18. Applied before it starts. |
| Australia (`AU`) | 13 to 15 | letters to new pen pals; the Home wall reads newest first and ends after the last few days | in force | The social media minimum age excludes services whose sole or primary purpose is education, but not ones with an endless feed. Hevalo keeps to the education side: teens already message only friends and their profiles stay friends-only. The owner signs the primary-purpose self-assessment ([`australia-minimum-age.md`](australia-minimum-age.md)). |
| South Korea (`KR`) | under 14 | everything social, unless a parent is linked | in force | PIPA art. 22-2: a legal representative’s consent below 14. A linked parent is that consent. |
| Canada (`CA`) | under 14 | everything social, unless a parent is linked | in force | Quebec’s Law 25 asks for a parent’s consent below 14; the province cannot be told from the network, so it applies across Canada. |
| India (`IN`) | under 18 | everything social, unless a parent is linked | 13 May 2027 | The Digital Personal Data Protection Act treats everyone under 18 as a child and asks for a parent’s verifiable consent. |
| Mississippi (`US-MS`) | everyone | everything social | in force | HB 1126 asks a social service to check the age of every account holder and to have a parent consent below 18. Hevalo has no checked age, so it is for learning only there. |
| Tennessee (`US-TN`) | everyone | everything social | in force | HB 1891 asks for a checked age for every account holder and a parent’s verified consent below 18. Learning only, as in Mississippi. |
| Georgia (`US-GA`) | everyone | everything social | in force | SB 351 asks for a checked age for every account holder and a parent’s consent below 16. Learning only, as in Mississippi. |

And the youngest age for an account of one’s own:

| Country | Own account from | Below that | Since |
|---|---|---|---|
| South Korea, Canada | 14 | a parent can make a child profile for a 13-year-old, and turn it into the teen’s own account with the parent linked | in force |
| India | 18 | no account; a parent’s child profile stays for 6 to 12, and its conversion at 13 keeps the parent linked | 13 May 2027 |

India takes the simpler of the two ways the law allows: no account of one’s own under 18, rather than a verified
parent’s consent with the For you ranking switched off for those teens.

The three US states close the social parts for everyone, at every age and without a known birth month, because the
duty there is a checked age for every account holder and Hevalo checks none. A child profile was never social, and
lessons, stories, games and the garden stay open. The rest of the United States is unaffected.

Iran stays open with nothing changed: sell nothing to Iranian organisations, as the sanctions ask. Italy (a parent-
managed account below 14 or 15, reportedly approved on 16 December 2026) is watched: nothing changes there until the
law is published and its start date is known.

**How it works.**
- **Where:** the country the network company’s edge names on each request (`cf-ipcountry`), never the flag a member
  picks for their profile. The account keeps the last one it was used from (`users.seen_country`, set in
  `api/src/plugins/auth.ts`), so a rule still holds on a request that arrives without a country. A VPN gets around it,
  as it does for every service.
- **State:** only in a country with state rules. The server takes the region the hosting platform’s edge passes on
  (`cf-region-code`) when there is one; the proxy-chain line it logs after it starts (`cfRegionCode`) says whether it
  does. Otherwise the website’s own edge answers `GET /place` with the state of the visit (`web/src/worker.ts`), and
  both apps pass it on with `PUT /me/place` at sign-in and when they come back after an hour. Only a state a rule
  names is kept (`users.seen_subdivision`); any other state is stored as nothing.
- **Age:** the birth month the member gave, recomputed on every request, so a part opens on the birthday by itself.
- **Server:** a closed part answers `403 CLOSED_HERE` with the age it opens at, or no age where it is closed for
  everyone (`api/src/parental/supervision.ts`);
  people under a closed rule are left out of search, suggestions, rankings and other people’s walls, and their posts
  and comments are hidden from others (`closedHereSql`). A sign-up below a country’s age answers
  `403 UNDER_MINIMUM_AGE` with that age, and the device keeps the answer for 30 days as it does at 13.
- **Apps:** in place of what is closed, one calm sentence that names the age it opens at, or says Hevalo is for
  learning only there, and a way to connect a parent where a parent opens it (`HereNote` on the website,
  `ParentalNote` on the phone). `/me` tells both apps the rule through `here`.

**Changing a rule.** Change the row in `shared/src/country-rules.ts` and its test, then this page. A rule with a start
date (`from`) begins on that day by itself; nothing needs to ship on the day.

## What closed means

- **Website** (`web/src/worker.ts`): a visit from a closed country, as the network company’s edge names it, is served
  a page marked closed, never cached and not indexed. The app shows a notice instead of any page
  (`web/src/region/RegionGate.tsx`); only the privacy policy, the terms and the copyright form stay open, and the
  notice gives the learners’ address for anyone who already has an account.
- **Server** (`api/src/auth/routes.ts`): new accounts are refused with `451 REGION_UNAVAILABLE` (sign-up, a guest
  lesson, keeping a guest’s progress, and a first sign-in with Apple or Google), and each refusal is written to the
  Security log as `signup.rejected`. It relies on the country the hosting platform’s edge passes on (`cf-ipcountry`);
  the proxy-chain line the server logs once after it starts (`cfIpCountry`) says whether it does. Existing accounts
  may still sign in, so a learner on holiday is not locked out.
- **Stores**: the country is left out of the app’s availability in App Store Connect and the Play Console
  (`docs/app-store/launch.md`).
- **Terms**: “Where Hevalo is offered” (`terms.regions.*`) says the same to everyone.

A VPN gets around any of this, as it does for every service; the duty is to not offer or target the country, which
this does.

## Reopening a country

1. Meet its rules first (the table above says what they are). For the United Kingdom: appoint a UK representative and name them in the privacy policy and
   in [`records-of-processing.md`](records-of-processing.md); pay the ICO data protection fee; review and sign
   [`online-safety-assessments.md`](online-safety-assessments.md); bring back the terms’ UK section (in the
   repository history before 16 December 2026) in every app language; check the Children’s code mapping in
   [`dpia.md`](dpia.md) and any age-check rules then in force.
2. Remove it from `CLOSED_REGIONS`, and put it back in both stores’ availability.
3. Update this page and the terms’ “Where Hevalo is offered”.
