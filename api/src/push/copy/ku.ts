import { MONTH_NAMES } from '@kurda/shared';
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
    leaguePromotion: { title: 'Tu derketî jortir! 🏔️', body: 'Dîmen ji vir xweş e.' },
    leagueTrophy: { title: 'Di nav her sê yên pêşîn de! 🏆', body: 'Masî jî li çepikan dixin.' },
    badgeOne: { title: 'Nîşana nû: {badge}', body: 'Ew li te tê.' },
    badgeSecret: { title: 'Nîşaneke veşartî! 🤫', body: 'Te ew çawa dît?' },
    badgeMany: { title: '{count} nîşanên nû', body: 'Refikeke mezintir ji te re lazim e.' },
    messageGroupVoice: { title: '{group}', body: '{name} peyameke dengî şand' },
    messageDirectVoice: { title: '{name}', body: 'Ji te re peyameke dengî şand' },
    messageGroupSticker: { title: '{group}', body: '{name} zeliqokek şand' },
    messageDirectSticker: { title: '{name}', body: 'Ji te re zeliqokek şand' },
    messageGroupPost: { title: '{group}', body: '{name} şandiyek parve kir' },
    messageDirectPost: { title: '{name}', body: 'Şandiyek bi te re parve kir' },
    messageGroupGift: { title: '{group}', body: '{name} diyariyek şand 🎁' },
    messageGroupGame: { title: '{group}', body: '{name}: {game}. Kî dilîze? 🎮' },
    messageDirectGift: { title: '{name}', body: 'Ji te re diyariyek şand 🎁' },
    messageDirectGame: { title: '{name}', body: '{game}. Tu dilîzî? 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} peyamek şand' },
    messageDirectHidden: { title: '{name}', body: 'Ji te re peyamek şand' },
    gardenWatered: { title: '{name} baxçeyê te av da 💧', body: 'Kulîlkên te spas dikin.' },
    gardenWord: { title: '{name} hat baxçeyê te', body: 'Û gotineke xweş ji te re hişt.' },
    togetherAsked: { title: '{name} dixwaze bi te re hîn bibe', body: 'Bi hev re xweştir e.' },
    togetherBuilt: { title: 'We ava kir! 🔨', body: 'Û tiliya kesî neêşiya.' },
    togetherCheered: { title: '{name} li çepikan dixe 👏', body: 'Ji bo te. Min ji vir bihîst.' },
    jointAsked: { title: '{name} dixwaze bi te re xêz bike ✏️', body: 'Kaxezek û gelek dest. Hay ji enîşkan hebe!' },
    jointJoined: { title: '{name} got erê! ✏️', body: 'Kaxez amade ye. Were xêz bike!' },
    jointDeclined: { title: '{name} vê carê nikare were', body: 'Cihê te li ser kaxezê mezintir bû!' },
    jointPosted: { title: 'Şandiya we ya bi hev re derket 🎉', body: 'Cihê wê li ser sarincê ye.' },
    mentionedPost: { title: '{name} behsa te kir', body: 'Di şandiyekê de. Were binêre.' },
    mentionedComment: { title: '{name} behsa te kir', body: 'Di şîroveyekê de. Were binêre.' },
    mentionedBio: { title: '{name} behsa te kir', body: 'Li ser profîla xwe. Were binêre.' },
    usernameTicket: { title: 'Diyariyek ji Hevalo 🎁', body: 'Navê bikarhêner carekê bêpere biguherîne.' },
    detailsCorrected: { title: 'Agahiyên te hatin rastkirin', body: 'Tîma Hevalo tomara te nû kir.' },
    emailMoving: { title: 'Tomara te tê veguhastin', body: 'Ser e-nameyeke din. Ne tu bûyî? Rawestîne.' },
    followed: { title: '{name} te dişopîne 👋', body: 'Tu jî bişopîne, hûn bibin heval.' },
    friendsNow: { title: 'Tu û {name} êdî heval in 🎉', body: 'Silavekê lê bike!' },
    followRequest: { title: '{name} dixwaze te bişopîne 👋', body: 'Qebûl dikî?' },
    letIn: { title: '{name} daxwaza te qebûl kir 🎉', body: 'Were bibîne ka çi parve dike.' },
    sharedPhoto: { title: '{name} wêneyek parve kir 📷', body: 'Were binêre.' },
    sharedPoll: { title: '{name} pirsekê dike 🤔', body: 'Tu çi dibêjî?' },
    sharedVoice: { title: '{name} dengê xwe tomar kir 🎧', body: 'Were guhdarî bike.' },
    sharedWords: { title: '{name} tiştek nivîsî ✍️', body: 'Were bixwîne.' },
    sharedDay: { title: '{name} roja xwe parve kir', body: 'Were lê binêre 👀' },
    commented: { title: '{name} li ser şandiya te nivîsî 💬', body: 'Were bixwîne.' },
    answered: { title: '{name} bersiva te da 💬', body: 'Were bixwîne.' },
    reactedPost: { title: 'Berteka {name}: {emoji}', body: 'Ji bo şandiya te.' },
    reactedDay: { title: 'Berteka {name}: {emoji}', body: 'Ji bo roja te.' },
    postGift: { title: '{name} diyariyek da şandiya te 🎁', body: 'Were lê binêre.' },
    postGiftUnnamed: { title: 'Diyariyek ji bo şandiya te 🎁', body: 'Were lê binêre.' },
    plusTrialEnds: {
      title: 'Hefteya te ya bêpere di {date} de diqede',
      body: 'Tu bi Hevalo+ re dimînî? Ne hewce ye tu tiştekî bikî. Heke namînî, berî wê di firoşgeha sepanan a telefona xwe de betal bike û tu tiştekî nadî.',
    },
  },
  games: { stories: 'Çîrok' },
  banReason: 'Sedem: “{reason}”',
  askBack: 'Tu dikarî bixwazî ku vegerî.',
  months: MONTH_NAMES.ku,
};
