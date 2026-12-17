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

Russia and Turkey stay open on purpose. EU sanctions on Russia reach its government and companies, not private learners; sell nothing to Russian organisations. Turkey's under-15 rule needs the e-Devlet age token, which a provider can check only once the Presidency of Cybersecurity shares its technical guide; Hevalo will ask for the guide later and builds the check once it has it.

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
   repository history before 16 December 2026) in all nine languages; check the Children’s code mapping in
   [`dpia.md`](dpia.md) and any age-check rules then in force.
2. Remove it from `CLOSED_REGIONS`, and put it back in both stores’ availability.
3. Update this page and the terms’ “Where Hevalo is offered”.
