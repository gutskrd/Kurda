# Online safety assessments (United Kingdom)

**Not in force while Hevalo is closed to the UK.** Since 16 December 2026 Hevalo is not offered in the United Kingdom
([`regions.md`](regions.md)), so the Act's duties do not apply to it. These assessments stay as the starting point for
reopening: review and sign them, with the other steps in `regions.md`, before the UK leaves the closed list.

The three written assessments the UK Online Safety Act asks of every user-to-user service with users in the UK,
however small: the illegal content risk assessment (s. 9), the children’s access assessment (s. 35) and, because
children can and do use Hevalo, the children’s risk assessment (s. 11). Each follows Ofcom’s guidance: what about the
service raises or lowers a risk, how likely and how severe each kind of harm is, what Hevalo does about it, and the
risk level that remains. It is the written record s. 23 asks for. Facts come from the code, with paths; the data
side of the same features is in [`dpia.md`](dpia.md).

| | |
|---|---|
| Provider | Zagrosian (trading as Hevalo), Netherlands; details in `shared/src/provider.ts` |
| Assessed | 16 December 2026 |
| Next review | 16 December 2027, and before any significant change: a new way for people to reach each other, a change to who may use a feature, or a rise in reports of any harm below |
| Person accountable for the duties | ______________________________ (to be named by the owner) |
| Status | drafted; to be read and signed by the owner (section 5) |

Risk levels: **low** (unlikely, or little harm if it happens), **medium**, **high** (likely, with serious harm). They
are judged with the measures that run today.

## 1. The service and what drives risk

Hevalo teaches Kurdish to adults, to teens of 13 to 17 with their own accounts, and to children of 6 to 12 in profiles
a parent makes. It is small: one owner, a few staff, a moderation console read every day.

| Feature (Ofcom’s risk factors) | On Hevalo |
|---|---|
| User profiles | username, display name, picture, bio, country, tags; minors’ profiles friends-only under 16, never on the web (`api/src/social/service.ts`) |
| Connections | friends by request; minors never receive requests and are never suggested (`api/src/friends/service.ts`) |
| Search for people | adults only; minors, unknown ages and children never appear |
| Posting and commenting | posts with pictures and voice notes, comments, and reactions with an emoji or the member’s own checked face, which on a post everyone can see is shown only to its writer and the member’s friends (`api/src/social/post-reactions.ts`); adults’ posts are public, minors’ reach only their friends (`writtenForSql`, `api/src/users/age.ts`) |
| Roj | a picture, a few words, or from a known adult a video of up to 15 seconds, shown to friends for 24 hours, then only in memories the member keeps on their profile for friends; an adult’s goes to everyone signed in for those 24 hours unless they choose friends, found through that adult’s face on the wall or their profile, and one at a time between the posts of For You, for known adults who do not follow them (`api/src/feed/dayPlan.ts`); adults who are no friends may react if the owner allows it, but only friends can write about it; the member can close reactions; no view without an account, no reposting, no notification of a new one, a view or a reaction; the member sees who opened it; people react with an emoji or their own face, which only the member sees and can take off or report, and on which no face recognition is run (`api/src/roj`) |
| Posts made together | two to five friends draw, write and lay photos on the same pages at once; a minor only among their own friends; words filtered, photos checked, each person’s part can be reported and taken off (`api/src/joint`, `docs/community/joint-posts.md`) |
| Posts that ask people to meet | the Meet-up tag is offered to known adults only, and a post that carries it is not shown to, or answered by, anyone else signed in; one line on it says how to meet safely (`api/src/library/meetups.ts`) |
| Direct messages | between friends only (`api/src/chat/service.ts`); reactions with an emoji or the member’s own checked face, which only the friend sees (`api/src/chat/reactions.ts`); voice messages, heard by the team only when one is reported and deleted after 90 days (`api/src/chat/voices.ts`) |
| Group messages | private groups filled with members’ own friends; a group with a minor in it holds only that minor’s friends (`api/src/groups`); a face to react with is shown there to the member’s friends, and to the others when both are known to be adults; voice messages only while everybody in the group is a friend of the speaker or all are known to be adults |
| Messages to strangers | pen-pal letters to someone chosen at random in the same age band (13–15, 16–17, adults); 13–15 only with a linked parent who allows letters; no contact details or links (`api/src/letters/service.ts`, `shared/src/letters.ts`) |
| Games with others | games opened with a code; where players write to each other (stories, impostor) only within the host’s band, 13–15, 16–17 or adults, and no contact details or links in what anyone writes; elsewhere no writing, and strangers stay nameless unless all are adults (`api/src/play/access.ts`, `api/src/mp/free-text.ts`) |
| Learning circles | family, friends, or non-friends in the same letter band (`api/src/together/service.ts`) |
| Recommender | the Home wall’s For you order, by freshness, reactions and comments, and friends, never by how long someone looked (`api/src/feed/forYou.ts`); on the phone’s Home, for adults alone, also by how many adults a post was shown to, and no post is shown to a member twice, and posts with tags an adult openly reacted to stand a little higher (`api/src/feed/homeOrder.ts`); days that adults share with everyone come by there too, one after every eight posts, chosen by reactions, shares, whether a video was seen to its end, and time, and no more once several people have reported one (`api/src/feed/dayOrder.ts`); everyone can turn a post down, see less of a person or mute them, and undo it in Settings (`api/src/feed/quiet.ts`); minors read Newest |
| Virtual currency and gifts | Zêr, bought by adults only; gifts to a minor only from a friend and at most 200 Zêr (`shared/src/gift-safety.ts`) |
| Video | only on the day of a known adult, 15 seconds at most; ten of its pictures go through the AI check, a member’s first three wait until a person has watched and heard them, and the team marks the later ones as watched; it plays by itself for known adults only, and one switch in the console stops new ones at once (`docs/community/day-videos.md`) |
| Livestreaming, location sharing, anonymous posting, end-to-end encryption | none |
| Children’s profiles | no chat, posts, friends, letters, rankings, uploads or purchases; play only in games without writing; phone app only (`api/src/family/child-gate.ts`) |

