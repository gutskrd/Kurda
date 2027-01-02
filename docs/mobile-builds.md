# Getting the app onto a phone

Two EAS profiles build the iOS app, and they behave completely differently once
installed. Picking the wrong one produces an error that looks like a bug in the
app and is not.

## Which one to install

**`preview` — the one you want to just use the app.**

```bash
npx eas-cli build --platform ios --profile preview
```

It is a release build: the JavaScript is compiled into the binary and
`EXPO_PUBLIC_API_URL` points at the live API. It needs no server, no Wi-Fi
setup and no laptop. Install it and open it.

**`development` — only for live-reloading while writing code.**

```bash
npx eas-cli build --platform ios --profile development   # needs Metro, see below
```

It sets `developmentClient: true`, which means the binary ships **without** a
JavaScript bundle and fetches one from a Metro dev server every time it opens.
With no server to fetch from it shows a red screen:

> Expected MIME-Type to be 'application/javascript' or 'text/javascript', but
> got 'text/html'.

That message means "I asked for my code and something handed me a web page". It
is the expected behaviour of a development build with nowhere to get its code
from — not a fault in the app.

Both profiles use the same bundle identifier (`app.hevalo.mobile`), so whichever
you install last replaces the other. Installing `preview` over a broken
development build is a clean fix.

## If you do want the development build

Metro has to be running, and the phone has to be able to reach it.

```bash
REACT_NATIVE_PACKAGER_HOSTNAME=<your-LAN-IP> npx expo start --dev-client
```

The hostname matters. Started without it, Metro serves a manifest containing:

```json
"hostUri": "127.0.0.1:8081",
"launchAsset": { "url": "http://127.0.0.1:8081/..." }
```

`127.0.0.1` means *this device*, so the phone asks itself for the bundle, gets
whatever is listening there, and lands on the same red screen. The phone also
has to be on the same network — on cellular it cannot reach a LAN address at
all.

Check what Metro is advertising before blaming the phone:

```bash
curl -s -H "expo-platform: ios" -H "Accept: multipart/mixed" http://127.0.0.1:8081/ | grep -o '"hostUri":"[^"]*"'
```

## The port 8081 collision

`.claude/launch.json` has a `mobile-web` entry that runs `expo start --web` on
**port 8081** — the same port a development client expects Metro on. It is
there so the app can be looked at in a browser during development, which is the
only way to see the phone's screens without a device.

It serves the correct JavaScript for real bundle paths, but answers any unknown
path with the web page, so it is easy to mistake for the cause of the red
screen. If a development build is misbehaving, stop it first and take it out of
the picture.

## What was drawn is remembered

The build remembers what each component drew and only draws again what changed
(`experiments.reactCompiler` in `mobile/app.json`; the tests run the same way,
see `mobile/vitest.config.ts`). It assumes that a component given the same
things says the same thing, so a few habits matter:

- The time is read with `useClock`, never with `Date.now()` while drawing: a
  page that read the clock itself would go on saying "5 min ago".
- Anything kept outside of components is read with `useSyncExternalStore`, and
  its answer is a new object whenever it changed.
- `ref.current` is not written while drawing. `useNewest(ref, value)` does it
  for handlers and effects, `useAnimated(from)` makes an animated value.
- A hook is named `use…`, also when it is kept in an object: it is known by
  its name alone.
- A worklet may hand a small function to a list (`pages.find((one) => …)`).
  Left alone, the build would take such a function out of the worklet, and the
  app would close as soon as the drawing thread called it.
  `mobile/babel.config.cjs` keeps it in, `builtWorklets.test.ts` checks that.

A component that breaks one of these is mostly left as it was written, which
is safe but slower. The clock is the exception: nothing notices it.

What the app takes from the shared workspace is asked of the very file that
holds it (`mobile/shared-names.cjs`). Code is woken where it is first used,
and the workspace's index would wake all it hands on, at every opening of the
app. Nothing is written differently for it: `import { … } from '@kurda/shared'`
stays the way to ask.

## Is a change really faster?

The machines the phone walks run on differ by up to a third, so two runs say
little about two versions. The Android walk can be started by hand with
`against`, the whole name of an older commit: it builds both, puts them on the
same phone in turns and measures how soon each opens, how much memory it holds
and how smoothly its pages turn (`mobile/look/android-turns.sh`).

Every Android walk ends by opening each page on its own and saying how long the
app's code and the phone's main thread worked for it, the busiest first, with a
trace of those (`mobile/look/android-survey.sh`). Lines beginning `memory, ` say what
the app's memory is made of at the start, after all pages, in the background, and once the phone asked for room.
The iPhone walk ends the same way (`mobile/look/iphone-survey.sh`), and also says how long the main thread goes on
working each second once a page stands.

Apple's own accessibility audit of every page (`mobile/look/iphone-audit.sh`) is started by hand, with `audit` ticked and a
walk's number in `flows`. It asks in light and dark, and with the phone's largest usual letters, about words too pale for
their ground, buttons too small for a finger, pictures without words and letters that are cut. `findings.txt` in the
artifact `iphone-macos-26-5` has a line to each: the look and the page, the kind, what Apple says, the part's name, its
words, and where it stands. A finding is a question, not a fault: a small picture inside a large button is named too.

To see where the time goes, start it with `profile`: the app writes down what
its own code does while it opens, and on the walks named in `flows`, with the
map that gives the file and line of each step
(`mobile/look/android-profile.sh`).
