import { KURDISH_MONTHS } from '@kurda/shared';
import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Kurmancî, addressing the reader as tu, in the words the apps' notification list uses for the same
 * news and Kurdish words over borrowed ones. Settings and Family are named as the emails name them.
 */
export const ku: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Ji komekê hatî derxistin', body: 'Tu ji {group} hatî derxistin. Rêvebirek dikare te dîsa lê zêde bike.' },
    groupBannedDay: { title: 'Ji komekê hatî qedexekirin', body: 'Tu ji bo rojekê ji {group} hatî qedexekirin.' },
    groupBannedWeek: { title: 'Ji komekê hatî qedexekirin', body: 'Tu ji bo hefteyekê ji {group} hatî qedexekirin.' },
    groupBannedForGood: { title: 'Ji komekê hatî qedexekirin', body: 'Tu her û her ji {group} hatî qedexekirin.' },
    groupRequestOne: { title: 'Daxwazên vegerê', body: 'Kesekî xwest vegere {group}.' },
    groupRequestMany: { title: 'Daxwazên vegerê', body: '{count} kesan xwest ku vegerin {group}.' },
    groupBack: { title: 'Daxwaz hat pejirandin', body: 'Tu vegeriyayî {group}.' },
    groupAddAgain: { title: 'Daxwaz hat pejirandin', body: 'Rêvebirek dikare te dîsa li {group} zêde bike.' },
    groupDeclinedWait: {
      title: 'Daxwaz nehat pejirandin',
      body: 'Daxwaza te ya vegera {group} nehat pejirandin. Tu dikarî di {date} de dîsa bixwazî.',
    },
    groupDeclinedClosed: {
      title: 'Daxwaz nehat pejirandin',
      body: 'Daxwaza te ya vegera {group} nehat pejirandin. Rêvebir êdî ji bo vê komê daxwazên te napejirînin.',
    },
    familyJoined: { title: 'Kesek tevlî malbata te bû', body: '{name} li Hevalo tevlî malbata te bû.' },
    familyAdded: {
      title: 'Tu li malbatekê hatî zêdekirin',
      body:
        '{owner} li Hevalo tu li malbata xwe zêde kirî. Malbata te XP-ya te ya vê hefteyê dibîne. ' +
        'Tu dikarî di Mîhengan de, paşê di Malbatê de, jê derkevî.',
    },
    familyEnded: { title: 'Malbata te bi dawî bû', body: '{owner} li Hevalo malbat bi dawî anî.' },
    familyRemoved: { title: 'Tu ji malbatekê hatî derxistin', body: '{owner} li Hevalo tu ji malbata xwe derxistî.' },
    familyLeft: { title: 'Kesek ji malbata te derket', body: '{name} li Hevalo ji malbata te derket.' },
    familyAsked: {
      title: '{child} tiştek ji te xwest',
      body: '{child} tiştekî ku tê kirîn dixwaze. Tu dikarî di Mîhengan de, paşê di Malbatê de, bersiv bidî.',
    },
    familyThirteen: {
      title: '{child} niha 13 salî ye',
      body: '{child} niha dikare tomareke xwe hebe, ku bi çavdêriya dêûbavan bi te ve girêdayî ye. Tu dikarî wê di Mîhengan de, paşê di Malbatê de, saz bikî.',
    },
    familyPinLockedHour: {
      title: 'PIN-a malbatê hat girtin',
      body:
        'Li ser telefonekê ku li ser profîla zarokê te bû, PIN-a malbatê gelek caran şaş hat nivîsandin, ji ber vê yekê ew ji bo demjimêrekê hat girtin. ' +
        'Tu dikarî di Mîhengan de, paşê di Malbatê de, PIN-eke nû hilbijêrî.',
    },
    familyPinLockedHours: {
      title: 'PIN-a malbatê hat girtin',
      body:
        'Li ser telefonekê ku li ser profîla zarokê te bû, PIN-a malbatê gelek caran şaş hat nivîsandin, ' +
        'ji ber vê yekê ew ji bo {hours} demjimêran hat girtin. ' +
        'Tu dikarî di Mîhengan de, paşê di Malbatê de, PIN-eke nû hilbijêrî.',
    },
    parentalConnected: {
      title: 'Çavdêriya dêûbavan hat girêdan',
      body: '{teen} tu wek dêûbavê xwe girê dayî. Êdî tu dikarî fêrbûnê bibînî û sînoran deynî.',
    },
    parentalParentAdded: {
      title: 'Dêûbavekî din hat girêdan',
      body: '{parent} jî êdî li {teen} dinêre, û dikare mîhengan hişktir bike, lê ne siviktir.',
    },
    parentalEndedByTeen: { title: 'Çavdêriya dêûbavan bi dawî bû', body: '{teen} girêdana te rakir.' },
    parentalEndedLeft: { title: 'Çavdêriya dêûbavan bi dawî bû', body: 'Çavdêriya {parent} bi dawî bû, wek ku te xwestibû.' },
    parentalEndedByParent: { title: 'Çavdêriya dêûbavan bi dawî bû', body: '{parent} çavdêriya tomara te rawestand.' },
    parentalEndedAccount: { title: 'Çavdêriya dêûbavan bi dawî bû', body: 'Çavdêriya dêûbavan bi {parent} re bi dawî bû.' },
    parentalEndedAgeTeen: { title: 'Çavdêriya dêûbavan bi dawî bû', body: 'Tu niha 18 salî yî, ji ber vê yekê çavdêriya dêûbavan bi dawî bû.' },
    parentalEndedAgeParent: { title: 'Çavdêriya dêûbavan bi dawî bû', body: 'Çavdêriya dêûbavan bi dawî bû, ji ber ku {teen} niha 18 salî ye.' },
    parentalLeaveAsked: { title: 'Daxwaza bidawîkirina çavdêriyê', body: '{teen} xwest ku çavdêrî bi dawî bibe. Ew di {date} de diqede.' },
    parentalLeaveKept: { title: 'Girêdan dimîne', body: '{teen} biryar da ku girêdayî bimîne.' },
    parentalBirthTeen: {
      title: 'Meha jidayikbûna te hat rastkirin',
      body: '{parent} meha jidayikbûna te wek {month} rast kir. Eger ev ne rast be, ji me re binivîse.',
    },
    parentalBirthParent: { title: 'Meha jidayikbûnê hat rastkirin', body: '{parent} meha jidayikbûna {teen} wek {month} rast kir.' },
    parentalChangedTeen: {
      title: 'Çavdêriya dêûbavan hat guhertin',
      body: '{parent} mîhengên te guhertin. Çavdêriya dêûbavan veke da ku bibînî niha çi hatiye danîn.',
    },
    parentalChangedParent: {
      title: 'Çavdêriya dêûbavan hat guhertin',
      body: '{parent} mîhengên {teen} guhertin. Çavdêriya dêûbavan veke da ku bibînî niha çi hatiye danîn.',
    },
    parentalZone: { title: 'Qada demê hat guhertin', body: 'Qada demê ya {teen} bû {zone}.' },
    leaguePromotion: { title: 'Tu derketî lîgeke jortir', body: 'Hefteya borî tu derxistî lîgeke jortir. Ji vir dîmen xweştir e.' },
    leagueTrophy: { title: 'Hefteyeke Pêla', body: 'Hefteya borî tu di nav sê yên jor ên koma xwe ya Okyanûsê de bûyî. Masî jî li çepikan dixin.' },
    badgeOne: { title: 'Nîşaneke nû', body: 'Te îro {badge} bi dest xist. Ew li te tê.' },
    badgeSecret: { title: 'Nîşaneke nû', body: 'Te îro nîşaneke veşartî dît. Te ew çawa dît?' },
    badgeMany: { title: 'Nîşanên nû', body: 'Te îro {count} nîşan bi dest xistin. Dibe ku refikeke mezintir ji te re lazim be.' },
    messageGroupSticker: { title: '{group}', body: '{name} zeliqokek şand' },
    messageDirectSticker: { title: '{name}', body: 'Ji te re zeliqokek şand' },
    messageGroupGift: { title: '{group}', body: '{name} diyariyek şand 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} hûn vexwendin lîstikê 🎮' },
    messageDirectGift: { title: '{name}', body: 'Ji te re diyariyek şand 🎁' },
    messageDirectGame: { title: '{name}', body: 'Tu vexwendî lîstikê 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} peyamek şand' },
    messageDirectHidden: { title: '{name}', body: 'Ji te re peyamek şand' },
    gardenWatered: { title: 'Alîkarî li baxçeyê te', body: '{name} hat û baxçeyê te av da. Kulîlkên te spas dikin.' },
    gardenWord: { title: 'Serdanek li baxçeyê te', body: '{name} hat baxçeyê te û gotineke xweş ji te re hişt. Pêşî kulîlkan ew xwend.' },
    togetherAsked: { title: 'Bi hev re hîn bibin', body: '{name} ji te xwest ku hûn vê hefteyê bi hev re hîn bibin. Bi hev re peyv siviktir dibin.' },
    togetherBuilt: { title: 'We bi hev re ava kir', body: 'Tiştê ku xeleka we ava dikir qediya, û kesî çakûç li tiliya xwe nexist. Ew li benda baxçeyê te ye.' },
    togetherCheered: { title: 'Pîrozbahiyek ji bo te', body: '{name} pêşketina te pîroz kir. Me ew ji vir jî bihîst.' },
    mentionedPost: { title: 'Behsa te hat kirin', body: '{name} di şandiyekê de behsa te kir.' },
    mentionedComment: { title: 'Behsa te hat kirin', body: '{name} di şîroveyekê de behsa te kir.' },
    mentionedBio: { title: 'Behsa te hat kirin', body: '{name} li ser profîla xwe behsa te kir.' },
    usernameTicket: { title: 'Guhertineke bêpere ya navê bikarhêner', body: 'Tîma Hevalo ew diyarî te kir. Kengî bixwazî, bi kar bîne.' },
    plusTrialEnds: {
      title: 'Hefteya te ya bêpere di {date} de diqede',
      body: 'Tu bi Hevalo+ re dimînî? Ne hewce ye tu tiştekî bikî. Heke namînî, berî wê di firoşgeha sepanan a telefona xwe de betal bike û tu tiştekî nadî.',
    },
  },
  banReason: 'Sedem: “{reason}”',
  askBack: 'Tu dikarî bixwazî ku vegerî.',
  months: KURDISH_MONTHS.ku,
};
