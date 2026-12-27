# Notifications

How Hevalo decides what to push, and when it stays quiet.

## Learning reminders

One switch in settings, **Learning reminders** (`notification_prefs.streak`), covers every reminder below. It starts
on for adults and off for minors and accounts of unknown age, who must turn it on themselves. A reminder only goes to
a phone signed in to the account. The job runs hourly (`api/src/notifications/streak-reminder-service.ts`); the rules
are pure and tested (`streak-reminder.ts`).

| Situation | What is sent | Who |
| --- | --- | --- |
| A live streak, not learned today | One line at the learner's usual hour (see below). Once the streak is 28 days or more it comes an hour after the usual time, so it lands only when that time was missed. | Adults hear their streak's length; minors hear a gentle line with no streak in it. |
| A streak of 7 or more that no freeze would keep through tonight | One more line at 21:00, unless their usual hour is later. | Adults only |
| Days 1–3 after sign-up, nothing learned yet | A welcome line at the usual hour. Never on the day they joined, and nothing after day 3 for someone who never began. | Anyone with the switch on |
| 1–7 days after the last learning day, no live streak | A gentle line at the usual hour. | Adults only |
| Day 8 | One note: “We'll stop reminding you. Your place and your garden are saved.” Sent only if a daily reminder went in the week before. | Adults only |
| Days 14 and 30 | “Your place is saved.” Then nothing until they come back. | Adults only |

Learning or playing on any day starts the ladder over. A game round counts, since it keeps a streak too.

The usual hour is the most common hour of the learner's last 90 days. Before there is any, it is the time of day they
planned when building their road ("When will you learn?": after breakfast 08:00, after school or work 17:00, after
dinner 20:00, before bed 21:00), and failing that 19:00. Tying the reminder to an everyday moment the learner named
makes the habit easier to keep. A minor's reminder never comes after 20:00.

### Wording

A reminder is read at a glance: a title of a few words and one short sentence, with one joke at most, told by Hevalo himself
(`api/src/notifications/reminder-copy.ts`; the tests hold every language to 32 and 48 characters). Each situation has several
wordings in every app language. They are invitations, never warnings: no loss, no guilt, and a streak is told as its length
or as the day today's lesson makes it, not as "days of learning in a row". The send log records the wording each learner
heard, by its name (`streak.tea`); none is used for them again within seven days while another is left. Among the rest, the
pick mostly takes the wording most often followed by learning within two hours, and one time in ten any of them. That record
(`reminder_templates`) is tallied once a day from the send log and holds counts only, no people. `count` and `hello` are
plain, so the record can show whether the jokes help. A wording that is turned into another one gets a new name.

Some lines are only true at a time of day and go out only then (`REMINDER_HOURS`): the rooster's in the morning, the
sheep's in the evening. An adult whose streak's fire reaches its next size with today's lesson (3, 7, 14, 30, 100 or 365
days) hears that instead, and Newroz, the Yelda night and Kurdish Language Day (`OCCASIONS`) each have a line of their own.

Bans, money and parental notices stay plain.

### Pictures

A reminder that is a joke about somebody shows them: the rooster, the hen, a glass of tea, Hevalo with your apple, the
village at night, the streak's fire on the day it grows (`REMINDER_PICTURES`), and a letter shows the pigeon that
brought it. `api/src/push/pictures.ts` names the picture. The iPhone app carries them (`mobile/targets/push-picture`), so nothing is downloaded; Android fetches
them from the website (`web/public/email/<name>.jpg`). `node scripts/generate-window-pictures.mjs` paints them all.

## Hevalo's window, the home-screen widget

The window from the letters page, on the learner's home screen: a rooster or a hen at dawn, Hevalo by day,
tea and the pigeon in the evening, the village's lights at night, with the streak's own fire and number and one line that
fits the hour. There are a small and a wide one on both phones, and three for the iPhone's Lock Screen.

- It asks the server for nothing. The app leaves it four facts whenever it reads the day or a lesson is finished
  (`mobile/src/widget/windowDay.ts`), and the phone's clock does the rest (`window.ts`, `WindowWidget.swift`).
- The sign turns green once today is done. A streak that has ended is taken down rather than counted at the learner, and
  nobody who is shown no day count in the app is shown one here.
- Its lines are in `mobile/src/widget/widget-strings.json`, two for each hour and state, which take turns by the day.
- People make it their own in Settings → Content and display → On your home screen: up to five pictures, one a day in turn,
  and a line of their own (`WindowWidgetPage.tsx`). Both stay on the phone, in the folder the app shares with its widget, and
  are deleted at sign-out. The fire is the app's own at each stage (`shared/src/fire-stages.ts`).

## A daily cap on Hevalo's own pushes

Reminders, league and badge news, garden news, events and offers count as Hevalo's own nudges. A person hears at most
**three** of them on their local day, whatever the mix (`DAILY_NUDGES` in `api/src/push/service.ts`). Messages,
letters, friend and family notices and game invites are people reaching you and are never held back by the cap.

## News of people

`api/src/social/friend-news.ts` decides who hears of what, `api/src/push/copy/` how it is said: one short line, and under it
a friend's own words where there are some, never on a minor's lock screen.

| What happened | Who hears | How often | Setting |
| --- | --- | --- | --- |
| Somebody follows you | A known adult. A minor never learns it (`friends/service.ts`). | Once a month per person, ten a day | Friend activity |
| Somebody asks to follow your private account | You | Once a month per person, ten a day | Friend activity |
| Somebody lets you follow their private account | You, also in the list | Each time | Friend activity |
| Somebody you follow follows back: you are friends | Whoever followed first | Once a month per person | Friend activity |
| A friend's new post or picture of their day | Friends who may open it, have not muted the writer or asked for less of them, once its pictures and voice are cleared | One per friend in 20 hours, and at most five a day with reactions | Friends' posts |
| A comment on your post, an answer to your comment | The writer; a comment that mentions them is told once, as the mention | Ten a day per post | Friend activity |
| A reaction to your post or your day | Its owner, when they are told who reacted at all | Once in six hours per post, two a day per person, within the five above | Friends' posts |
| A gift on your post | The writer | Each | Friend activity |

**Friends' posts** (`notification_prefs.posts`) starts on for known adults and off for everyone else. Comments, answers,
reactions and gifts also stand in the notification list, without their words; followers have their own list and friends'
posts are on Home, so those are only pushed. The limits are kept in Redis (`ToldStore`); a push nobody could send is not
made up for later.

Quiet hours and each category's switch are checked when a push is delivered, so a change applies to pushes already
queued. A letter held by quiet hours waits until they end; everything else that falls in them is dropped.

Anyone not known to be an adult also has a night no push reaches, in their own time zone: 21:00–07:00 below 16 and
for an account of unknown age, 22:00–07:00 at 16 and 17 (`minorNight` in `api/src/notifications/prefs.ts`). It is
not a setting; their notification settings say when it is. A supervised teen's bedtime or used-up daily limit holds
pushes the same way until it ends. **News and offers** are for known adults only: the server refuses to turn them on
for anyone else, and an old "on" reads as off.

## When Soranî lessons open

The welcome questions ask which Kurdish a learner wants (`users.road_dialect`: `kmr`, `ckb` or `unsure`). Lessons
exist only in Kurmancî for now (`SORANI_ROAD_OPEN` in `shared/src/road-plan.ts`), so a learner who picks Soranî
starts there and sees a note on Learn pointing to the Soranî letters, stories and games. When the first Soranî course
opens, flip that flag and send everyone with `road_dialect = 'ckb'` one announcement in their language. It counts
towards the daily cap, and it goes only to those with **News and offers** turned on.
