# Hevalo's logo on its own days

The logo is Hevalo looking in from the side on leaf green, and that one never changes. On some days of the year it wears
another face inside the phone app: his portrait as always, with something happening to his face. The eight faces are painted
by `scripts/brand/moods.mjs`; `node scripts/generate-logo-moods.mjs` writes their pictures for the phone, the console and the
home screen.

| Face | What happens | Its days |
|---|---|---|
| `newroz` | his antlers burn like torches | 20–21 March |
| `yelda` | his cheeks are full of pomegranate | 20–21 December |
| `ziman` | his tongue is out, with an Ê on it (Kurdish Language Day) | 15 May |
| `ala` | the flag is painted on his cheeks (Flag Day) | 17 December |
| `behar` | blossom in his antlers, a butterfly on his nose | off until somebody chooses its days |
| `berf` | the first snow | off until somebody chooses its days |
| `xew` | fast asleep | only by hand |
| `sev` | a whole apple in his mouth, for something new to learn | only by hand |

## Inside the app

- The days are in the table `logo_days` and are set on the console's page **Logo days** (permission `logo.manage`): each face's
  days every year, one shown to everyone until a day, or one tried on one's own phone for a day. None of it needs a new
  version of the app.
- `GET /me` brings an account the times to come (`shared/src/logo-days.ts`). The phone keeps them and goes by its own calendar
  (`mobile/src/theme/dayLogo.ts`), so the face is right in every time zone and without a connection.
- The day's first opening starts on the usual logo, as the phone's own splash does, and takes on the day's face before the
  apple. Everywhere else the logo stands in the app (`theme/HevaloIcon.tsx`) it wears the day's face.
- A face the app does not know, being older than it, is left out.

## On the home screen

A phone lets an app wear only icons packed in it, so these come with a version of the app: Settings → Content and display →
**App icon**. The person chooses; the app never changes the icon by itself. `mobile/plugins/withLogoIcons.cjs` packs them and
`mobile/modules/hevalo-icon` puts them on. An iPhone changes the icon at once and says so. Android knows an app by the name
it is opened under, so each icon is such a name in the manifest, and it changes as the app is left.
