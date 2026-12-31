import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in Dutch, addressing the reader as je and naming screens as the app does (web/src/i18n/nl.ts). */
export const nl: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Bevestig je e-mailadres',
      text: 'Welkom bij Hevalo! De duif wil alleen even weten of hij bij het goede raam is.\n\nBevestig je e-mailadres om het aanmaken van je account af te ronden: {link}\n\nDe link is 24 uur geldig. Heb je geen Hevalo-account aangemaakt? Dan kun je deze e-mail negeren.\n\nHet Hevalo-team',
      button: 'E-mailadres bevestigen',
    },
    'verify-email-code': {
      subject: 'Je verificatiecode voor Hevalo',
      text: 'Welkom bij Hevalo! De duif heeft je code gebracht.\n\nVoer deze code in om het aanmaken van je account af te ronden:\n\n{code}\n\nDe code is 15 minuten geldig.\n\nHeb je deze code niet aangevraagd? Dan kun je deze e-mail negeren.\n\nHet Hevalo-team',
    },
    'password-reset': {
      subject: 'Stel je wachtwoord opnieuw in',
      text: 'Hallo {username},\n\nIemand heeft gevraagd om het wachtwoord van je Hevalo-account opnieuw in te stellen. Was jij dat? Kies dan via deze link een nieuw wachtwoord:\n\n{link}\n\nDe link is een uur geldig en werkt maar één keer.\n\nHeb je dit niet aangevraagd? Dan kun je deze e-mail negeren: je wachtwoord blijft hetzelfde.\n\nKrijg je deze e-mails steeds opnieuw zonder dat je erom vraagt? Laat het ons weten, dan helpen we je je account te beveiligen.\n\nHet Hevalo-team',
      button: 'Nieuw wachtwoord instellen',
    },
    'password-changed': {
      subject: 'Je wachtwoord is gewijzigd',
      text: 'Hallo {username},\n\nHet wachtwoord van je Hevalo-account is zojuist gewijzigd.\n\nWas jij dat? Dan hoef je verder niets te doen.\n\nWas jij het niet? Stel dan meteen een nieuw wachtwoord in (kies ‘Wachtwoord vergeten?’ op het inlogscherm) en neem contact met ons op.\n\nHet Hevalo-team',
    },
    'username-changed': {
      subject: 'Je gebruikersnaam is gewijzigd',
      text: 'Hallo {username},\n\nDe gebruikersnaam van je Hevalo-account is zojuist gewijzigd van {previous} in {username} ({time}).\n\nWas jij dat? Dan hoef je verder niets te doen. Je oude gebruikersnaam blijft {holdDays} dagen voor je gereserveerd, zodat niemand anders hem kan nemen.\n\nWas jij het niet? Wijzig dan meteen je wachtwoord (Instellingen › Wachtwoord) en neem contact met ons op.\n\nHet Hevalo-team',
    },
    'details-corrected': {
      subject: 'We hebben je accountgegevens verbeterd',
      text: 'Hallo {username},\n\nHet Hevalo-team heeft je account verbeterd. Dit staat er nu:\n\nNaam: {name}\nGebruikersnaam: {username}\n\nJe wachtwoord en alles wat je hebt gedaan blijven zoals ze zijn.\n\nKlopt er iets niet? Laat het ons weten.\n\nHet Hevalo-team',
    },
    'email-move': {
      subject: 'Bevestig het nieuwe e-mailadres van je Hevalo-account',
      text: 'Hallo {username},\n\nHet Hevalo-team zet je account over naar dit e-mailadres. Kies een nieuw wachtwoord om het af te ronden:\n\n{link}\n\nDe link is drie dagen geldig en werkt maar één keer. Daarna log je in met dit adres en het nieuwe wachtwoord. Je wordt op alle apparaten afgemeld.\n\nHeb je dit niet aangevraagd? Dan kun je deze e-mail negeren: er verandert niets.\n\nHet Hevalo-team',
      button: 'Nieuw wachtwoord kiezen',
    },
    'email-moving': {
      subject: 'Je Hevalo-account krijgt een ander e-mailadres',
      text: 'Hallo {username},\n\nHet Hevalo-team zet je account over naar het adres {address}. Dat gebeurt zodra de link die we daarheen hebben gestuurd, wordt gebruikt.\n\nHeb je dit gevraagd? Dan hoef je verder niets te doen.\n\nHeb je dit niet gevraagd? Stel dan meteen een nieuw wachtwoord in (kies ‘Wachtwoord vergeten?’ op het inlogscherm). Daarmee gaat het niet door.\n\nHet Hevalo-team',
    },
    'oauth-no-password': {
      subject: 'Stel een wachtwoord in voor je account',
      text: 'Hallo {username},\n\nIemand heeft gevraagd om het wachtwoord van je Hevalo-account opnieuw in te stellen. Je account heeft nog geen wachtwoord, omdat je via een andere dienst inlogt.\n\nWil je ook kunnen inloggen met je e-mailadres en een wachtwoord? Stel er dan hier een in: {link}\n\nDe link is een uur geldig. Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren: er verandert niets.\n\nHet Hevalo-team',
      button: 'Wachtwoord instellen',
    },
    'deletion-notice': {
      subject: 'Je account wordt verwijderd',
      text: 'Hallo {username},\n\nJe hebt ons gevraagd je Hevalo-account te verwijderen. Over {graceDays} dagen wordt het definitief verwijderd, met alles erin.\n\nBedenk je je? Meld je dan voor die tijd weer aan: de verwijdering wordt geannuleerd, en je account en je voortgang blijven zoals ze zijn.\n\nHeb je dit niet aangevraagd? Meld je dan nu aan en wijzig je wachtwoord.\n\nHet Hevalo-team',
    },
    'moderation-urgent': {
      subject: 'Nieuwe dringende melding om te beoordelen',
      text: 'Er staat een nieuwe dringende melding op Hevalo die zo snel mogelijk beoordeeld moet worden.\n\nHier openen: {link}\n\nHevalo-moderatie',
      button: 'Melding openen',
    },
    'copyright-received': {
      subject: 'We hebben je auteursrechtmelding ontvangen ({reference})',
      text: 'Dank je. We hebben je auteursrechtmelding over {link} ontvangen.\n\nJe referentie is {reference}. Een mens bij Hevalo beoordeelt je melding en mailt je ons besluit.\n\nWil je nog iets toevoegen? Schrijf dan naar {contact} en vermeld je referentie.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Je auteursrechtmelding: inhoud verwijderd ({reference})',
      text: 'We hebben je auteursrechtmelding {reference} beoordeeld en de gemelde inhoud verwijderd of ontoegankelijk gemaakt.\n\nDegene die het heeft geplaatst, heeft te horen gekregen waarom. Stuurt die een tegenmelding, dan sturen we je een kopie door.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Je auteursrechtmelding: ons besluit ({reference})',
      text: 'We hebben je auteursrechtmelding {reference} beoordeeld, je gelijk gegeven en maatregelen genomen tegen het betrokken account.\n\nJe melding wees niet naar één bericht dat we konden verwijderen, dus er is daardoor niets verwijderd. Staat het materiaal nog op Hevalo? Schrijf dan naar {contact} met de exacte link ernaartoe en vermeld je referentie.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Je auteursrechtmelding: ons besluit ({reference})',
      text: 'We hebben je auteursrechtmelding {reference} beoordeeld en de inhoud niet verwijderd. Uit de melding konden we niet opmaken dat die inbreuk maakt op je rechten.\n\nKun je ons meer vertellen? Schrijf dan naar {contact} en vermeld je referentie.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Een tegenmelding op je auteursrechtmelding ({reference})',
      text: 'Degene die de inhoud uit {reference} heeft geplaatst, heeft een tegenmelding gestuurd. Volgens deze persoon is de inhoud per vergissing of door een verkeerde identificatie verwijderd. De tegenmelding, zoals die is verstuurd:\n\nNaam: {name}\nAdres: {address}\nTelefoon: {phone}\nE-mail: {email}\n\nToelichting:\n{statement}\n\nDeze persoon verklaart op straffe van meineed te goeder trouw te geloven dat de inhoud per vergissing of door een verkeerde identificatie is verwijderd, aanvaardt de bevoegdheid van de rechtbanken genoemd in 17 U.S.C. §512(g)(3)(D) en aanvaardt betekening van stukken door jou. Ondertekend: {signature}\n\nLaat je ons niet vóór {restoreDate} via {contact} weten dat je een rechtszaak bent begonnen om de inbreuk te stoppen, dan kunnen we de inhoud terugzetten.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Nieuwe aanmelding op je Hevalo-account',
      text: 'Hallo {username},\n\nWe zagen een nieuwe aanmelding op je Hevalo-account, op een apparaat waarop het nog niet eerder is gebruikt ({time}).\n\nWas jij dat? Dan hoef je niets te doen.\n\nWas jij het niet? Stel dan meteen een nieuw wachtwoord in (kies ‘Wachtwoord vergeten?’ op het inlogscherm). Daarmee word je op alle apparaten afgemeld.\n\nHet Hevalo-team',
    },
    'session-ended': {
      subject: 'We hebben een van je apparaten afgemeld om je account te beschermen',
      text: 'Hallo {username},\n\nDe Hevalo-aanmelding van een van je apparaten werd gebruikt op een ander apparaat ({time}). Dat kan betekenen dat iemand die heeft gekopieerd, dus hebben we dat apparaat afgemeld om je account veilig te houden.\n\nWas jij dat? Meld je dan gewoon opnieuw aan.\n\nWas jij het niet? Stel dan meteen een nieuw wachtwoord in (kies ‘Wachtwoord vergeten?’ op het inlogscherm). Daarmee word je op alle apparaten afgemeld.\n\nHet Hevalo-team',
    },
    'sign-in-attempts': {
      subject: 'Veel mislukte inlogpogingen op je Hevalo-account',
      text: 'Hallo {username},\n\nIemand heeft meerdere keren een verkeerd wachtwoord ingevoerd voor je Hevalo-account. Daarom hebben we inloggen vanaf nieuwe apparaten een tijdje gepauzeerd ({time}). Apparaten die je al gebruikt, merken daar niets van.\n\nWas jij dat? Wacht dan even of stel een nieuw wachtwoord in (kies ‘Wachtwoord vergeten?’ op het inlogscherm).\n\nWas jij het niet? Je wachtwoord is niet gewijzigd, maar het is verstandig een nieuw wachtwoord te kiezen dat je nergens anders gebruikt.\n\nHet Hevalo-team',
    },
    'security-alert': {
      subject: 'Beveiligingsmelding van Hevalo: {headline}',
      text: 'Er vraagt iets op Hevalo om je aandacht:\n\n{list}\n\nOpen het beveiligingslogboek om te zien wat er is gebeurd, en markeer het als beoordeeld: {link}\n\nWas jij dat? Dan hoef je verder niets te doen. Zo niet, wijzig dan meteen je wachtwoord.\n\nHevalo-beveiliging',
      button: 'Beveiligingslogboek openen',
    },
    'account-suspended': {
      subject: 'Je Hevalo-account is geschorst',
      text: 'Hallo {username},\n\nJe Hevalo-account is geschorst tot {until}. {statement}\n\nDe regel: {rule}.\n\n{content}\n\n{review}\n\nDenk je dat we ons hebben vergist? Binnen zes maanden kun je een mens vragen er opnieuw naar te kijken. Meld je aan om de reden te lezen en om een herbeoordeling te vragen: {link}\n\nJe kunt dit besluit ook aan de rechter voorleggen, of aan een gecertificeerde instantie voor buitengerechtelijke geschillenbeslechting.\n\nDaar kun je ook een kopie van je gegevens opvragen, of vragen om je account te verwijderen.\n\nHet Hevalo-team',
      button: 'Aanmelden bij Hevalo',
    },
    'account-closed': {
      subject: 'Je Hevalo-account is gesloten',
      text: 'Hallo {username},\n\nJe Hevalo-account is gesloten en je kunt het niet meer gebruiken. {statement}\n\nDe regel: {rule}.\n\n{content}\n\n{review}\n\nDenk je dat we ons hebben vergist? Binnen zes maanden kun je een mens vragen er opnieuw naar te kijken. Meld je aan om de reden te lezen en om een herbeoordeling te vragen: {link}\n\nJe kunt dit besluit ook aan de rechter voorleggen, of aan een gecertificeerde instantie voor buitengerechtelijke geschillenbeslechting.\n\nDaar kun je ook een kopie van je gegevens opvragen, of vragen om je account te verwijderen.\n\nHet Hevalo-team',
      button: 'Aanmelden bij Hevalo',
    },
    'parental-ended': {
      subject: 'Ouderlijk toezicht voor {teen} is beëindigd',
      text: 'Hallo {username},\n\n{teen} heeft je account op Hevalo losgekoppeld van het ouderlijk toezicht ({time}). Je kunt de leertijd en voortgang niet meer zien en de instellingen niet meer wijzigen.\n\nWillen jullie weer gekoppeld worden? Praat er dan eerst samen over. Via Instellingen › Ouderlijk toezicht kun je een nieuwe code maken, die {teen} op het eigen account kan invoeren.\n\nHet Hevalo-team',
    },
    'parental-parent-added': {
      subject: 'Er is nog een ouder gekoppeld aan {teen}',
      text: 'Hallo {username},\n\n{parent} is op Hevalo als ouder gekoppeld aan {teen} ({time}). {parent} kan nu de leertijd en voortgang van {teen} zien en de instellingen strenger maken, maar niet soepeler.\n\nWeet je niet wie dit is? Praat dan met {teen} en neem contact met ons op. {teen} kan ook via Instellingen › Ouderlijk toezicht vragen om het toezicht van een ouder te stoppen.\n\nHet Hevalo-team',
    },
    'parental-leave-requested': {
      subject: '{teen} wil stoppen met toezicht',
      text: 'Hallo {username},\n\n{teen} heeft op Hevalo gevraagd om niet langer onder jouw toezicht te staan ({time}). Het toezicht stopt op {endsOn}, tenzij je {teen} eerder laat gaan. Tot die tijd blijft alles zoals jij het hebt ingesteld.\n\nHet beste is om er eerst samen over te praten. Wil je {teen} nu al laten gaan? Open dan Instellingen › Ouderlijk toezicht › {teen}.\n\nHet Hevalo-team',
    },
    'family-child-added': {
      subject: 'Je hebt een kinderprofiel gemaakt voor {child}',
      text: 'Hallo {username},\n\nJe hebt op Hevalo een kinderprofiel gemaakt voor {child} ({time}). Als ouder ben je ermee akkoord gegaan dat Hevalo bewaart wat nodig is om te leren: voornaam of bijnaam, geboortemaand en -jaar, avatar, wat er geleerd wordt en de tijd in de app, de tijdzone en taal van de telefoon, en de telefoons waarop het profiel is ingelogd. Dit wordt alleen gebruikt voor het leren en voor jouw instellingen: nooit voor advertenties en nooit verkocht. Buiten je gezin zien anderen maar twee dingen: de zetten in spellen, waarin het kind verschijnt als ‘Speler’ met een nummer, en op een certificaat dat het kind haalt de voornaam en de eerste letter van de achternaam. Alleen de diensten die Hevalo hosten, de e-mail versturen en de meldingen bezorgen, verwerken het.\n\nVia Instellingen › Gezin kun je altijd zien wat {child} leert, de gegevens downloaden en het profiel verwijderen. Hoe Hevalo zorgt voor de gegevens van kinderen: {privacy}\n\nHeb je dit profiel niet gemaakt, of wil je het nu meteen weg? Open dan deze link: {link}\n\nJe ziet dan om welk profiel het gaat, en het wordt pas verwijderd als je dat daar bevestigt. De link is 7 dagen geldig. Daarna kun je het profiel in de app verwijderen.\n\nHet Hevalo-team',
      button: 'Profiel bekijken en verwijderen',
    },
    'family-child-unused': {
      subject: 'Het profiel van {child} wordt binnenkort verwijderd',
      text: 'Hallo {username},\n\nHet kinderprofiel van {child} op Hevalo is al elf maanden niet gebruikt. Een ongebruikt kinderprofiel wordt na een jaar verwijderd, met alles erin. Dit profiel wordt dus over ongeveer een maand verwijderd.\n\nWil je het bewaren? Open dan deze link: {link}\n\nDe link is 45 dagen geldig. Mag het profiel nu al weg? Verwijder het dan via Instellingen › Gezin.\n\nHet Hevalo-team',
      button: 'Profiel bewaren',
    },
    'plus-trial-ends': {
      subject: 'Je gratis week van Hevalo+ eindigt op {date}',
      text: 'Hallo {username},\n\nJe gratis week van Hevalo+ eindigt op {date}. Blijf je, dan begint je abonnement op die dag, met de eerste betaling.\n\nWil je stoppen? Zeg dan vóór die tijd op in de appwinkel van je telefoon: {link}\n\nAlle lessen blijven hoe dan ook gratis.\n\nHet Hevalo-team',
      button: 'Beheer je abonnement',
    },
    'plus-renews': {
      subject: 'Je jaarabonnement op Hevalo+ wordt verlengd op {date}',
      text: 'Hallo {username},\n\nJe jaarabonnement op Hevalo+ wordt verlengd op {date}, met de betaling voor het komende jaar. Blijf je? Dan hoef je niets te doen.\n\nWil je iets wijzigen of opzeggen? Open dan vóór die tijd de appwinkel van je telefoon: {link}\n\nBedankt dat je Hevalo draaiende houdt.\n\nHet Hevalo-team',
      button: 'Beheer je abonnement',
    },
    'plus-renews-half': {
      subject: 'Je halfjaarabonnement op Hevalo+ wordt verlengd op {date}',
      text: 'Hallo {username},\n\nJe halfjaarabonnement op Hevalo+ wordt verlengd op {date}, met de betaling voor de komende zes maanden. Blijf je? Dan hoef je niets te doen.\n\nWil je iets wijzigen of opzeggen? Open dan vóór die tijd de appwinkel van je telefoon: {link}\n\nBedankt dat je Hevalo draaiende houdt.\n\nHet Hevalo-team',
      button: 'Beheer je abonnement',
    },
    'plus-anniversary': {
      subject: 'Je maandabonnement op Hevalo+ wordt weer verlengd op {date}',
      text: 'Hallo {username},\n\nEén keer per jaar een korte herinnering, zodat geen betaling je verrast: je Hevalo+ wordt elke maand verlengd, de volgende keer op {date}, met de betaling voor die maand. Blijf je? Dan hoef je niets te doen.\n\nWil je iets wijzigen of opzeggen? Open dan de appwinkel van je telefoon: {link}\n\nBedankt dat je Hevalo draaiende houdt.\n\nHet Hevalo-team',
      button: 'Beheer je abonnement',
    },
  },
  help: 'Hulp nodig? Schrijf naar {email}.',
  fallback: 'Werkt de knop niet? Kopieer dan deze link:',
};
