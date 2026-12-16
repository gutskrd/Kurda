# Countries Hevalo is not offered in

Hevalo is offered from the Netherlands to learners almost everywhere. Where a country's rules ask for more than a
one-person business can carry yet, Hevalo is closed there instead of half-following them. The list lives in
`shared/src/regions.ts` (`CLOSED_REGIONS`) and every part of Hevalo reads it from there.

## Closed now

| Country | Closed since | Why |
|---|---|---|
| United Kingdom (`GB`) | 16 December 2026 | UK GDPR art. 3(2) reaches a service that tracks the learning of people in the UK, and art. 27 then asks a non-UK business to appoint a representative there; the "occasional" exemption does not fit daily processing that includes children’s data. The Online Safety Act adds yearly written assessments, a UK section in the terms and Ofcom’s codes, and the Children’s code and the coming age-check rules apply too. Closed until those can be met properly. |

Jersey, Guernsey and the Isle of Man are not part of the United Kingdom and stay open.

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

1. Meet its rules first. For the United Kingdom: appoint a UK representative and name them in the privacy policy and
   in [`records-of-processing.md`](records-of-processing.md); pay the ICO data protection fee; review and sign
   [`online-safety-assessments.md`](online-safety-assessments.md); bring back the terms’ UK section (in the
   repository history before 16 December 2026) in all nine languages; check the Children’s code mapping in
   [`dpia.md`](dpia.md) and any age-check rules then in force.
2. Remove it from `CLOSED_REGIONS`, and put it back in both stores’ availability.
3. Update this page and the terms’ “Where Hevalo is offered”.
