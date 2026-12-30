# Videos on somebody's day

A video of up to 15 seconds on "My day", beside photos, Rûbirû and words (`shared/src/roj-video.ts`). Everybody the day is for
can watch it. Who can share one is a switch on the console's page **Videos** (permission `videos.manage`), so it changes
without a new version of the app:

| `video_settings.posted_by` | Who can share |
|---|---|
| `nobody` | nobody; the app offers no videos |
| `plus` (as it starts) | Hevalo+ members who are known to be adults |
| `everyone` | everybody known to be an adult |

One person shares up to five a day, within the day's twenty.

## From the phone to a friend

1. `POST /roj/videos` answers with a signed link, and the phone puts its file (12 MB at most) straight into private storage.
   `PUT /roj/videos/:id` takes it by way of the server where the link cannot be reached.
2. `POST /roj` with the video's id shares it. ffmpeg (`api/src/media/video.ts`) reads it, refuses what is too long or no video
   a phone records, and writes the file anew without the place and the phone it was recorded on. The pictures (H.264, or HEVC
   where a phone's maker prefers it) stay as they were; a sound other than AAC, which some Android phones record, becomes AAC.
3. Ten pictures spread over it go through the same check as any picture (`docs/security/image-scanning.md`). Its writer sees
   "being checked" meanwhile. One video is worked on at a time, and a sweep every minute takes up what a restart left behind.
4. When it is fine it moves to the public bucket, and its 24 hours begin then.

A video is watched through once by a person before it goes up while somebody is new to it (`ROJ_VIDEOS_SEEN_FIRST`, their first
three) or when the check is unsure of a picture: no service understands what is said in Kurdish well enough.

## On the phone

- **Recording** (`mobile/src/roj/film/FilmLens.tsx`): the camera's choice Video, one tap to begin and one to end, and it ends by
  itself at 15 seconds; the ring round the button shows how much is left. 720p at about 2 Mbit/s, so it goes up in seconds.
  Without the microphone it is a video without a sound. What is recorded is chosen each time: the camera does not open on Video.
- **Who sees the choice**: whoever may share one, and an adult who could with Hevalo+, for whom it opens the Hevalo+ page.
- **Watching** (`film/RojFilm.tsx`): it plays by itself, with the switch in Settings → Sounds for whoever does not want that. For
  somebody under 18, or of unknown age, it waits for a tap. The bar at the top runs as long as the video. Its sound follows the
  one choice the voices of posts have, is over the moment the page is left, and is never on for two at once.
- **While it is made ready** its writer sees its first picture and "being made ready". The phone asks again after 8, 20 and 60
  seconds, so it is there without a pull.
- **Practice walks**: `mobile/look/flows/40-video.yaml` plays a friend's video on both phones, `41-record.yaml` records one on the
  Android phone, whose camera is a pretended one, and opens it on one's own day.

## On For You

A video, like any day shared with everyone, comes by now and then between the posts of For You, for grown-ups who do not follow
its writer (`docs/community/library.md`, "Days between the posts"). There it begins again when it ends. How much of it was
watched is told when its page is left.

## The console's page

Each video of the last 30 days with how many people saw it, saw its end, reacted (all of them, and 😍 alone) and passed it on in
a chat, in the order and for the days that are asked for. The numbers are counted when the page is read; nothing is stored for
them. Watching one to its end there marks it as watched by the team, and **Hide it** takes it from everybody until it is decided
on Picture checks.

Two marks are there for a contest:

- **From new accounts**: reactions by accounts under seven days old. Bought reactions usually come from such accounts.
- **Reacted to videos by … others**: how many other people's videos its writer reacted to in the same days, with a tick from ten.

## What it costs

A video is about 4 MB. Its ten pictures cost about $0.003 to check, storing it for 30 days next to nothing, and watching it is
free from the media address, since the CDN in front of the bucket does not charge for what goes out.