**What moderation runs** (`docs/privacy/security-program.md`, "Moderation"): the word filter, a short list of rude and
sexual words and slurs that masks them in messages, letters, group names and game words and refuses them in Roj; the
spam check; the AI picture check before any picture is shown and on ten pictures of every video, with a category for sexualised pictures of minors
(`docs/security/image-scanning.md`); the contact-detail check, refusing phone numbers, emails, links and handles in
letters, game text, Roj and the names of memories, and holding them in chats with a minor; reports on every post, Roj,
face reaction, comment, message, letter, group and profile, with reports involving a minor raised in priority
(`api/src/moderation/rules.ts`) and a reported Roj kept past its 30 days until the report is decided; and people, who
decide every case. There is no text classifier for meaning and no matching against lists of known abuse images.

**Evidence used.** The code and its tests; the moderation records (too few reports so far to show trends); Ofcom’s
register of risks. The next review adds a year of report counts by category.

## 2. Illegal content risk assessment

| Harm (Ofcom’s register) | What raises or lowers the risk here | Measures | Risk |
|---|---|---|---|
| Child sexual exploitation and abuse: grooming | Teens with their own accounts; letters to same-band strangers; open written games and circles with non-friends; an adult who is friends with a teen can message them. Lowered by: no search or suggestions for minors, who are never told that somebody follows them; friends-only messages; groups with a minor holding only the minor’s friends; contact details held for a moderator in chats with a minor; a one-time safety note; reports raised in priority; blocks | as listed; Ofcom’s anti-grooming defaults (no messages from non-connections, no suggestions, no lists of a child’s connections for strangers, no location) are already in place | medium |
| Child sexual abuse material (pictures) | Picture uploads by teens and adults. Lowered by: every picture checked before it is shown, sexualised pictures of possible minors blocked and preserved; children cannot upload; exact copies of refused pictures refused again; CSAM action and written filing procedure (`docs/security/csam-reporting.md`) | as listed; no known-image list | medium |
| Child sexual abuse material (links) | Links can be posted by adults. Lowered by: letters refuse links; links held in chats with a minor; the spam check scores links | as listed | low |
| Terrorism | A community around Kurdish language and history, where organisations proscribed in the UK may be praised. Lowered by: the terms’ rule (peaceful talk of Kurdish politics welcome, support for terrorism not); reports; pictures checked for hate symbols and extremist imagery | as listed | medium |
| Hate | Ethnic and religious tension in the region the language comes from. Lowered by: the terms’ rule, reports, the picture check’s hate category. Raised by: the word filter’s slur list is short, with no Kurdish, Arabic or Persian entries yet | lengthen the slur list in every supported language | medium |
| Harassment, stalking, threats and abuse | Messages, comments, letters, groups. Lowered by: blocks honoured everywhere, friends-only messages, reports, mutes and suspensions; a threat to life is passed to the police | as listed | medium |
| Controlling or coercive behaviour | Little relevant functionality; parents’ controls are visible to the teen and limited to learning | as listed | low |
| Intimate image abuse | Picture uploads. Lowered by: nudity refused by the picture check, held when unsure | as listed | low |
| Extreme pornography | Nudity and sexual activity refused before showing | as listed | low |
| Sexual exploitation of adults | No marketplace, no payments between members | — | low |
| Human trafficking | No marketplace or adverts | — | low |
| Unlawful immigration | No marketplace or adverts; reports | — | low |
| Fraud and financial offences | Zêr cannot be cashed out; purchases only through the app stores; the spam check’s scam words; fraud holds on suspicious purchases | as listed | low |
| Proceeds of crime | Zêr cannot leave Hevalo; the gift vault only for adult members | — | low |
| Drugs and psychoactive substances | Pictures checked for drugs; reports | as listed | low |
| Firearms, knives and other weapons | Pictures checked for weapons aimed at people; reports | as listed | low |
| Encouraging or assisting suicide or serious self-harm | Pictures checked for self-harm; a self-harm report shows help first and is urgent; the self-harm rule never punishes the person at risk | as listed | low |
| Foreign interference | Political talk about Kurdish regions; no political advertising; reports | as listed | low |
| Animal cruelty | Pictures checked for cruelty ("shocking"); reports | as listed | low |

