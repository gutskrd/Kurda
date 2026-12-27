import type { PushLanguage } from '../texts.js';

/** Hevalo's pushes in Swedish, addressing the reader as du, in the words the apps' notification list uses for the same news. */
export const sv: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Borttagen från en grupp', body: 'Du har tagits bort från {group}. En admin kan lägga till dig igen.' },
    groupBannedDay: { title: 'Avstängd från en grupp', body: 'Du är avstängd från {group} i en dag.' },
    groupBannedWeek: { title: 'Avstängd från en grupp', body: 'Du är avstängd från {group} i en vecka.' },
    groupBannedForGood: { title: 'Avstängd från en grupp', body: 'Du är avstängd från {group} för gott.' },
    groupRequestOne: { title: 'Ansökningar om att komma tillbaka', body: 'Någon vill gå med i {group} igen.' },
    groupRequestMany: { title: 'Ansökningar om att komma tillbaka', body: '{count} personer vill gå med i {group} igen.' },
    groupBack: { title: 'Ansökan godkänd', body: 'Du är med i {group} igen.' },
    groupAddAgain: { title: 'Ansökan godkänd', body: 'En admin kan lägga till dig i {group} igen.' },
    groupDeclinedWait: { title: 'Ansökan inte godkänd', body: 'Din ansökan till {group} godkändes inte. Du kan ansöka igen {date}.' },
    groupDeclinedClosed: {
      title: 'Ansökan inte godkänd',
      body: 'Din ansökan till {group} godkändes inte. Admin tar inte längre emot ansökningar från dig till den här gruppen.',
    },
    familyJoined: { title: 'Någon gick med i din familj', body: '{name} gick med i din familj på Hevalo.' },
    familyAdded: {
      title: 'Du har lagts till i en familj',
      body: '{owner} lade till dig i sin familj på Hevalo. Familjen ser din XP den här veckan. Du kan lämna i Inställningar › Familj.',
    },
    familyEnded: { title: 'Din familj har avslutats', body: '{owner} avslutade familjen på Hevalo.' },
    familyRemoved: { title: 'Du är inte längre med i familjen', body: '{owner} tog bort dig från sin familj på Hevalo.' },
    familyLeft: { title: 'Någon lämnade din familj', body: '{name} lämnade din familj på Hevalo.' },
    familyAsked: {
      title: '{child} har bett dig om något',
      body: '{child} vill ha något som kostar pengar. Du kan svara i Inställningar › Familj.',
    },
    familyThirteen: {
      title: '{child} har fyllt 13',
      body: '{child} kan nu få ett eget konto, kopplat till dig med föräldrakontroll. Du kan ordna det i Inställningar › Familj.',
    },
    familyPinLockedHour: {
      title: 'Familjens PIN-kod är låst',
      body:
        'Någon skrev fel PIN-kod många gånger på en telefon som visar ditt barns profil, så koden är låst i en timme. ' +
        'Du kan välja en ny i Inställningar › Familj.',
    },
    familyPinLockedHours: {
      title: 'Familjens PIN-kod är låst',
      body:
        'Någon skrev fel PIN-kod många gånger på en telefon som visar ditt barns profil, så koden är låst i {hours} timmar. ' +
        'Du kan välja en ny i Inställningar › Familj.',
    },
    parentalConnected: {
      title: 'Föräldrakontrollen kopplad',
      body: '{teen} har kopplat dig som förälder. Nu kan du se lärandet och ställa in gränser.',
    },
    parentalParentAdded: {
      title: 'En förälder till har kopplats',
      body: '{parent} har kopplats som förälder till {teen} och kan göra inställningarna strängare, men inte mildare.',
    },
    parentalEndedByTeen: { title: 'Föräldrakontrollen avslutad', body: '{teen} kopplade bort dig från sin föräldrakontroll.' },
    parentalEndedLeft: { title: 'Föräldrakontrollen avslutad', body: '{parent} har inte längre tillsyn över ditt konto, som du ville.' },
    parentalEndedByParent: { title: 'Föräldrakontrollen avslutad', body: '{parent} har slutat ha tillsyn över ditt konto.' },
    parentalEndedAccount: {
      title: 'Föräldrakontrollen avslutad',
      body: '{parent}s konto kan inte längre ha tillsyn över ditt, så föräldrakontrollen har avslutats.',
    },
    parentalEndedAgeTeen: { title: 'Föräldrakontrollen avslutad', body: 'Du har fyllt 18, så föräldrakontrollen har avslutats.' },
    parentalEndedAgeParent: { title: 'Föräldrakontrollen avslutad', body: '{teen} har fyllt 18, så föräldrakontrollen har avslutats.' },
    parentalLeaveAsked: { title: 'Vill avsluta tillsynen', body: '{teen} har bett om att få avsluta tillsynen. Den slutar {date}.' },
    parentalLeaveKept: { title: 'Ni är fortfarande kopplade', body: '{teen} valde att vara fortsatt kopplad.' },
    parentalBirthTeen: {
      title: 'Din födelsemånad har rättats',
      body: '{parent} rättade din födelsemånad till {month}. Om det är fel, skriv till supporten.',
    },
    parentalBirthParent: { title: 'Födelsemånaden rättad', body: '{parent} rättade {teen}s födelsemånad till {month}.' },
    parentalChangedTeen: {
      title: 'Din föräldrakontroll har ändrats',
      body: '{parent} har ändrat dina inställningar. Öppna Föräldrakontroll för att se dem.',
    },
    parentalChangedParent: {
      title: 'Föräldrakontrollen ändrad',
      body: '{parent} har ändrat {teen}s inställningar. Öppna Föräldrakontroll för att se dem.',
    },
    parentalZone: { title: 'Tidszonen har ändrats', body: '{teen}s dag och läggdags räknas nu i {zone}.' },
    leaguePromotion: { title: 'Du har flyttats upp en liga', body: 'Förra veckan tog dig upp en liga. Utsikten är bättre här uppe.' },
    leagueTrophy: { title: 'En Pêla-vecka', body: 'Förra veckan kom du bland de tre bästa i din Okyanûs-grupp. Till och med fiskarna applåderar.' },
    badgeOne: { title: 'Ett nytt märke', body: 'Du fick {badge} i dag. Det klär dig.' },
    badgeSecret: { title: 'Ett nytt märke', body: 'Du hittade ett hemligt märke i dag. Hur hittade du det?' },
    badgeMany: { title: 'Nya märken', body: 'Du fick {count} märken i dag. Du kanske behöver en större hylla.' },
    messageGroupSticker: { title: '{group}', body: '{name} skickade ett klistermärke' },
    messageDirectSticker: { title: '{name}', body: 'Skickade ett klistermärke till dig' },
    messageGroupGift: { title: '{group}', body: '{name} skickade en present 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} bjöd in alla att spela 🎮' },
    messageDirectGift: { title: '{name}', body: 'Skickade en present till dig 🎁' },
    messageDirectGame: { title: '{name}', body: 'Bjöd in dig att spela 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} skickade ett meddelande' },
    messageDirectHidden: { title: '{name}', body: 'Skickade ett meddelande till dig' },
    gardenWatered: { title: 'Hjälp i trädgården', body: '{name} kom förbi och vattnade din trädgård. Dina växter tackar.' },
    gardenWord: { title: 'Besök i trädgården', body: '{name} kom förbi din trädgård och lämnade en vänlig hälsning. Blommorna har redan läst den.' },
    togetherAsked: { title: 'Lär er tillsammans', body: '{name} vill att ni lär er tillsammans den här veckan. Tillsammans väger orden mindre.' },
    togetherBuilt: { title: 'Ni byggde det tillsammans', body: 'Det din cirkel byggde är klart, och alla tummar är hela. Det väntar på din trädgård.' },
    togetherCheered: { title: 'Ett hejarop till dig', body: '{name} hejade på dig för dina framsteg. Vi hörde det ända hit.' },
    mentionedPost: { title: 'Du har nämnts', body: '{name} nämnde dig i ett inlägg.' },
    mentionedComment: { title: 'Du har nämnts', body: '{name} nämnde dig i en kommentar.' },
    mentionedBio: { title: 'Du har nämnts', body: '{name} nämnde dig på sin profil.' },
    usernameTicket: { title: 'Ett gratis namnbyte', body: 'Hevalo-teamet har gett dig ett byte av användarnamn. Använd det när du vill.' },
    plusTrialEnds: {
      title: 'Din gratisvecka slutar {date}',
      body: 'Vill du ha kvar Hevalo+? Då behöver du inte göra något. Annars säger du upp i mobilens appbutik före dess, så betalar du inget.',
    },
  },
  banReason: 'Anledning: ”{reason}”',
  askBack: 'Du kan ansöka om att komma tillbaka.',
};
