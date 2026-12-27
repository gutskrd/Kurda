import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in English: the notices' own words (groups/notices.ts, family/notices.ts, parental/notices.ts, the
 * league and badge services), and the fallback for any other language. The happy ones end on a small joke; money, bans
 * and parental controls stay plain, and so do messages and mentions, which come too often for a joke to stay one.
 */
export const en: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Removed from a group', body: 'You were removed from {group}. An admin can add you again.' },
    groupBannedDay: { title: 'Banned from a group', body: 'You were banned from {group} for a day.' },
    groupBannedWeek: { title: 'Banned from a group', body: 'You were banned from {group} for a week.' },
    groupBannedForGood: { title: 'Banned from a group', body: 'You were banned from {group} for good.' },
    groupRequestOne: { title: 'Requests to come back', body: 'Someone asked to rejoin {group}.' },
    groupRequestMany: { title: 'Requests to come back', body: '{count} people asked to rejoin {group}.' },
    groupBack: { title: 'Request accepted', body: "You're back in {group}." },
    groupAddAgain: { title: 'Request accepted', body: 'An admin can add you to {group} again.' },
    groupDeclinedWait: { title: 'Request not accepted', body: "Your request to rejoin {group} wasn't accepted. You can ask again on {date}." },
    groupDeclinedClosed: {
      title: 'Request not accepted',
      body: "Your request to rejoin {group} wasn't accepted. The admins aren't taking requests from you for this group.",
    },
    familyJoined: { title: 'Someone joined your family', body: '{name} joined your family on Hevalo.' },
    familyAdded: {
      title: 'You were added to a family',
      body: '{owner} added you to their family on Hevalo. Your family sees your XP this week. You can leave in Settings, then Family.',
    },
    familyEnded: { title: 'Your family was closed', body: '{owner} closed the family on Hevalo.' },
    familyRemoved: { title: 'You left a family', body: '{owner} took you out of their family on Hevalo.' },
    familyLeft: { title: 'Someone left your family', body: '{name} left your family on Hevalo.' },
    familyAsked: {
      title: '{child} asked you for something',
      body: '{child} would like something that is bought. You can answer in Settings, then Family.',
    },
    familyThirteen: {
      title: '{child} is 13 now',
      body: '{child} can have an account of their own now, linked to you by parental controls. You can set it up in Settings, then Family.',
    },
    familyPinLockedHour: {
      title: 'Your family PIN is locked',
      body:
        'Someone entered a wrong family PIN many times on a phone switched to your child, so it is locked for an hour. ' +
        'You can choose a new PIN in Settings, then Family.',
    },
    familyPinLockedHours: {
      title: 'Your family PIN is locked',
      body:
        'Someone entered a wrong family PIN many times on a phone switched to your child, so it is locked for {hours} hours. ' +
        'You can choose a new PIN in Settings, then Family.',
    },
    parentalConnected: {
      title: 'Parental controls connected',
      body: '{teen} connected you as their parent. You can now see their learning and set their limits.',
    },
    parentalParentAdded: {
      title: 'Another parent was connected',
      body: '{parent} was connected as a parent of {teen}. They can make the settings stricter, not looser.',
    },
    parentalEndedByTeen: { title: 'Parental controls ended', body: '{teen} disconnected you from their parental controls.' },
    parentalEndedLeft: { title: 'Parental controls ended', body: '{parent} no longer supervises your account, as you asked.' },
    parentalEndedByParent: { title: 'Parental controls ended', body: '{parent} stopped supervising your account.' },
    parentalEndedAccount: {
      title: 'Parental controls ended',
      body: '{parent}’s account can no longer supervise yours, so their parental controls have ended.',
    },
    parentalEndedAgeTeen: { title: 'Parental controls ended', body: 'You’re 18 now, so parental controls have ended.' },
    parentalEndedAgeParent: { title: 'Parental controls ended', body: '{teen} turned 18, so parental controls have ended.' },
    parentalLeaveAsked: { title: 'Asked to stop supervision', body: '{teen} asked to stop supervision. It ends on {date}.' },
    parentalLeaveKept: { title: 'Staying connected', body: '{teen} chose to stay connected.' },
    parentalBirthTeen: {
      title: 'Your birth month was corrected',
      body: '{parent} corrected your birth month to {month}. If this is wrong, write to support.',
    },
    parentalBirthParent: { title: 'Birth month corrected', body: '{parent} corrected {teen}’s birth month to {month}.' },
    parentalChangedTeen: {
      title: 'Your parental controls changed',
      body: '{parent} changed your settings. Open Parental controls to see them.',
    },
    parentalChangedParent: {
      title: 'Parental controls changed',
      body: '{parent} changed {teen}’s settings. Open Parental controls to see them.',
    },
    parentalZone: { title: 'Time zone changed', body: '{teen}’s day and bedtime are now counted in {zone}.' },
    leaguePromotion: { title: 'You moved up a league', body: 'Last week took you up a league. The view is better up here.' },
    leagueTrophy: { title: 'A Pêla week', body: 'You finished in the top three of your Okyanûs group last week. Even the fish are clapping.' },
    badgeOne: { title: 'A new badge', body: 'You earned {badge} today. It looks good on you.' },
    badgeSecret: { title: 'A new badge', body: 'You found a secret badge today. How did you manage that?' },
    badgeMany: { title: 'New badges', body: 'You earned {count} badges today. You may need a bigger shelf.' },
    messageGroupSticker: { title: '{group}', body: '{name} sent a sticker' },
    messageDirectSticker: { title: '{name}', body: 'Sent you a sticker' },
    messageGroupGift: { title: '{group}', body: '{name} sent a gift 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} invited everyone to play 🎮' },
    messageDirectGift: { title: '{name}', body: 'Sent you a gift 🎁' },
    messageDirectGame: { title: '{name}', body: 'Invited you to play 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} sent a message' },
    messageDirectHidden: { title: '{name}', body: 'Sent you a message' },
    gardenWatered: { title: 'Help in your garden', body: '{name} came by and watered your garden. Your plants say thank you.' },
    gardenWord: { title: 'A visit to your garden', body: '{name} came by your garden and left you a kind word. The flowers read it first.' },
    togetherAsked: { title: 'Learn together', body: '{name} asked you to learn together this week. Words are lighter when you carry them together.' },
    togetherBuilt: { title: 'You built it together', body: 'What your circle was building is finished, and every thumb survived the hammer. It is waiting for your garden.' },
    togetherCheered: { title: 'A cheer for you', body: '{name} cheered you on for your progress. We could hear it from here.' },
    mentionedPost: { title: 'You were mentioned', body: '{name} mentioned you in a post.' },
    mentionedComment: { title: 'You were mentioned', body: '{name} mentioned you in a comment.' },
    mentionedBio: { title: 'You were mentioned', body: '{name} mentioned you on their profile.' },
    usernameTicket: { title: 'A free username change', body: 'The Hevalo team has given you one. Use it whenever you like.' },
    plusTrialEnds: {
      title: 'Your free week ends on {date}',
      body: 'Staying with Hevalo+? There’s nothing to do. Not staying? Cancel in your phone’s app store before then and you won’t pay.',
    },
  },
  banReason: 'Reason: “{reason}”',
  askBack: 'You can ask to come back.',
};
