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
    leaguePromotion: { title: 'Du bist eine Liga aufgestiegen', body: 'Letzte Woche bist du eine Liga aufgestiegen. Von hier oben ist die Aussicht schöner.' },
    leagueTrophy: { title: 'Eine Pêla-Woche', body: 'Du warst letzte Woche unter den besten drei deiner Okyanûs-Gruppe. Sogar die Fische klatschen.' },
    badgeOne: { title: 'Ein neues Abzeichen', body: 'Du hast heute {badge} bekommen. Es steht dir gut.' },
    badgeSecret: { title: 'Ein neues Abzeichen', body: 'Du hast heute ein geheimes Abzeichen gefunden. Wie hast du das nur gefunden?' },
    badgeMany: { title: 'Neue Abzeichen', body: 'Du hast heute {count} Abzeichen bekommen. Vielleicht brauchst du ein größeres Regal.' },
    messageGroupSticker: { title: '{group}', body: '{name} hat einen Sticker geschickt' },
    messageDirectSticker: { title: '{name}', body: 'Hat dir einen Sticker geschickt' },
    messageGroupGift: { title: '{group}', body: '{name} hat ein Geschenk geschickt 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} lädt alle zum Spielen ein 🎮' },
    messageDirectGift: { title: '{name}', body: 'Hat dir ein Geschenk geschickt 🎁' },
    messageDirectGame: { title: '{name}', body: 'Lädt dich zum Spielen ein 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} hat eine Nachricht geschickt' },
    messageDirectHidden: { title: '{name}', body: 'Hat dir eine Nachricht geschickt' },
    gardenWatered: { title: 'Hilfe in deinem Garten', body: '{name} war da und hat deinen Garten gegossen. Deine Pflanzen sagen Danke.' },
    gardenWord: { title: 'Besuch in deinem Garten', body: '{name} war in deinem Garten und hat dir ein liebes Wort dagelassen. Die Blumen haben es schon gelesen.' },
    togetherAsked: { title: 'Gemeinsam lernen', body: '{name} möchte diese Woche mit dir zusammen lernen. Zusammen wiegen Wörter weniger.' },
    togetherBuilt: { title: 'Zusammen gebaut', body: 'Was euer Kreis gebaut hat, ist fertig, und alle Daumen sind noch heil. Es wartet auf deinen Garten.' },
    togetherCheered: { title: 'Ein Glückwunsch für dich', body: '{name} feiert deinen Fortschritt. Wir konnten es bis hierher hören.' },
    mentionedPost: { title: 'Du wurdest erwähnt', body: '{name} hat dich in einem Beitrag erwähnt.' },
    mentionedComment: { title: 'Du wurdest erwähnt', body: '{name} hat dich in einem Kommentar erwähnt.' },
    mentionedBio: { title: 'Du wurdest erwähnt', body: '{name} hat dich im eigenen Profil erwähnt.' },
    usernameTicket: { title: 'Benutzernamen einmal kostenlos ändern', body: 'Ein Geschenk vom Hevalo-Team. Nutze es, wann du willst.' },
    plusTrialEnds: {
      title: 'Deine kostenlose Woche endet am {date}',
      body: 'Du bleibst bei Hevalo+? Dann musst du nichts tun. Wenn nicht, kündige vorher im App-Store deines Handys und du zahlst nichts.',
    },
  },
  banReason: 'Grund: „{reason}“',
  askBack: 'Du kannst um Rückkehr bitten.',
};
