import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in Swedish, addressing the reader as du and naming screens as the app does (web/src/i18n/sv.ts). */
export const sv: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Bekräfta din e-postadress',
      text: 'Välkommen till Hevalo! Duvan vill bara veta att den har hittat rätt fönster.\n\nBekräfta din e-postadress så att kontot blir klart: {link}\n\nLänken gäller i 24 timmar. Om du inte har skapat ett Hevalo-konto kan du bortse från det här mejlet.\n\nHevalo-teamet',
      button: 'Bekräfta e-postadressen',
    },
    'verify-email-code': {
      subject: 'Din verifieringskod för Hevalo',
      text: 'Välkommen till Hevalo! Duvan har kommit med din kod.\n\nSkriv in den här koden så blir kontot klart:\n\n{code}\n\nKoden gäller i 15 minuter.\n\nOm du inte har bett om koden kan du bortse från det här mejlet.\n\nHevalo-teamet',
    },
    'password-reset': {
      subject: 'Återställ ditt lösenord',
      text: 'Hej {username},\n\nNågon har bett om att återställa lösenordet för ditt Hevalo-konto. Om det var du, välj ett nytt lösenord med den här länken:\n\n{link}\n\nLänken gäller i en timme och bara en gång.\n\nOm du inte har bett om det här kan du bortse från mejlet: ditt lösenord ändras inte.\n\nOm sådana här mejl fortsätter att komma utan att du har bett om dem, skriv till oss så hjälper vi dig att skydda kontot.\n\nHevalo-teamet',
      button: 'Byt lösenord',
    },
    'password-changed': {
      subject: 'Ditt lösenord har ändrats',
      text: 'Hej {username},\n\nLösenordet för ditt Hevalo-konto har just ändrats.\n\nOm det var du behöver du inte göra något mer.\n\nOm det inte var du, återställ lösenordet nu (välj ”Glömt lösenordet?” på inloggningsskärmen) och kontakta supporten.\n\nHevalo-teamet',
    },
    'username-changed': {
      subject: 'Ditt användarnamn har ändrats',
      text: 'Hej {username},\n\nAnvändarnamnet för ditt Hevalo-konto har just ändrats från {previous} till {username} ({time}).\n\nOm det var du behöver du inte göra något mer. Ditt gamla användarnamn sparas åt dig i {holdDays} dagar, så att ingen annan kan ta det.\n\nOm det inte var du, byt lösenord nu (Inställningar › Lösenord) och kontakta supporten.\n\nHevalo-teamet',
    },
    'details-corrected': {
      subject: 'Vi har rättat dina kontouppgifter',
      text: 'Hej {username},\n\nHevalo-teamet har rättat ditt konto. Så här står det nu:\n\nNamn: {name}\nAnvändarnamn: {username}\n\nDitt lösenord och allt du har gjort är kvar som förut.\n\nOm något inte stämmer, skriv till oss.\n\nHevalo-teamet',
    },
    'email-move': {
      subject: 'Slutför flytten av ditt Hevalo-konto',
      text: 'Hej {username},\n\nHevalo-teamet flyttar ditt konto till den här e-postadressen. Välj ett nytt lösenord för att slutföra:\n\n{link}\n\nLänken gäller i tre dagar och bara en gång. Sedan loggar du in med den här adressen och det nya lösenordet. Du loggas ut på alla enheter.\n\nOm du inte har bett om det här kan du bortse från mejlet: ingenting ändras.\n\nHevalo-teamet',
      button: 'Välj ett nytt lösenord',
    },
    'email-moving': {
      subject: 'Ditt Hevalo-konto flyttas till en annan e-postadress',
      text: 'Hej {username},\n\nHevalo-teamet flyttar ditt konto till adressen {address}. Det sker så snart länken som vi skickade dit används.\n\nOm du har bett om det behöver du inte göra något mer.\n\nOm du inte har det, återställ lösenordet nu (välj ”Glömt lösenordet?” på inloggningsskärmen). Då stoppas flytten.\n\nHevalo-teamet',
    },
    'oauth-no-password': {
      subject: 'Skapa ett lösenord för ditt konto',
      text: 'Hej {username},\n\nNågon har bett om att återställa lösenordet för ditt Hevalo-konto. Ditt konto har inget lösenord än, eftersom du loggar in med en annan tjänst.\n\nOm du också vill kunna logga in med din e-postadress och ett lösenord kan du skapa ett här: {link}\n\nLänken gäller i en timme. Om du inte har bett om det här kan du bortse från mejlet: ingenting ändras.\n\nHevalo-teamet',
      button: 'Skapa ett lösenord',
    },
    'deletion-notice': {
      subject: 'Ditt konto kommer att raderas',
      text: 'Hej {username},\n\nDu har bett oss radera ditt Hevalo-konto. Om {graceDays} dagar raderas det för gott, med allt som finns i det.\n\nOm du ångrar dig, logga in igen före dess: då avbryts raderingen och ditt konto och dina framsteg finns kvar som de är.\n\nOm du inte har bett om det här, logga in nu och byt lösenord.\n\nHevalo-teamet',
    },
    'moderation-urgent': {
      subject: 'En ny brådskande anmälan behöver granskas',
      text: 'En ny brådskande anmälan på Hevalo behöver granskas så snart du kan.\n\nÖppna den här: {link}\n\nHevalo-moderering',
      button: 'Öppna anmälan',
    },
    'copyright-received': {
      subject: 'Vi har fått din upphovsrättsanmälan ({reference})',
      text: 'Tack. Vi har fått din upphovsrättsanmälan om {link}.\n\nDitt referensnummer är {reference}. En person på Hevalo går igenom anmälan och mejlar dig vårt beslut.\n\nOm du behöver lägga till något, skriv till {contact} och ange referensnumret.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Din upphovsrättsanmälan: vi har tagit bort innehållet ({reference})',
      text: 'Vi har granskat din upphovsrättsanmälan {reference} och tagit bort innehållet du anmälde, eller gjort det oåtkomligt.\n\nDen som publicerade det har fått veta varför. Om den personen skickar en motanmälan skickar vi en kopia till dig.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Din upphovsrättsanmälan: vårt beslut ({reference})',
      text: 'Vi har granskat din upphovsrättsanmälan {reference}, gett dig rätt och vidtagit åtgärder mot det berörda kontot.\n\nDin anmälan pekade inte ut ett enskilt inlägg som vi kunde ta ner, så inget har tagits bort på grund av den. Om materialet fortfarande finns på Hevalo, skriv till {contact} med den exakta länken till det och ange referensnumret.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Din upphovsrättsanmälan: vårt beslut ({reference})',
      text: 'Vi har granskat din upphovsrättsanmälan {reference} och har inte tagit bort innehållet. Vi kunde inte se av anmälan att det kränker dina rättigheter.\n\nOm du kan berätta mer, skriv till {contact} och ange referensnumret.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'En motanmälan mot din upphovsrättsanmälan ({reference})',
      text: 'Den som publicerade innehållet du anmälde i {reference} har skickat en motanmälan. Personen säger att det togs bort av misstag eller förväxlades med något annat. Motanmälan, så som den skickades:\n\nNamn: {name}\nAdress: {address}\nTelefon: {phone}\nE-post: {email}\n\nRedogörelse:\n{statement}\n\nPersonen försäkrar, under straffansvar för mened, att hen i god tro anser att innehållet togs bort av misstag eller förväxling, godtar behörigheten för de domstolar som anges i 17 U.S.C. §512(g)(3)(D) och godtar att bli delgiven av dig. Undertecknat: {signature}\n\nOm du inte före {restoreDate} meddelar oss på {contact} att du har väckt talan i domstol för att stoppa intrånget kan vi lägga tillbaka innehållet.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Ny inloggning på ditt Hevalo-konto',
      text: 'Hej {username},\n\nVi har sett en ny inloggning på ditt Hevalo-konto, på en enhet som det inte har använts på förut ({time}).\n\nOm det var du behöver du inte göra något.\n\nOm det inte var du, återställ lösenordet nu (välj ”Glömt lösenordet?” på inloggningsskärmen). Då loggas du ut på alla enheter.\n\nHevalo-teamet',
    },
    'session-ended': {
      subject: 'Vi har loggat ut en av dina enheter för att skydda ditt Hevalo-konto',
      text: 'Hej {username},\n\nHevalo-inloggningen på en av dina enheter användes från en annan enhet ({time}). Det kan betyda att någon har kopierat den, så vi loggade ut den enheten för att skydda ditt konto.\n\nOm det var du är det bara att logga in igen.\n\nOm det inte var du, återställ lösenordet nu (välj ”Glömt lösenordet?” på inloggningsskärmen). Då loggas du ut på alla enheter.\n\nHevalo-teamet',
    },
    'sign-in-attempts': {
      subject: 'Många misslyckade inloggningar på ditt Hevalo-konto',
      text: 'Hej {username},\n\nNågon har provat flera felaktiga lösenord på ditt Hevalo-konto, så vi har pausat inloggningar från nya enheter en stund ({time}). Enheter som du redan använder påverkas inte.\n\nOm det var du, vänta lite eller återställ lösenordet (välj ”Glömt lösenordet?” på inloggningsskärmen).\n\nOm det inte var du har ditt lösenord inte ändrats, men det är klokt att välja ett nytt som du inte använder någon annanstans.\n\nHevalo-teamet',
    },
    'security-alert': {
      subject: 'Säkerhetsvarning från Hevalo: {headline}',
      text: 'Något på Hevalo behöver din uppmärksamhet:\n\n{list}\n\nÖppna säkerhetsloggen för att se vad som har hänt och markera det som granskat: {link}\n\nOm det var du behöver du inte göra något mer. Om inte, byt lösenord nu.\n\nHevalos säkerhet',
      button: 'Öppna säkerhetsloggen',
    },
    'account-suspended': {
      subject: 'Ditt Hevalo-konto är avstängt',
      text: 'Hej {username},\n\nDitt Hevalo-konto är avstängt till {until}. {statement}\n\nRegeln: {rule}.\n\n{content}\n\n{review}\n\nTycker du att vi har gjort fel? Inom sex månader kan du be att en människa tittar på det igen. Logga in för att läsa varför och begära omprövning: {link}\n\nFörutom omprövning kan du ta beslutet till domstol eller till ett certifierat organ för tvistlösning utanför domstol.\n\nDär kan du också be om en kopia av dina uppgifter, eller om att kontot raderas.\n\nHevalo-teamet',
      button: 'Logga in på Hevalo',
    },
    'account-closed': {
      subject: 'Ditt Hevalo-konto har stängts',
      text: 'Hej {username},\n\nDitt Hevalo-konto har stängts och du kan inte längre använda det. {statement}\n\nRegeln: {rule}.\n\n{content}\n\n{review}\n\nTycker du att vi har gjort fel? Inom sex månader kan du be att en människa tittar på det igen. Logga in för att läsa varför och begära omprövning: {link}\n\nFörutom omprövning kan du ta beslutet till domstol eller till ett certifierat organ för tvistlösning utanför domstol.\n\nDär kan du också be om en kopia av dina uppgifter, eller om att kontot raderas.\n\nHevalo-teamet',
      button: 'Logga in på Hevalo',
    },
    'parental-ended': {
      subject: 'Föräldrakontrollen för {teen} har avslutats',
      text: 'Hej {username},\n\n{teen} har kopplat bort ditt konto från sin föräldrakontroll på Hevalo ({time}). Du kan inte längre se lärtiden och framstegen eller ändra inställningarna.\n\nOm du vill att ni kopplas ihop igen, prata om det först. Du kan skapa en ny kod i Inställningar › Föräldrakontroll, som tonåringen sedan skriver in på sitt eget konto.\n\nHevalo-teamet',
    },
    'parental-parent-added': {
      subject: 'En förälder till har kopplats till {teen}',
      text: 'Hej {username},\n\n{parent} har kopplats som förälder till {teen} på Hevalo ({time}) och kan nu se lärtiden och framstegen för {teen} och göra inställningarna strängare, men inte mildare.\n\nOm du inte vet vem det här är, prata med {teen} och kontakta supporten. {teen} kan också be om att avsluta en förälders tillsyn i Inställningar › Föräldrakontroll.\n\nHevalo-teamet',
    },
    'parental-leave-requested': {
      subject: '{teen} vill avsluta tillsynen',
      text: 'Hej {username},\n\n{teen} har på Hevalo bett om att inte längre stå under din tillsyn ({time}). Den slutar {endsOn}, om du inte släpper den tidigare. Fram till dess är allt som du har ställt in det.\n\nDet bästa är att ni pratar om det. Om du vill avsluta tillsynen redan nu, öppna Inställningar › Föräldrakontroll › {teen}.\n\nHevalo-teamet',
    },
    'family-child-added': {
      subject: 'Du har skapat en barnprofil för {child}',
      text: 'Hej {username},\n\nDu har skapat en barnprofil för {child} på Hevalo ({time}). Som förälder har du godkänt att Hevalo sparar det som lärandet behöver: förnamn eller smeknamn, födelsemånad och -år, avatar, lärandet och tiden i appen, telefonens tidszon och språk, och telefonerna barnet är inloggat på. Det används bara för lärandet och för dina inställningar: aldrig för reklam och säljs aldrig. Utanför familjen ser andra bara två saker: barnets drag i spel, där barnet visas som ”Spelare” och ett nummer, och förnamnet och första bokstaven i efternamnet på ett intyg som barnet får. Bara de tjänster som driver Hevalo, skickar dess e-post och levererar notiserna hanterar uppgifterna.\n\nDu kan när som helst se lärandet, ladda ner uppgifterna och radera profilen i Inställningar › Familj. Så här tar Hevalo hand om barns uppgifter: {privacy}\n\nOm du inte har skapat den här profilen, eller vill ha bort den nu, öppna den här länken: {link}\n\nDen visar vilken profil det gäller och raderar den först när du har bekräftat där. Länken gäller i 7 dagar. Därefter raderar du profilen i appen.\n\nHevalo-teamet',
      button: 'Se profilen och radera den',
    },
    'family-child-unused': {
      subject: 'Profilen för {child} raderas snart',
      text: 'Hej {username},\n\nIngen har använt barnprofilen för {child} på Hevalo på elva månader. En oanvänd barnprofil raderas efter ett år, med allt som finns i den, så den här raderas om ungefär en månad.\n\nVill du behålla den, öppna den här länken: {link}\n\nLänken gäller i 45 dagar. Vill du hellre att den tas bort nu, radera den i Inställningar › Familj.\n\nHevalo-teamet',
      button: 'Behåll profilen',
    },
    'plus-trial-ends': {
      subject: 'Din gratisvecka med Hevalo+ slutar {date}',
      text: 'Hej {username},\n\nDin gratisvecka med Hevalo+ slutar {date}. Om du behåller Hevalo+ börjar ditt abonnemang då, med den första betalningen.\n\nVill du sluta, säg upp i mobilens appbutik före dess: {link}\n\nAlla lektioner är gratis hur du än gör.\n\nHevalo-teamet',
      button: 'Hantera abonnemanget',
    },
    'plus-renews': {
      subject: 'Ditt årsabonnemang på Hevalo+ förnyas {date}',
      text: 'Hej {username},\n\nDitt årsabonnemang på Hevalo+ förnyas {date}, med betalningen för det kommande året. Vill du fortsätta behöver du inte göra något.\n\nVill du ändra eller säga upp, öppna mobilens appbutik före dess: {link}\n\nTack för att du håller Hevalo igång.\n\nHevalo-teamet',
      button: 'Hantera abonnemanget',
    },
    'plus-renews-half': {
      subject: 'Ditt halvårsabonnemang på Hevalo+ förnyas {date}',
      text: 'Hej {username},\n\nDitt halvårsabonnemang på Hevalo+ förnyas {date}, med betalningen för de kommande sex månaderna. Vill du fortsätta behöver du inte göra något.\n\nVill du ändra eller säga upp, öppna mobilens appbutik före dess: {link}\n\nTack för att du håller Hevalo igång.\n\nHevalo-teamet',
      button: 'Hantera abonnemanget',
    },
    'plus-anniversary': {
      subject: 'Ditt månadsabonnemang på Hevalo+ förnyas nästa gång {date}',
      text: 'Hej {username},\n\nEn påminnelse en gång om året, så att ingen betalning överraskar dig: Hevalo+ förnyas varje månad, nästa gång {date}, med betalningen för den månaden. Vill du fortsätta behöver du inte göra något.\n\nVill du ändra eller säga upp, öppna mobilens appbutik: {link}\n\nTack för att du håller Hevalo igång.\n\nHevalo-teamet',
      button: 'Hantera abonnemanget',
    },
  },
  help: 'Behöver du hjälp? Skriv till {email}.',
  fallback: 'Om knappen inte fungerar, kopiera den här länken:',
};
