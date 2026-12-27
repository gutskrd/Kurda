import type { PushLanguage } from '../texts.js';

/** Hevalo's pushes in Dutch, addressing the reader as je, in the words the apps' notification list uses for the same news. */
export const nl: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Uit een groep verwijderd', body: 'Je bent uit {group} verwijderd. Een beheerder kan je opnieuw toevoegen.' },
    groupBannedDay: { title: 'Uit een groep verbannen', body: 'Je bent voor een dag verbannen uit {group}.' },
    groupBannedWeek: { title: 'Uit een groep verbannen', body: 'Je bent voor een week verbannen uit {group}.' },
    groupBannedForGood: { title: 'Uit een groep verbannen', body: 'Je bent voorgoed verbannen uit {group}.' },
    groupRequestOne: { title: 'Verzoeken om terug te komen', body: 'Iemand heeft gevraagd om terug te komen in {group}.' },
    groupRequestMany: { title: 'Verzoeken om terug te komen', body: '{count} mensen hebben gevraagd om terug te komen in {group}.' },
    groupBack: { title: 'Verzoek geaccepteerd', body: 'Je bent terug in {group}.' },
    groupAddAgain: { title: 'Verzoek geaccepteerd', body: 'Een beheerder kan je opnieuw toevoegen aan {group}.' },
    groupDeclinedWait: {
      title: 'Verzoek niet geaccepteerd',
      body: 'Je verzoek om terug te komen in {group} is niet geaccepteerd. Je kunt het op {date} opnieuw vragen.',
    },
    groupDeclinedClosed: {
      title: 'Verzoek niet geaccepteerd',
      body: 'Je verzoek om terug te komen in {group} is niet geaccepteerd. De beheerders nemen voor deze groep geen verzoeken meer van je aan.',
    },
    familyJoined: { title: 'Iemand is lid van je gezin geworden', body: '{name} is op Hevalo lid geworden van je gezin.' },
    familyAdded: {
      title: 'Je bent aan een gezin toegevoegd',
      body: '{owner} heeft je op Hevalo aan het gezin toegevoegd. Je gezin ziet je XP van deze week. Via Instellingen › Gezin kun je het gezin verlaten.',
    },
    familyEnded: { title: 'Je gezin is opgeheven', body: '{owner} heeft het gezin op Hevalo opgeheven.' },
    familyRemoved: { title: 'Niet meer in het gezin', body: '{owner} heeft je op Hevalo uit het gezin gehaald.' },
    familyLeft: { title: 'Iemand heeft je gezin verlaten', body: '{name} heeft je gezin op Hevalo verlaten.' },
    familyAsked: {
      title: '{child} heeft je iets gevraagd',
      body: '{child} wil graag iets wat gekocht wordt. Via Instellingen › Gezin kun je antwoorden.',
    },
    familyThirteen: {
      title: '{child} is nu 13',
      body: '{child} kan nu een eigen account krijgen, dat via ouderlijk toezicht aan jou gekoppeld blijft. Via Instellingen › Gezin kun je het instellen.',
    },
    familyPinLockedHour: {
      title: 'Je gezinspincode is geblokkeerd',
      body:
        'Op een telefoon met het profiel van je kind is de gezinspincode vaak verkeerd ingevoerd, daarom is hij een uur geblokkeerd. ' +
        'Via Instellingen › Gezin kun je een nieuwe pincode kiezen.',
    },
    familyPinLockedHours: {
      title: 'Je gezinspincode is geblokkeerd',
      body:
        'Op een telefoon met het profiel van je kind is de gezinspincode vaak verkeerd ingevoerd, daarom is hij {hours} uur geblokkeerd. ' +
        'Via Instellingen › Gezin kun je een nieuwe pincode kiezen.',
    },
    parentalConnected: {
      title: 'Ouderlijk toezicht gekoppeld',
      body: '{teen} heeft je als ouder gekoppeld. Je ziet nu hoe er geleerd wordt en kunt limieten instellen.',
    },
    parentalParentAdded: {
      title: 'Er is nog een ouder gekoppeld',
      body: '{parent} volgt nu ook {teen} en kan de instellingen strenger maken, maar niet soepeler.',
    },
    parentalEndedByTeen: { title: 'Ouderlijk toezicht gestopt', body: '{teen} heeft je ontkoppeld.' },
    parentalEndedLeft: { title: 'Ouderlijk toezicht gestopt', body: 'Het toezicht door {parent} is gestopt, zoals je vroeg.' },
    parentalEndedByParent: { title: 'Ouderlijk toezicht gestopt', body: '{parent} houdt geen toezicht meer op je account.' },
    parentalEndedAccount: { title: 'Ouderlijk toezicht gestopt', body: 'Ouderlijk toezicht met {parent} is gestopt.' },
    parentalEndedAgeTeen: { title: 'Ouderlijk toezicht gestopt', body: 'Je bent nu 18, dus ouderlijk toezicht is gestopt.' },
    parentalEndedAgeParent: { title: 'Ouderlijk toezicht gestopt', body: 'Ouderlijk toezicht is gestopt nu {teen} 18 is.' },
    parentalLeaveAsked: { title: 'Vraag om het toezicht te stoppen', body: '{teen} heeft gevraagd het toezicht te stoppen. Het stopt op {date}.' },
    parentalLeaveKept: { title: 'Jullie blijven gekoppeld', body: '{teen} blijft toch gekoppeld.' },
    parentalBirthTeen: {
      title: 'Je geboortemaand is gecorrigeerd',
      body: '{parent} heeft je geboortemaand gecorrigeerd naar {month}. Klopt dit niet, schrijf ons dan.',
    },
    parentalBirthParent: { title: 'Geboortemaand gecorrigeerd', body: '{parent} heeft de geboortemaand van {teen} gecorrigeerd naar {month}.' },
    parentalChangedTeen: {
      title: 'Je ouderlijk toezicht is gewijzigd',
      body: '{parent} heeft je instellingen gewijzigd. Open ouderlijk toezicht om te zien wat er nu is ingesteld.',
    },
    parentalChangedParent: {
      title: 'Ouderlijk toezicht gewijzigd',
      body: '{parent} heeft de instellingen van {teen} gewijzigd. Open ouderlijk toezicht om te zien wat er nu is ingesteld.',
    },
    parentalZone: { title: 'Tijdzone gewijzigd', body: 'De tijdzone van {teen} is nu {zone}.' },
    leaguePromotion: { title: 'Je bent een competitie gestegen', body: 'Vorige week ging je een competitie omhoog. Hierboven is het uitzicht mooier.' },
    leagueTrophy: { title: 'Een Pêla-week', body: 'Je eindigde vorige week in de top drie van je Okyanûs-groep. Zelfs de vissen klappen.' },
    badgeOne: { title: 'Een nieuwe badge', body: 'Je hebt vandaag {badge} verdiend. Hij staat je goed.' },
    badgeSecret: { title: 'Een nieuwe badge', body: 'Je hebt vandaag een geheime badge gevonden. Hoe heb je die gevonden?' },
    badgeMany: { title: 'Nieuwe badges', body: 'Je hebt vandaag {count} badges verdiend. Misschien heb je een grotere plank nodig.' },
    messageGroupSticker: { title: '{group}', body: '{name} heeft een sticker gestuurd' },
    messageDirectSticker: { title: '{name}', body: 'Heeft je een sticker gestuurd' },
    messageGroupGift: { title: '{group}', body: '{name} heeft een cadeau gestuurd 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} nodigt iedereen uit om te spelen 🎮' },
    messageDirectGift: { title: '{name}', body: 'Heeft je een cadeau gestuurd 🎁' },
    messageDirectGame: { title: '{name}', body: 'Nodigt je uit om te spelen 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} heeft een bericht gestuurd' },
    messageDirectHidden: { title: '{name}', body: 'Heeft je een bericht gestuurd' },
    gardenWatered: { title: 'Hulp in je tuin', body: '{name} kwam langs en gaf je tuin water. Je planten zeggen dankjewel.' },
    gardenWord: { title: 'Bezoek in je tuin', body: '{name} kwam langs in je tuin en liet een lief woordje achter. De bloemen hebben het al gelezen.' },
    togetherAsked: { title: 'Samen leren', body: '{name} vraagt of je deze week samen wilt leren. Samen zijn woorden lichter.' },
    togetherBuilt: { title: 'Samen gebouwd', body: 'Wat jullie kring aan het bouwen was, is klaar, en alle duimen zijn nog heel. Het wacht op je tuin.' },
    togetherCheered: { title: 'Een felicitatie voor jou', body: '{name} juicht je vooruitgang toe. We konden het hier horen.' },
    mentionedPost: { title: 'Je bent genoemd', body: '{name} noemde je in een bericht.' },
    mentionedComment: { title: 'Je bent genoemd', body: '{name} noemde je in een reactie.' },
    mentionedBio: { title: 'Je bent genoemd', body: '{name} noemde je op het eigen profiel.' },
    usernameTicket: { title: 'Eén keer gratis je gebruikersnaam wijzigen', body: 'Een cadeautje van het Hevalo-team. Gebruik het wanneer je wilt.' },
    plusTrialEnds: {
      title: 'Je gratis week eindigt op {date}',
      body: 'Blijf je bij Hevalo+? Dan hoef je niets te doen. Zo niet, zeg dan vóór die tijd op in de appwinkel van je telefoon en je betaalt niets.',
    },
  },
  banReason: 'Reden: ‘{reason}’',
  askBack: 'Je kunt vragen om terug te komen.',
};
