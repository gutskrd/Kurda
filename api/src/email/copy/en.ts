import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in English, the language every other copy is written from and the one an unknown locale gets. */
export const en: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Confirm your email',
      text: 'Welcome to Hevalo!\n\nConfirm your email address to finish setting up your account: {link}\n\nThe link works for 24 hours. If you didn’t create a Hevalo account, you can ignore this email.\n\n— The Hevalo team',
      button: 'Confirm your email',
    },
    'verify-email-code': {
      subject: 'Your Hevalo verification code',
      text: 'Welcome to Hevalo!\n\nTo finish setting up your account, please use this code:\n\n{code}\n\nThis code is valid for 15 minutes.\n\nIf you didn\'t ask for this, you can ignore this message. Your account is safe.\n\nThank you for choosing Hevalo.\n\n— The Hevalo team',
    },
    'password-reset': {
      subject: 'Reset your password',
      text: 'Hello {username},\n\nWe received a request to update the password on your Hevalo account.\n\nTo update your password, use this link:\n\n{link}\n\nThis link is valid for one hour.\nFor the security of your account, it can only be used once.\n\nIf you didn\'t ask to reset your password, you can ignore this message.\nYour password will not change unless you use this link.\n\nIf several password-reset requests were sent without your knowledge,\nplease contact us about the security of your account.\n\n— The Hevalo team',
      button: 'Update password',
    },
    'password-changed': {
      subject: 'Your password was changed',
      text: 'Hello {username},\n\nThe password for your Hevalo account was just changed.\n\nIf this was you, there is nothing else to do.\n\nIf it wasn’t, reset your password now (choose “Forgotten your password?” on the sign-in screen) and contact support.\n\n— The Hevalo team',
    },
    'username-changed': {
      subject: 'Your username was changed',
      text: 'Hello {username},\n\nThe username of your Hevalo account was just changed from {previous} to {username} ({time}).\n\nIf this was you, there is nothing else to do. Your old username is kept for you for {holdDays} days, so nobody else can take it, and you can change your username again after {cooldownDays} days.\n\nIf it wasn’t you, change your password now (Settings, then Password) and contact support.\n\n— The Hevalo team',
    },
    'oauth-no-password': {
      subject: 'Set a password for your account',
      text: 'Hello {username},\n\nSomeone asked to reset the password for your Hevalo account. Your account has no password yet, because you sign in through another service.\n\nIf you would also like to sign in with your email address and a password, set one here: {link}\n\nThe link works for one hour. If you didn’t ask for this, you can ignore this email: nothing will change.\n\n— The Hevalo team',
      button: 'Set a password',
    },
    'deletion-notice': {
      subject: 'Your account is scheduled for deletion',
      text: 'Hello {username},\n\nYou asked us to delete your Hevalo account. It will be deleted for good in {graceDays} days, with everything in it.\n\nIf you change your mind, sign in again before then: the deletion is cancelled, and your account and your progress stay as they are.\n\nIf you didn’t ask for this, sign in now and change your password.\n\n— The Hevalo team',
    },
    'moderation-urgent': {
      subject: 'A new urgent report needs review',
      text: 'A new urgent report on Hevalo needs review as soon as you can.\n\nOpen it here: {link}\n\n— Hevalo moderation',
      button: 'Open the report',
    },
    'copyright-received': {
      subject: 'We received your copyright notice ({reference})',
      text: 'Thank you. We received your copyright notice about {link}.\n\nYour reference is {reference}. A person at Hevalo will review it and email you what we decided.\n\nIf you need to add anything, write to {contact} and quote your reference.\n\n— Hevalo',
    },
    'copyright-removed': {
      subject: 'Your copyright notice: we removed it ({reference})',
      text: 'We reviewed your copyright notice {reference} and removed the content you reported, or disabled access to it.\n\nThe person who posted it was told why. If they send a counter-notice, we will forward you a copy.\n\n— Hevalo',
    },
    'copyright-upheld': {
      subject: 'Your copyright notice: our decision ({reference})',
      text: 'We reviewed your copyright notice {reference}, agreed with it, and took action against the account involved.\n\nYour notice did not point to a single post we could take down, so nothing was removed because of it. If the material is still on Hevalo, write to {contact} with the exact link to it and quote your reference.\n\n— Hevalo',
    },
    'copyright-kept': {
      subject: 'Your copyright notice: our decision ({reference})',
      text: 'We reviewed your copyright notice {reference} and did not remove the content. We could not confirm from the notice that it infringes your rights.\n\nIf you can tell us more, write to {contact} and quote your reference.\n\n— Hevalo',
    },
    'copyright-counter-notice': {
      subject: 'A counter-notice to your copyright notice ({reference})',
      text: 'The person who posted the content you reported in {reference} has sent a counter-notice. They say it was removed by mistake or misidentified. Their counter-notice, as they sent it:\n\nName: {name}\nAddress: {address}\nPhone: {phone}\nEmail: {email}\n\nStatement:\n{statement}\n\nThey state under penalty of perjury that they believe in good faith the content was removed by mistake or misidentification, they consent to the jurisdiction of the courts named by 17 U.S.C. §512(g)(3)(D), and they will accept service of process from you. Signed: {signature}\n\nIf you do not tell us at {contact}, before {restoreDate}, that you have filed a court action to stop the infringement, we may put the content back.\n\n— Hevalo',
    },
    'new-sign-in': {
      subject: 'New sign-in to your Hevalo account',
      text: 'Hello {username},\n\nYour Hevalo account was just signed in to from a device it has not been used on before ({time}).\n\nIf this was you, there is nothing to do.\n\nIf it was not, reset your password now (choose “Forgotten your password?” on the sign-in screen): that signs every device out.\n\n— The Hevalo team',
    },
    'sign-in-attempts': {
      subject: 'Many failed sign-ins to your Hevalo account',
      text: 'Hello {username},\n\nSomeone has tried several wrong passwords for your Hevalo account, so we have paused sign-ins from new devices for a while ({time}). Devices you already use are not affected.\n\nIf this was you, wait a little or reset your password (choose “Forgotten your password?” on the sign-in screen).\n\nIf it was not, your password has not been changed, but choosing a new, unique one is a good idea.\n\n— The Hevalo team',
    },
    'security-alert': {
      subject: 'Hevalo security alert: {headline}',
      text: 'Something on Hevalo needs your attention:\n\n{list}\n\nOpen the security log to see what happened, and mark it reviewed: {link}\n\nIf it was you, there is nothing else to do. If not, change your password now.\n\n— Hevalo security',
      button: 'Open the security log',
    },
    'account-suspended': {
      subject: 'Your Hevalo account is suspended',
      text: 'Hello {username},\n\nYour Hevalo account is suspended until {until}. {statement}\n\nThe rule: {rule}.\n\n{content}\n\n{review}\n\nThink we got it wrong? Within six months you can ask a person to look again. Sign in to read why and ask for a review: {link}\n\nYou can also ask for a copy of your data, or for your account to be deleted, from there.\n\n— The Hevalo team',
      button: 'Sign in to Hevalo',
    },
    'account-closed': {
      subject: 'Your Hevalo account has been closed',
      text: 'Hello {username},\n\nYour Hevalo account has been closed, and you can no longer use it. {statement}\n\nThe rule: {rule}.\n\n{content}\n\n{review}\n\nThink we got it wrong? Within six months you can ask a person to look again. Sign in to read why and ask for a review: {link}\n\nYou can also ask for a copy of your data, or for your account to be deleted, from there.\n\n— The Hevalo team',
      button: 'Sign in to Hevalo',
    },
    'parental-ended': {
      subject: 'Parental controls for {teen} have ended',
      text: 'Hello {username},\n\n{teen} disconnected your account from their parental controls on Hevalo ({time}). You can no longer see their learning time and progress, or change their settings.\n\nIf you would like to be connected again, talk with them first. You can make a new code in Settings, then Parental controls, and they can enter it on their own account.\n\n— The Hevalo team',
    },
    'parental-parent-added': {
      subject: 'Another parent was connected to {teen}',
      text: 'Hello {username},\n\n{parent} was connected as a parent of {teen} on Hevalo ({time}). They can now see {teen}’s learning time and progress, and make the settings stricter, but not looser.\n\nIf you don’t know who this is, talk with {teen} and contact support. {teen} can also ask to stop a parent’s supervision in Settings, then Parental controls.\n\n— The Hevalo team',
    },
    'parental-leave-requested': {
      subject: '{teen} asked to stop supervision',
      text: 'Hello {username},\n\n{teen} asked on Hevalo to stop being supervised by you ({time}). It ends on {endsOn}, unless you let them go sooner. Until then, everything stays as you set it.\n\nThe best next step is to talk with them. If you would like to let them go now, open Settings, then Parental controls, then {teen}.\n\n— The Hevalo team',
    },
    'family-child-added': {
      subject: 'You made a child profile for {child}',
      text: 'Hello {username},\n\nYou made a child profile for {child} on Hevalo ({time}). As their parent, you agreed that Hevalo keeps what their learning needs: their first name or nickname, birth month and year, avatar, their learning and time in the app, and the phones they are signed in on. It is used only for their learning and your controls: never for ads, never sold, and never shown outside your family. Only the services that host Hevalo, send its email and deliver its notifications handle it.\n\nYou can see their learning, download their data and delete the profile at any time in Settings, then Family. How Hevalo looks after children’s data: {privacy}\n\nIf you didn’t make this profile, or want it gone now, open this link: {link}\n\nIt shows which profile it is and deletes it only once you confirm there. The link works for 7 days. After that, delete the profile in the app.\n\n— The Hevalo team',
      button: 'See the profile and delete it',
    },
    'family-child-unused': {
      subject: '{child}’s profile will be deleted soon',
      text: 'Hello {username},\n\nNobody has used {child}’s child profile on Hevalo for eleven months. An unused child profile is deleted after a year, with everything in it, so this one will be deleted in about a month.\n\nTo keep it, tap here: {link}\n\nThe link works for 45 days. If you would rather it went now, delete it in Settings, then Family.\n\n— The Hevalo team',
      button: 'Keep the profile',
    },
  },
  help: 'Need a hand? Write to {email}.',
  fallback: 'If the button doesn’t work, copy this link:',
};
