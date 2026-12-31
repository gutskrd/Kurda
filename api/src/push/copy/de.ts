import type { PushLanguage } from '../texts.js';

/** Hevalo's pushes in German, addressing the reader as du, in the words the apps' notification list uses for the same news. */
export const de: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Aus einer Gruppe entfernt', body: 'Du wurdest aus {group} entfernt. Ein Admin kann dich wieder hinzufügen.' },
    groupBannedDay: { title: 'Aus einer Gruppe gesperrt', body: 'Du wurdest für einen Tag aus {group} gesperrt.' },
    groupBannedWeek: { title: 'Aus einer Gruppe gesperrt', body: 'Du wurdest für eine Woche aus {group} gesperrt.' },
    groupBannedForGood: { title: 'Aus einer Gruppe gesperrt', body: 'Du wurdest für immer aus {group} gesperrt.' },
    groupRequestOne: { title: 'Rückkehranfragen', body: 'Jemand möchte zurück in {group}.' },
    groupRequestMany: { title: 'Rückkehranfragen', body: '{count} Personen möchten zurück in {group}.' },
    groupBack: { title: 'Anfrage angenommen', body: 'Du bist wieder in {group}.' },
    groupAddAgain: { title: 'Anfrage angenommen', body: 'Ein Admin kann dich wieder zu {group} hinzufügen.' },
    groupDeclinedWait: {
      title: 'Anfrage nicht angenommen',
      body: 'Deine Anfrage, zu {group} zurückzukommen, wurde nicht angenommen. Du kannst am {date} wieder anfragen.',
    },
    groupDeclinedClosed: {
      title: 'Anfrage nicht angenommen',
      body: 'Deine Anfrage, zu {group} zurückzukommen, wurde nicht angenommen. Die Admins nehmen für diese Gruppe keine Anfragen mehr von dir an.',
    },
    familyJoined: { title: 'Jemand ist deiner Familie beigetreten', body: '{name} ist deiner Familie auf Hevalo beigetreten.' },
    familyAdded: {
      title: 'Du bist jetzt in einer Familie',
      body:
        '{owner} hat dich auf Hevalo zur Familie hinzugefügt. Deine Familie sieht diese Woche deine XP. ' +
        'Unter Einstellungen › Familie kannst du sie verlassen.',
    },
    familyEnded: { title: 'Deine Familie wurde aufgelöst', body: '{owner} hat die Familie auf Hevalo aufgelöst.' },
    familyRemoved: { title: 'Nicht mehr in der Familie', body: '{owner} hat dich auf Hevalo aus der Familie genommen.' },
    familyLeft: { title: 'Jemand hat deine Familie verlassen', body: '{name} hat deine Familie auf Hevalo verlassen.' },
    familyAsked: {
      title: '{child} hat dich um etwas gebeten',
      body: '{child} wünscht sich etwas, das gekauft wird. Unter Einstellungen › Familie kannst du antworten.',
    },
    familyThirteen: {
      title: '{child} ist jetzt 13',
      body:
        '{child} kann jetzt ein eigenes Konto haben, das über die Elternkontrolle mit dir verbunden bleibt. ' +
        'Unter Einstellungen › Familie kannst du es einrichten.',
    },
    familyPinLockedHour: {
      title: 'Deine Familien-PIN ist gesperrt',
      body:
        'Auf einem Handy mit dem Profil deines Kindes wurde die Familien-PIN oft falsch eingegeben, deshalb ist sie für eine Stunde gesperrt. ' +
        'Unter Einstellungen › Familie kannst du eine neue PIN wählen.',
    },
    familyPinLockedHours: {
      title: 'Deine Familien-PIN ist gesperrt',
      body:
        'Auf einem Handy mit dem Profil deines Kindes wurde die Familien-PIN oft falsch eingegeben, deshalb ist sie für {hours} Stunden gesperrt. ' +
        'Unter Einstellungen › Familie kannst du eine neue PIN wählen.',
    },
    parentalConnected: {
      title: 'Elternkontrolle verbunden',
      body: '{teen} hat dich als Elternteil verbunden. Du siehst jetzt den Lernfortschritt und kannst Grenzen festlegen.',
    },
    parentalParentAdded: {
      title: 'Ein weiterer Elternteil ist verbunden',
      body: '{parent} begleitet jetzt auch {teen} und kann die Einstellungen strenger machen, aber nicht lockerer.',
    },
    parentalEndedByTeen: { title: 'Elternkontrolle beendet', body: '{teen} hat die Verbindung zu dir getrennt.' },
    parentalEndedLeft: { title: 'Elternkontrolle beendet', body: 'Die Begleitung durch {parent} ist beendet, wie du es wolltest.' },
    parentalEndedByParent: { title: 'Elternkontrolle beendet', body: '{parent} begleitet dein Konto nicht mehr.' },
    parentalEndedAccount: { title: 'Elternkontrolle beendet', body: 'Die Elternkontrolle mit {parent} ist beendet.' },
    parentalEndedAgeTeen: { title: 'Elternkontrolle beendet', body: 'Du bist jetzt 18, deshalb ist die Elternkontrolle beendet.' },
    parentalEndedAgeParent: { title: 'Elternkontrolle beendet', body: 'Die Elternkontrolle ist beendet, weil {teen} jetzt 18 ist.' },
    parentalLeaveAsked: { title: 'Die Begleitung soll enden', body: '{teen} möchte die Begleitung beenden. Sie endet am {date}.' },
    parentalLeaveKept: { title: 'Ihr bleibt verbunden', body: '{teen} bleibt doch verbunden.' },
    parentalBirthTeen: {
      title: 'Dein Geburtsmonat wurde korrigiert',
      body: '{parent} hat deinen Geburtsmonat auf {month} korrigiert. Wenn das nicht stimmt, schreib uns.',
    },
    parentalBirthParent: { title: 'Geburtsmonat korrigiert', body: '{parent} hat den Geburtsmonat von {teen} auf {month} korrigiert.' },
    parentalChangedTeen: {
      title: 'Deine Elternkontrolle wurde geändert',
      body: '{parent} hat deine Einstellungen geändert. Öffne die Elternkontrolle, um zu sehen, was jetzt gilt.',
    },
    parentalChangedParent: {
      title: 'Elternkontrolle geändert',
      body: '{parent} hat die Einstellungen von {teen} geändert. Öffne die Elternkontrolle, um zu sehen, was jetzt gilt.',
    },
    parentalZone: { title: 'Zeitzone geändert', body: 'Die Zeitzone von {teen} ist jetzt {zone}.' },
    leaguePromotion: { title: 'Du bist aufgestiegen! 🏔️', body: 'Schöne Aussicht hier oben.' },
    leagueTrophy: { title: 'Unter den ersten drei! 🏆', body: 'Sogar die Fische klatschen.' },
    badgeOne: { title: 'Neues Abzeichen: {badge}', body: 'Es steht dir gut.' },
    badgeSecret: { title: 'Ein geheimes Abzeichen! 🤫', body: 'Wie hast du das geschafft?' },
    badgeMany: { title: '{count} neue Abzeichen', body: 'Du brauchst ein größeres Regal.' },
    messageGroupVoice: { title: '{group}', body: '{name} hat eine Sprachnachricht geschickt' },
    messageDirectVoice: { title: '{name}', body: 'Hat dir eine Sprachnachricht geschickt' },
    messageGroupSticker: { title: '{group}', body: '{name} hat einen Sticker geschickt' },
    messageDirectSticker: { title: '{name}', body: 'Hat dir einen Sticker geschickt' },
    messageGroupPost: { title: '{group}', body: '{name} hat einen Beitrag geteilt' },
    messageDirectPost: { title: '{name}', body: 'Hat einen Beitrag mit dir geteilt' },
    messageGroupGift: { title: '{group}', body: '{name} hat ein Geschenk geschickt 🎁' },
    messageGroupGame: { title: '{group}', body: '{name}: {game}. Wer macht mit? 🎮' },
    messageDirectGift: { title: '{name}', body: 'Hat dir ein Geschenk geschickt 🎁' },
    messageDirectGame: { title: '{name}', body: '{game}. Bist du dabei? 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} hat eine Nachricht geschickt' },
    messageDirectHidden: { title: '{name}', body: 'Hat dir eine Nachricht geschickt' },
    gardenWatered: { title: '{name} hat deinen Garten gegossen 💧', body: 'Deine Pflanzen sagen danke.' },
    gardenWord: { title: '{name} war in deinem Garten', body: 'Und hat etwas Nettes dagelassen.' },
    togetherAsked: { title: '{name} will mit dir lernen', body: 'Zu zweit macht es mehr Spaß.' },
    togetherBuilt: { title: 'Ihr habt es gebaut! 🔨', body: 'Und alle Daumen sind heil.' },
    togetherCheered: { title: '{name} klatscht für dich 👏', body: 'Ich hab’s bis hier gehört.' },
    jointAsked: { title: '{name} will mit dir zeichnen ✏️', body: 'Ein Blatt, viele Hände. Ellbogen einziehen!' },
    jointJoined: { title: '{name} hat Ja gesagt! ✏️', body: 'Das Blatt liegt bereit. Komm zeichnen!' },
    jointDeclined: { title: '{name} kann diesmal nicht', body: 'Mehr Platz auf dem Blatt für dich!' },
    jointPosted: { title: 'Euer Beitrag ist online 🎉', body: 'Der gehört an den Kühlschrank.' },
    mentionedPost: { title: '{name} hat dich erwähnt', body: 'In einem Beitrag. Neugierig?' },
    mentionedComment: { title: '{name} hat dich erwähnt', body: 'In einem Kommentar. Neugierig?' },
    mentionedBio: { title: '{name} hat dich erwähnt', body: 'Im Profil. Neugierig?' },
    usernameTicket: { title: 'Ein Geschenk von Hevalo 🎁', body: 'Einmal gratis den Benutzernamen ändern.' },
    detailsCorrected: { title: 'Deine Daten wurden berichtigt', body: 'Das Hevalo-Team hat dein Konto aktualisiert.' },
    emailMoving: { title: 'Dein Konto bekommt eine andere E-Mail', body: 'Das warst nicht du? Hier kannst du es stoppen.' },
    followed: { title: '{name} folgt dir 👋', body: 'Folge zurück und ihr seid befreundet.' },
    friendsNow: { title: 'Du und {name} seid befreundet 🎉', body: 'Sag mal silav!' },
    followRequest: { title: '{name} möchte dir folgen 👋', body: 'Einverstanden?' },
    letIn: { title: '{name} hat dich angenommen 🎉', body: 'Schau mal vorbei.' },
    sharedPhoto: { title: '{name} hat ein Foto gepostet 📷', body: 'Komm gucken.' },
    sharedPoll: { title: '{name} hat eine Frage 🤔', body: 'Was sagst du?' },
    sharedVoice: { title: '{name} hat etwas aufgenommen 🎧', body: 'Drück auf Play.' },
    sharedWords: { title: '{name} hat etwas geschrieben ✍️', body: 'Komm es lesen.' },
    sharedDay: { title: '{name} hat den Tag geteilt', body: 'Guck mal rein 👀' },
    commented: { title: '{name} zu deinem Beitrag 💬', body: 'Komm es lesen.' },
    answered: { title: '{name} hat dir geantwortet 💬', body: 'Komm es lesen.' },
    reactedPost: { title: '{name} hat reagiert {emoji}', body: 'Auf deinen Beitrag.' },
    reactedDay: { title: '{name} hat reagiert {emoji}', body: 'Auf deinen Tag.' },
    postGift: { title: '{name} schenkt deinem Beitrag etwas 🎁', body: 'Komm es dir ansehen.' },
    postGiftUnnamed: { title: 'Ein Geschenk für deinen Beitrag 🎁', body: 'Komm es dir ansehen.' },
    plusTrialEnds: {
      title: 'Deine kostenlose Woche endet am {date}',
      body: 'Du bleibst bei Hevalo+? Dann musst du nichts tun. Wenn nicht, kündige vorher im App-Store deines Handys und du zahlst nichts.',
    },
  },
  games: { stories: 'Geschichten' },
  banReason: 'Grund: „{reason}“',
  askBack: 'Du kannst um Rückkehr bitten.',
};
