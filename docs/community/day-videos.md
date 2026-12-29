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
2. `POST /roj` with the video's id shares it. ffmpeg (`api/src/media/video.ts`) reads it, refuses what is too long or no H.264
   video, and writes the file anew without the place and the phone it was recorded on. Picture and sound stay as they were.
3. Ten pictures spread over it go through the same check as any picture (`docs/security/image-scanning.md`). Its writer sees
   "being checked" meanwhile. One video is worked on at a time, and a sweep every minute takes up what a restart left behind.
4. When it is fine it moves to the public bucket, and its 24 hours begin then.

A video is watched through once by a person before it goes up while somebody is new to it (`ROJ_VIDEOS_SEEN_FIRST`, their first
three) or when the check is unsure of a picture: no service understands what is said in Kurdish well enough.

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
