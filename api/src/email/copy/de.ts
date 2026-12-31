import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in German, addressing the reader as du and naming screens as the app does (web/src/i18n/de.ts). */
export const de: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Bestätige deine E-Mail-Adresse',
      text: 'Willkommen bei Hevalo! Die Taube möchte nur wissen, ob sie am richtigen Fenster ist.\n\nBestätige deine E-Mail-Adresse, um die Einrichtung deines Kontos abzuschließen: {link}\n\nDer Link ist 24 Stunden gültig. Falls du kein Hevalo-Konto erstellt hast, kannst du diese E-Mail ignorieren.\n\nDein Hevalo-Team',
      button: 'E-Mail-Adresse bestätigen',
    },
    'verify-email-code': {
      subject: 'Dein Bestätigungscode für Hevalo',
      text: 'Willkommen bei Hevalo! Die Taube hat dir deinen Code gebracht.\n\nGib diesen Code ein, um die Einrichtung deines Kontos abzuschließen:\n\n{code}\n\nDer Code ist 15 Minuten lang gültig.\n\nFalls du diesen Code nicht angefordert hast, kannst du diese E-Mail ignorieren.\n\nDein Hevalo-Team',
    },
    'password-reset': {
      subject: 'Passwort zurücksetzen',
      text: 'Hallo {username},\n\njemand möchte das Passwort für dein Hevalo-Konto zurücksetzen. Wenn du das warst, wähle über diesen Link ein neues Passwort:\n\n{link}\n\nDer Link ist eine Stunde lang gültig und funktioniert nur einmal.\n\nFalls du das nicht angefordert hast, kannst du diese E-Mail ignorieren: Dein Passwort bleibt, wie es ist.\n\nWenn du solche E-Mails immer wieder bekommst, ohne sie angefordert zu haben, schreib uns. Wir helfen dir, dein Konto zu schützen.\n\nDein Hevalo-Team',
      button: 'Neues Passwort festlegen',
    },
    'password-changed': {
      subject: 'Dein Passwort wurde geändert',
      text: 'Hallo {username},\n\ndas Passwort für dein Hevalo-Konto wurde gerade geändert.\n\nWenn du das warst, musst du nichts weiter tun.\n\nWenn nicht, setze dein Passwort sofort zurück (wähle auf dem Anmeldebildschirm „Passwort vergessen?“) und wende dich an unseren Support.\n\nDein Hevalo-Team',
    },
    'username-changed': {
      subject: 'Dein Benutzername wurde geändert',
      text: 'Hallo {username},\n\nder Benutzername deines Hevalo-Kontos wurde gerade von {previous} in {username} geändert ({time}).\n\nWenn du das warst, musst du nichts weiter tun. Dein alter Benutzername bleibt {holdDays} Tage lang für dich reserviert, damit ihn niemand sonst übernehmen kann.\n\nWenn nicht, ändere sofort dein Passwort (Einstellungen › Passwort) und wende dich an unseren Support.\n\nDein Hevalo-Team',
    },
    'details-corrected': {
      subject: 'Wir haben deine Kontodaten berichtigt',
      text: 'Hallo {username},\n\ndas Hevalo-Team hat dein Konto berichtigt. Das steht jetzt darin:\n\nName: {name}\nBenutzername: {username}\n\nDein Passwort und alles, was du gemacht hast, bleiben, wie sie sind.\n\nWenn etwas nicht stimmt, schreib uns.\n\nDein Hevalo-Team',
    },
    'email-move': {
      subject: 'Schließe die Umstellung deines Hevalo-Kontos ab',
      text: 'Hallo {username},\n\ndas Hevalo-Team stellt dein Konto auf diese E-Mail-Adresse um. Wähle zum Abschluss ein neues Passwort:\n\n{link}\n\nDer Link ist drei Tage lang gültig und funktioniert nur einmal. Danach meldest du dich mit dieser Adresse und dem neuen Passwort an. Du wirst auf allen Geräten abgemeldet.\n\nFalls du das nicht angefordert hast, kannst du diese E-Mail ignorieren: Es ändert sich nichts.\n\nDein Hevalo-Team',
      button: 'Neues Passwort wählen',
    },
    'email-moving': {
      subject: 'Dein Hevalo-Konto wird auf eine andere E-Mail-Adresse umgestellt',
      text: 'Hallo {username},\n\ndas Hevalo-Team stellt dein Konto auf die Adresse {address} um. Das geschieht, sobald der Link benutzt wird, den wir dorthin geschickt haben.\n\nWenn du darum gebeten hast, musst du nichts weiter tun.\n\nWenn nicht, setze dein Passwort sofort zurück (wähle auf dem Anmeldebildschirm „Passwort vergessen?“). Das stoppt die Umstellung.\n\nDein Hevalo-Team',
    },
    'oauth-no-password': {
      subject: 'Lege ein Passwort für dein Konto fest',
      text: 'Hallo {username},\n\njemand möchte das Passwort für dein Hevalo-Konto zurücksetzen. Dein Konto hat aber noch kein Passwort, weil du dich über einen anderen Dienst anmeldest.\n\nWenn du dich auch mit deiner E-Mail-Adresse und einem Passwort anmelden möchtest, lege hier eines fest: {link}\n\nDer Link ist eine Stunde lang gültig. Falls du das nicht angefordert hast, kannst du diese E-Mail ignorieren: Es ändert sich nichts.\n\nDein Hevalo-Team',
      button: 'Passwort festlegen',
    },
    'deletion-notice': {
      subject: 'Dein Konto wird gelöscht',
      text: 'Hallo {username},\n\ndu hast uns gebeten, dein Hevalo-Konto zu löschen. In {graceDays} Tagen wird es mit allen Inhalten endgültig gelöscht.\n\nWenn du es dir anders überlegst, melde dich vorher einfach wieder an: Dann wird die Löschung abgebrochen, und dein Konto und dein Fortschritt bleiben erhalten.\n\nFalls du das nicht angefordert hast, melde dich jetzt an und ändere dein Passwort.\n\nDein Hevalo-Team',
    },
    'moderation-urgent': {
      subject: 'Neue dringende Meldung zu prüfen',
      text: 'Eine neue dringende Meldung auf Hevalo muss so bald wie möglich geprüft werden.\n\nHier öffnen: {link}\n\nHevalo-Moderation',
      button: 'Meldung öffnen',
    },
    'copyright-received': {
      subject: 'Deine Urheberrechtsmeldung ist eingegangen ({reference})',
      text: 'Danke. Deine Urheberrechtsmeldung zu {link} ist bei uns eingegangen.\n\nDeine Referenz lautet {reference}. Ein Mensch bei Hevalo prüft sie und schickt dir unsere Entscheidung per E-Mail.\n\nWenn du noch etwas ergänzen möchtest, schreib an {contact} und gib deine Referenz an.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Deine Urheberrechtsmeldung: Inhalt entfernt ({reference})',
      text: 'Wir haben deine Urheberrechtsmeldung {reference} geprüft und den gemeldeten Inhalt entfernt oder den Zugriff darauf gesperrt.\n\nDie Person, die ihn gepostet hat, wurde über den Grund informiert. Falls sie eine Gegendarstellung einreicht, leiten wir dir eine Kopie weiter.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Deine Urheberrechtsmeldung: unsere Entscheidung ({reference})',
      text: 'Wir haben deine Urheberrechtsmeldung {reference} geprüft, ihr stattgegeben und Maßnahmen gegen das betreffende Konto ergriffen.\n\nDeine Meldung bezog sich auf keinen einzelnen Beitrag, den wir hätten entfernen können, deshalb wurde ihretwegen nichts entfernt. Falls das Material noch auf Hevalo zu finden ist, schreib an {contact}, mit dem genauen Link dazu und deiner Referenz.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Deine Urheberrechtsmeldung: unsere Entscheidung ({reference})',
      text: 'Wir haben deine Urheberrechtsmeldung {reference} geprüft und den Inhalt nicht entfernt. Anhand der Meldung konnten wir nicht bestätigen, dass er deine Rechte verletzt.\n\nWenn du uns mehr dazu sagen kannst, schreib an {contact} und gib deine Referenz an.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Gegendarstellung zu deiner Urheberrechtsmeldung ({reference})',
      text: 'Die Person, die den in {reference} gemeldeten Inhalt gepostet hat, hat eine Gegendarstellung eingereicht. Sie gibt an, der Inhalt sei irrtümlich oder aufgrund einer falschen Zuordnung entfernt worden. Ihre Gegendarstellung, wie sie sie eingereicht hat:\n\nName: {name}\nAnschrift: {address}\nTelefon: {phone}\nE-Mail: {email}\n\nBegründung:\n{statement}\n\nSie versichert unter Strafe des Meineids, in gutem Glauben der Ansicht zu sein, dass der Inhalt irrtümlich oder aufgrund einer falschen Zuordnung entfernt wurde, unterwirft sich der Zuständigkeit der in 17 U.S.C. §512(g)(3)(D) genannten Gerichte und nimmt Zustellungen von dir an. Unterschrift: {signature}\n\nWenn du uns nicht vor dem {restoreDate} unter {contact} mitteilst, dass du Klage eingereicht hast, um die Rechtsverletzung zu unterbinden, stellen wir den Inhalt möglicherweise wieder her.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Neue Anmeldung bei deinem Hevalo-Konto',
      text: 'Hallo {username},\n\nwir haben eine neue Anmeldung bei deinem Hevalo-Konto bemerkt, auf einem Gerät, auf dem es noch nie verwendet wurde ({time}).\n\nWenn du das warst, musst du nichts tun.\n\nWenn nicht, setze dein Passwort sofort zurück (wähle auf dem Anmeldebildschirm „Passwort vergessen?“). Damit wirst du auf allen Geräten abgemeldet.\n\nDein Hevalo-Team',
    },
    'session-ended': {
      subject: 'Zum Schutz deines Kontos haben wir eines deiner Geräte abgemeldet',
      text: 'Hallo {username},\n\ndeine Hevalo-Anmeldung auf einem deiner Geräte wurde auf einem anderen Gerät benutzt ({time}). Das kann bedeuten, dass jemand sie kopiert hat. Deshalb haben wir dieses Gerät abgemeldet, damit dein Konto sicher bleibt.\n\nWenn du das warst, melde dich einfach wieder an.\n\nWenn nicht, setze dein Passwort sofort zurück (wähle auf dem Anmeldebildschirm „Passwort vergessen?“). Damit wirst du auf allen Geräten abgemeldet.\n\nDein Hevalo-Team',
    },
    'sign-in-attempts': {
      subject: 'Viele fehlgeschlagene Anmeldeversuche bei deinem Hevalo-Konto',
      text: 'Hallo {username},\n\njemand hat mehrmals ein falsches Passwort für dein Hevalo-Konto eingegeben. Deshalb haben wir Anmeldungen von neuen Geräten vorübergehend gesperrt ({time}). Geräte, die du bereits nutzt, sind davon nicht betroffen.\n\nWenn du das warst, warte ein wenig oder setze dein Passwort zurück (wähle auf dem Anmeldebildschirm „Passwort vergessen?“).\n\nWenn nicht, wurde dein Passwort nicht geändert. Es ist aber eine gute Idee, ein neues zu wählen, das du nirgendwo sonst verwendest.\n\nDein Hevalo-Team',
    },
    'security-alert': {
      subject: 'Hevalo-Sicherheitswarnung: {headline}',
      text: 'Auf Hevalo braucht etwas deine Aufmerksamkeit:\n\n{list}\n\nÖffne das Sicherheitsprotokoll, um zu sehen, was passiert ist, und markiere es als geprüft: {link}\n\nWenn du das warst, musst du nichts weiter tun. Wenn nicht, ändere sofort dein Passwort.\n\nHevalo-Sicherheit',
      button: 'Sicherheitsprotokoll öffnen',
    },
    'account-suspended': {
      subject: 'Dein Hevalo-Konto ist gesperrt',
      text: 'Hallo {username},\n\ndein Hevalo-Konto ist bis {until} gesperrt. {statement}\n\nDie Regel: {rule}.\n\n{content}\n\n{review}\n\nDu findest, wir haben uns geirrt? Innerhalb von sechs Monaten kannst du einen Menschen bitten, sich die Sache noch einmal anzusehen. Melde dich an, um die Begründung zu lesen und eine Überprüfung zu beantragen: {link}\n\nDu kannst diese Entscheidung auch vor Gericht bringen oder einer zertifizierten außergerichtlichen Streitbeilegungsstelle vorlegen.\n\nDort kannst du auch eine Kopie deiner Daten anfordern oder die Löschung deines Kontos beantragen.\n\nDein Hevalo-Team',
      button: 'Bei Hevalo anmelden',
    },
    'account-closed': {
      subject: 'Dein Hevalo-Konto wurde geschlossen',
      text: 'Hallo {username},\n\ndein Hevalo-Konto wurde geschlossen, und du kannst es nicht mehr nutzen. {statement}\n\nDie Regel: {rule}.\n\n{content}\n\n{review}\n\nDu findest, wir haben uns geirrt? Innerhalb von sechs Monaten kannst du einen Menschen bitten, sich die Sache noch einmal anzusehen. Melde dich an, um die Begründung zu lesen und eine Überprüfung zu beantragen: {link}\n\nDu kannst diese Entscheidung auch vor Gericht bringen oder einer zertifizierten außergerichtlichen Streitbeilegungsstelle vorlegen.\n\nDort kannst du auch eine Kopie deiner Daten anfordern oder die Löschung deines Kontos beantragen.\n\nDein Hevalo-Team',
      button: 'Bei Hevalo anmelden',
    },
    'parental-ended': {
      subject: 'Die Elternkontrolle für {teen} wurde beendet',
      text: 'Hallo {username},\n\n{teen} hat dein Konto auf Hevalo von der Elternkontrolle getrennt ({time}). Du kannst die Lernzeit und den Fortschritt nicht mehr sehen und die Einstellungen nicht mehr ändern.\n\nWenn ihr wieder verbunden sein möchtet, sprecht zuerst miteinander. Unter Einstellungen › Elternkontrolle kannst du einen neuen Code erstellen, den {teen} dann im eigenen Konto eingibt.\n\nDein Hevalo-Team',
    },
    'parental-parent-added': {
      subject: 'Ein weiteres Elternteil wurde mit {teen} verbunden',
      text: 'Hallo {username},\n\n{parent} wurde auf Hevalo als Elternteil mit {teen} verbunden ({time}). {parent} kann jetzt die Lernzeit und den Fortschritt von {teen} sehen und die Einstellungen strenger machen, aber nicht lockerer.\n\nWenn du nicht weißt, wer das ist, sprich mit {teen} und wende dich an unseren Support. {teen} kann unter Einstellungen › Elternkontrolle auch darum bitten, die Begleitung durch ein Elternteil zu beenden.\n\nDein Hevalo-Team',
    },
    'parental-leave-requested': {
      subject: '{teen} möchte die Begleitung beenden',
      text: 'Hallo {username},\n\n{teen} hat auf Hevalo darum gebeten, nicht mehr von dir begleitet zu werden ({time}). Die Begleitung endet am {endsOn}, sofern du {teen} nicht schon früher gehen lässt. Bis dahin bleibt alles so, wie du es eingestellt hast.\n\nAm besten sprecht ihr zuerst miteinander. Wenn du {teen} jetzt gehen lassen möchtest, öffne Einstellungen › Elternkontrolle › {teen}.\n\nDein Hevalo-Team',
    },
    'family-child-added': {
      subject: 'Du hast ein Kinderprofil für {child} erstellt',
      text: 'Hallo {username},\n\ndu hast auf Hevalo ein Kinderprofil für {child} erstellt ({time}). Als Elternteil hast du zugestimmt, dass Hevalo speichert, was das Lernen braucht: Vorname oder Spitzname, Geburtsmonat und -jahr, Avatar, das Gelernte und die Zeit in der App, Zeitzone und Sprache seines Handys sowie die Handys, auf denen das Profil angemeldet ist. Diese Daten dienen nur dem Lernen und deinen Einstellungen: Sie werden nie für Werbung genutzt und nie verkauft. Außerhalb deiner Familie sehen andere nur zweierlei: die Spielzüge deines Kindes, wobei es als „Spieler“ mit einer Nummer erscheint, und auf einem Zertifikat, das es bekommt, seinen Vornamen und den ersten Buchstaben seines Nachnamens. Verarbeitet werden sie nur von den Diensten, die Hevalo hosten, seine E-Mails versenden und seine Benachrichtigungen zustellen.\n\nUnter Einstellungen › Familie kannst du jederzeit sehen, was {child} lernt, die Daten herunterladen und das Profil löschen. Wie Hevalo mit Kinderdaten umgeht: {privacy}\n\nFalls du dieses Profil nicht erstellt hast oder es sofort löschen möchtest, öffne diesen Link: {link}\n\nEr zeigt dir, um welches Profil es geht, und löscht es erst, wenn du dort bestätigst. Der Link ist 7 Tage lang gültig. Danach kannst du das Profil in der App löschen.\n\nDein Hevalo-Team',
      button: 'Profil ansehen und löschen',
    },
    'family-child-unused': {
      subject: 'Das Profil von {child} wird bald gelöscht',
      text: 'Hallo {username},\n\ndas Kinderprofil von {child} wurde auf Hevalo seit elf Monaten nicht genutzt. Ein ungenutztes Kinderprofil wird nach einem Jahr mit allen Inhalten gelöscht, dieses also in etwa einem Monat.\n\nUm es zu behalten, öffne diesen Link: {link}\n\nDer Link ist 45 Tage lang gültig. Wenn es lieber gleich gelöscht werden soll, lösche es unter Einstellungen › Familie.\n\nDein Hevalo-Team',
      button: 'Profil behalten',
    },
    'plus-trial-ends': {
      subject: 'Deine Gratiswoche bei Hevalo+ endet am {date}',
      text: 'Hallo {username},\n\ndeine Gratiswoche bei Hevalo+ endet am {date}. Wenn du dabeibleibst, beginnt dann dein Abo mit der ersten Zahlung.\n\nWenn du nicht weitermachen möchtest, kündige vorher im App-Store deines Handys: {link}\n\nAlle Lektionen bleiben so oder so kostenlos.\n\nDein Hevalo-Team',
      button: 'Abo verwalten',
    },
    'plus-renews': {
      subject: 'Dein Jahresabo für Hevalo+ verlängert sich am {date}',
      text: 'Hallo {username},\n\ndein Jahresabo für Hevalo+ verlängert sich am {date}, dann wird die Zahlung für das nächste Jahr fällig. Wenn du dabeibleibst, musst du nichts tun.\n\nUm dein Abo zu ändern oder zu kündigen, öffne vorher den App-Store deines Handys: {link}\n\nDanke, dass du Hevalo am Laufen hältst.\n\nDein Hevalo-Team',
      button: 'Abo verwalten',
    },
    'plus-renews-half': {
      subject: 'Dein Halbjahresabo für Hevalo+ verlängert sich am {date}',
      text: 'Hallo {username},\n\ndein Halbjahresabo für Hevalo+ verlängert sich am {date}, dann wird die Zahlung für die nächsten sechs Monate fällig. Wenn du dabeibleibst, musst du nichts tun.\n\nUm dein Abo zu ändern oder zu kündigen, öffne vorher den App-Store deines Handys: {link}\n\nDanke, dass du Hevalo am Laufen hältst.\n\nDein Hevalo-Team',
      button: 'Abo verwalten',
    },
    'plus-anniversary': {
      subject: 'Dein Monatsabo für Hevalo+ verlängert sich als Nächstes am {date}',
      text: 'Hallo {username},\n\neinmal im Jahr eine kurze Erinnerung, damit dich keine Abbuchung überrascht: Dein Hevalo+ verlängert sich jeden Monat, das nächste Mal am {date}, mit der Zahlung für diesen Monat. Wenn du dabeibleibst, musst du nichts tun.\n\nUm dein Abo zu ändern oder zu kündigen, öffne den App-Store deines Handys: {link}\n\nDanke, dass du Hevalo am Laufen hältst.\n\nDein Hevalo-Team',
      button: 'Abo verwalten',
    },
  },
  help: 'Brauchst du Hilfe? Schreib an {email}.',
  fallback: 'Falls der Button nicht funktioniert, kopiere diesen Link:',
};