## 3. Children’s access assessment

1. **Can children use Hevalo?** Yes. Age is declared, not checked with highly effective age assurance; teens of 13
   to 17 are welcome; children of 6 to 12 use it through a parent’s profile.
2. **The child user condition.** Met: Hevalo is designed for, and used by, a significant number of children,
   including the teen accounts and child profiles it offers on purpose.

**Conclusion:** Hevalo is likely to be accessed by children. The children’s risk assessment below and the children’s
safety duties apply. This assessment is repeated by 16 December 2027, or sooner if who may use Hevalo changes.

## 4. Children’s risk assessment

Children of 6 to 12 in profiles see only Hevalo’s own lessons, stories and games, their family’s board and other
players’ moves in games without writing (`api/src/family/child-gate.ts`): their exposure to what others post is close
to none, and the levels below are for teens unless a row says otherwise. Teens see adults’ public posts and comments,
their friends’ posts and Roj, messages from friends, letters from their band, and what players write in open games of their
band.

| Content | What raises or lowers the risk here | Measures | 13–15 | 16–17 |
|---|---|---|---|---|
| Pornography (primary priority) | Picture uploads. Lowered by: nudity and sexual activity refused before showing; sexual words in the word filter | as listed | low | low |
| Suicide (primary priority) | Lowered by: the picture check’s self-harm category; urgent self-harm reports with help shown first | as listed; no text check for meaning | low | low |
| Self-harm (primary priority) | As for suicide | as listed | low | low |
| Eating disorders (primary priority) | No check targets it; the terms forbid it; reports | reports; the next review checks report counts | low | low |
| Abuse and hate (priority) | Hate between regional groups; the slur list is short | a longer slur list; reports | medium | medium |
| Bullying (priority) | Comments, groups, games. Lowered by: friends-only reach for minors’ posts and messages, blocks, reports, mutes | as listed | medium | medium |
| Violent content (priority) | Pictures checked for violence; the course’s own history is told in words | as listed | low | low |
| Harmful substances (priority) | Pictures checked for drugs; reports | as listed | low | low |
| Dangerous stunts and challenges (priority) | Videos of up to 15 seconds from adults, which reach a teen only through an adult’s day. Lowered by: no feed of videos for minors, nothing that plays by itself for them, a member’s first three watched by a person; reports | as listed | low | low |
| Contact from adults (also in section 2, grooming) | See grooming above; for 13–15, new pen pals only with a parent’s yes | as listed | medium | medium |
| Time and wellbeing (not a content harm, recorded for completeness) | Streaks and leagues for all; no notifications at night (21:00–07:00 under 16, 22:00–07:00 at 16–17), during a parent’s bedtime or past their limit; reminders off by default; no marketing to minors; Home on Newest | as listed | low | low |

The recommender: For you ranks only by open signals and minors start on Newest. On the phone’s Home there is no For you
for them at all: which posts a minor was shown only keeps those from coming again. So it does not push a child towards
more of what they looked at. Primary priority content is not allowed at all and pictures of it are refused before they
are shown, which is why the levels above are low without age checks.

## 5. Reporting, complaints and records

- **Reporting**: the Report action on every post, comment, message, letter, group and profile, and email to the
  learners’ address for anyone, without an account (`terms.notices.body`).
- **Complaints**: from Account standing or by email, about content, a decision, a report’s handling or these duties; a
  person reads each, the receipt is confirmed within a few days and the answer says what was decided and why
  (`terms.moderationHow`; the terms' own UK section returns with the UK).
- **Records**: this page, kept for the life of the service with each year’s version in the repository history.

## 6. Sign-off

Name: ______________________________ (owner, Zagrosian; accountable for the Online Safety Act duties)

Signature: __________________________ Date: ______________

Next review due: 16 December 2027
