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
    leaguePromotion: { title: 'You moved up! 🏔️', body: 'Nice view up here.' },
    leagueTrophy: { title: 'Top three! 🏆', body: 'Even the fish are clapping.' },
    badgeOne: { title: 'New badge: {badge}', body: 'It looks good on you.' },
    badgeSecret: { title: 'A secret badge! 🤫', body: 'How did you do that?' },
    badgeMany: { title: '{count} new badges', body: 'You’ll need a bigger shelf.' },
    messageGroupVoice: { title: '{group}', body: '{name} sent a voice message' },
    messageDirectVoice: { title: '{name}', body: 'Sent you a voice message' },
    messageGroupSticker: { title: '{group}', body: '{name} sent a sticker' },
    messageDirectSticker: { title: '{name}', body: 'Sent you a sticker' },
    messageGroupPost: { title: '{group}', body: '{name} shared a post' },
    messageDirectPost: { title: '{name}', body: 'Shared a post with you' },
    messageGroupGift: { title: '{group}', body: '{name} sent a gift 🎁' },
    messageGroupGame: { title: '{group}', body: '{name}: {game}. Who’s in? 🎮' },
    messageDirectGift: { title: '{name}', body: 'Sent you a gift 🎁' },
    messageDirectGame: { title: '{name}', body: '{game}. Are you in? 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} sent a message' },
    messageDirectHidden: { title: '{name}', body: 'Sent you a message' },
    gardenWatered: { title: '{name} watered your garden 💧', body: 'Your plants say thanks.' },
    gardenWord: { title: '{name} visited your garden', body: 'And left you something nice.' },
    togetherAsked: { title: '{name} wants to learn with you', body: 'It’s more fun in two.' },
    togetherBuilt: { title: 'You all built it! 🔨', body: 'And every thumb is fine.' },
    togetherCheered: { title: '{name} cheers for you 👏', body: 'I heard it from here.' },
    jointAsked: { title: '{name} wants to draw with you ✏️', body: 'One sheet, lots of hands. Mind your elbows!' },
    jointJoined: { title: '{name} said yes! ✏️', body: 'The paper’s ready. Come and draw!' },
    jointDeclined: { title: '{name} can’t join this time', body: 'More room on the paper for you!' },
    jointPosted: { title: 'Your post together is up 🎉', body: 'That one belongs on the fridge.' },
    mentionedPost: { title: '{name} mentioned you', body: 'In a post. Curious?' },
    mentionedComment: { title: '{name} mentioned you', body: 'In a comment. Curious?' },
    mentionedBio: { title: '{name} mentioned you', body: 'On their profile. Curious?' },
    usernameTicket: { title: 'A gift from Hevalo 🎁', body: 'One free username change.' },
    detailsCorrected: { title: 'Your details were corrected', body: 'The Hevalo team updated your account.' },
    emailMoving: { title: 'Your account is moving', body: 'To another email. Not you? Stop it here.' },
    followed: { title: '{name} follows you 👋', body: 'Follow back and you’re friends.' },
    friendsNow: { title: 'You and {name} are friends 🎉', body: 'Say silav!' },
    followRequest: { title: '{name} wants to follow you 👋', body: 'Let them in?' },
    letIn: { title: '{name} let you in 🎉', body: 'Come and see what they post.' },
    sharedPhoto: { title: '{name} posted a photo 📷', body: 'Come and see.' },
    sharedPoll: { title: '{name} has a question 🤔', body: 'What do you say?' },
    sharedVoice: { title: '{name} recorded something 🎧', body: 'Press play.' },
    sharedWords: { title: '{name} wrote something ✍️', body: 'Come and read it.' },
    sharedDay: { title: '{name} shared their day', body: 'Have a peek 👀' },
    commented: { title: '{name} on your post 💬', body: 'Come and read it.' },
    answered: { title: '{name} answered you 💬', body: 'Come and read it.' },
    reactedPost: { title: '{name} reacted {emoji}', body: 'To your post.' },
    reactedDay: { title: '{name} reacted {emoji}', body: 'To your day.' },
    postGift: { title: '{name} gave your post a gift 🎁', body: 'Come and see it.' },
    postGiftUnnamed: { title: 'A gift on your post 🎁', body: 'Come and see it.' },
    plusTrialEnds: {
      title: 'Your free week ends on {date}',
      body: 'Staying with Hevalo+? There’s nothing to do. Not staying? Cancel in your phone’s app store before then and you won’t pay.',
    },
  },
  games: { stories: 'Stories' },
  banReason: 'Reason: “{reason}”',
  askBack: 'You can ask to come back.',
};
