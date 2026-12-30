# The App Store listing

What goes into App Store Connect for Hevalo 1.1.0, its first version there, in each language the store
offers that the app speaks. Kurdish and Persian are not among the store's
listing languages, so their speakers see the English listing or the one in
their phone's language; the Kurdish words in it are kept in Hawar letters.

Everything here describes the app as it is in the 1.1.0 build. A sentence that
stops being true (a Soranî course arrives, something is sold) changes here in
the same change that makes it so. `node scripts/check-listing.mjs` checks every
field against the store's limits.

The store already searches every word of the name and the subtitle, so the
keywords never repeat one: their 100 bytes go to other things people type,
one form of each word (the store matches "phrase" to "phrases"), with no space
after a comma. Accents do not count either: "kurmanci" is the subtitle's
Kurmancî. The check refuses a keyword that breaks any of these.

The screenshots are made from the app's own screens (see Screenshots at the
end): 1320 × 2868 for the App Store, the 6.9-inch iPhone size the store scales
down for every smaller iPhone, and 1080 × 1920 for Google Play's phones. They
need no iPad set: the build is iPhone-only (`supportsTablet: false`), so an
iPad runs it in its iPhone window and the store asks for iPad screenshots only
from apps built for iPad.

## English (U.S.), the primary language

**Name** (30): Hevalo: Learn Kurdish

**Subtitle** (30): Kurmancî lessons & word games

**Promotional text** (170): Learn Kurdish a few minutes a day: short Kurmancî lessons, word games with friends, stories and a free dictionary. Learning is free.

**Keywords** (100): kurmanji,sorani,kurdi,language,speak,beginner,phrase,vocabulary,dictionary,alphabet,grammar,story

**What’s new**: The first version of Hevalo on the App Store.

**Description**:

```text
Hevalo teaches Kurdish the way a friend would: a few minutes at a time, out loud, and together.

LEARN
• Short Kurmancî lessons in the Latin alphabet, from your first words to whole sentences
• Review that brings back what you got wrong, until it stays
• The Kurmancî and Soranî alphabets, letter by letter, with how each one sounds
• Colours, numbers, days and months as word sets of their own
• Stories to read, with the words explained, some of them read aloud
• A free Kurdish dictionary

PLAY
• Word games in Kurdish: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? and more
• Kevok: fly a pigeon over the mountains, into the cloud with the right word
• Play alone, with friends online, or on one phone passed round the room
• A free round of every game each day, and joining a friend’s game is always free

KEEP GOING
• A daily streak, weekly leagues and badges
• A garden you plant and grow with what your lessons earn
• Daily quests and rewards to spend on your profile

TOGETHER
• Friends, messages and groups
• Your day in a photo or a few words, gone again after 24 hours
• Write a letter, and a pigeon carries it to a new pen pal
• Post stories, poems and pictures in Kurdish
• Anything anyone posts can be reported, and anyone can be blocked

The whole app speaks Kurmancî, Soranî, English, Dutch, German, French, Spanish, Swedish, Turkish, Arabic and Persian.

Learning is free. Nobody under 18 sees ads, and lessons have none. You can try it without an account. An account is for ages 13 and up.
```

## Dutch

**Name**: Hevalo: Leer Koerdisch

**Subtitle**: Kurmancî-lessen & woordspellen

**Promotional text**: Leer Koerdisch in een paar minuten per dag: korte Kurmancî-lessen, woordspellen met vrienden, verhalen en een gratis woordenboek. Leren is gratis.

**Keywords**: kurmanji,sorani,kurdi,koerden,taal,leren,spreken,beginner,woordenboek,woordenschat,alfabet,zinnen

**What’s new**: De eerste versie van Hevalo in de App Store.

**Description**:

```text
Hevalo leert je Koerdisch zoals een vriend dat zou doen: een paar minuten per keer, hardop en samen.

LEREN
• Korte Kurmancî-lessen in het Latijnse alfabet, van je eerste woorden tot hele zinnen
• Herhaling die terugbrengt wat je fout had, tot het blijft hangen
• Het Kurmancî- en Soranî-alfabet, letter voor letter, met hoe elke letter klinkt
• Kleuren, getallen, dagen en maanden als eigen woordreeksen
• Verhalen om te lezen, met uitleg bij de woorden, en sommige worden voorgelezen
• Een gratis Koerdisch woordenboek

SPELEN
• Woordspellen in het Koerdisch: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? en meer
• Kevok: vlieg met een duif over de bergen, de wolk met het juiste woord in
• Speel alleen, online met vrienden, of op één telefoon die de kamer rondgaat
• Elke dag van elk spel een gratis ronde, en meedoen met een spel van een vriend is altijd gratis

VOLHOUDEN
• Een dagelijkse reeks, wekelijkse competities en badges
• Een tuin die je plant en laat groeien met wat je lessen opleveren
• Dagelijkse opdrachten en beloningen voor je profiel

SAMEN
• Vrienden, berichten en groepen
• Je dag in een foto of een paar woorden, na 24 uur weer weg
• Schrijf een brief, en een duif brengt hem naar een nieuwe penvriend
• Plaats verhalen, gedichten en afbeeldingen in het Koerdisch
• Alles wat iemand plaatst kun je melden, en iedereen kun je blokkeren

De hele app spreekt Kurmancî, Soranî, Nederlands, Engels, Duits, Frans, Spaans, Zweeds, Turks, Arabisch en Perzisch.

Leren is gratis. Wie jonger is dan 18 ziet geen advertenties, en in lessen staan er geen. Je kunt het zonder account proberen. Een account is er vanaf 13 jaar.
```

## German

**Name**: Hevalo: Kurdisch lernen

**Subtitle**: Kurmancî lernen mit Freunden

**Promotional text**: Kurdisch in wenigen Minuten am Tag: kurze Lektionen auf Kurmancî, Wortspiele mit Freunden, Geschichten und ein kostenloses Wörterbuch. Lernen ist kostenlos.

**Keywords**: kurmanji,sorani,kurdi,sprache,sprechen,anfänger,wörterbuch,vokabeln,alphabet,grammatik,sätze

**What’s new**: Die erste Version von Hevalo im App Store.

**Description**:

```text
Hevalo bringt dir Kurdisch bei, wie es ein Freund tun würde: ein paar Minuten am Stück, laut und gemeinsam.

LERNEN
• Kurze Lektionen auf Kurmancî im lateinischen Alphabet, von den ersten Wörtern bis zu ganzen Sätzen
• Wiederholung, die zurückholt, was du falsch hattest, bis es sitzt
• Das Kurmancî- und das Soranî-Alphabet, Buchstabe für Buchstabe, mit ihrem Klang
• Farben, Zahlen, Tage und Monate als eigene Wortsammlungen
• Geschichten zum Lesen, mit erklärten Wörtern, manche davon vorgelesen
• Ein kostenloses kurdisches Wörterbuch

SPIELEN
• Wortspiele auf Kurdisch: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? und mehr
• Kevok: Flieg mit einer Taube über die Berge, in die Wolke mit dem richtigen Wort
• Allein, online mit Freunden oder auf einem Handy, das im Raum herumgeht
• Jeden Tag eine Gratisrunde von jedem Spiel, und bei Freunden mitspielen ist immer kostenlos

DRANBLEIBEN
• Eine tägliche Serie, wöchentliche Ligen und Abzeichen
• Ein Garten, den du mit dem, was deine Lektionen einbringen, bepflanzt und wachsen lässt
• Tägliche Aufgaben und Belohnungen für dein Profil

GEMEINSAM
• Freunde, Nachrichten und Gruppen
• Dein Tag in einem Foto oder ein paar Worten, nach 24 Stunden wieder weg
• Schreib einen Brief, und eine Taube bringt ihn zu einem neuen Brieffreund
• Teile Geschichten, Gedichte und Bilder auf Kurdisch
• Alles, was jemand postet, kann gemeldet werden, und jeden kannst du blockieren

Die ganze App gibt es auf Kurmancî, Soranî, Deutsch, Englisch, Niederländisch, Französisch, Spanisch, Schwedisch, Türkisch, Arabisch und Persisch.

Lernen ist kostenlos. Wer unter 18 ist, sieht keine Werbung, und in Lektionen gibt es keine. Du kannst es ohne Konto ausprobieren. Ein Konto gibt es ab 13 Jahren.
```

## French

**Name**: Hevalo : apprendre le kurde

**Subtitle**: Kurmancî, leçons et jeux

**Promotional text**: Apprends le kurde quelques minutes par jour : de courtes leçons de kurmancî, des jeux de mots entre amis, des histoires et un dictionnaire gratuit.

**Keywords**: kurmanji,sorani,kurdi,langue,parler,débutant,dictionnaire,vocabulaire,alphabet,grammaire,phrase

**What’s new**: La première version de Hevalo sur l’App Store.

**Description**:

```text
Hevalo t’apprend le kurde comme le ferait un ami : quelques minutes à la fois, à voix haute, et ensemble.

APPRENDRE
• De courtes leçons de kurmancî en alphabet latin, des premiers mots aux phrases entières
• Des révisions qui reviennent sur ce que tu as raté, jusqu’à ce que ça reste
• Les alphabets kurmancî et soranî, lettre par lettre, avec le son de chacune
• Les couleurs, les nombres, les jours et les mois en séries de mots
• Des histoires à lire, avec les mots expliqués, certaines lues à voix haute
• Un dictionnaire kurde gratuit

JOUER
• Des jeux de mots en kurde : Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? et d’autres
• Kevok : fais voler un pigeon au-dessus des montagnes, jusque dans le nuage qui porte le bon mot
• Seul, en ligne avec des amis, ou sur un seul téléphone qu’on se passe
• Chaque jour, une partie gratuite de chaque jeu, et rejoindre la partie d’un ami est toujours gratuit

CONTINUER
• Une série quotidienne, des ligues chaque semaine et des badges
• Un jardin que tu plantes et fais pousser avec ce que tes leçons rapportent
• Des quêtes quotidiennes et des récompenses pour ton profil

ENSEMBLE
• Des amis, des messages et des groupes
• Ta journée en une photo ou quelques mots, effacée au bout de 24 heures
• Écris une lettre, et un pigeon la porte à un nouveau correspondant
• Publie des récits, des poèmes et des images en kurde
• Tout ce qui est publié peut être signalé, et chacun peut être bloqué

Toute l’application parle kurmancî, soranî, français, anglais, néerlandais, allemand, espagnol, suédois, turc, arabe et persan.

Apprendre est gratuit. Les moins de 18 ans ne voient pas de publicité, et il n’y en a pas dans les leçons. Tu peux l’essayer sans compte. Un compte est réservé aux 13 ans et plus.
```

## Spanish (Spain)

**Name**: Hevalo: aprende kurdo

**Subtitle**: Lecciones de kurmancî y juegos

**Promotional text**: Aprende kurdo unos minutos al día: lecciones cortas de kurmancî, juegos de palabras con amigos, historias y un diccionario gratis. Aprender es gratis.

**Keywords**: kurmanji,sorani,kurdi,idioma,hablar,principiante,diccionario,vocabulario,alfabeto,frase,gramática

**What’s new**: La primera versión de Hevalo en el App Store.

**Description**:

```text
Hevalo te enseña kurdo como lo haría un amigo: unos minutos cada vez, en voz alta y en compañía.

APRENDE
• Lecciones cortas de kurmancî en alfabeto latino, desde tus primeras palabras hasta frases enteras
• Repasos que vuelven a lo que fallaste hasta que se queda
• Los alfabetos kurmancî y soranî, letra a letra, con cómo suena cada una
• Colores, números, días y meses en sus propias series de palabras
• Historias para leer, con las palabras explicadas, algunas leídas en voz alta
• Un diccionario de kurdo gratis

JUEGA
• Juegos de palabras en kurdo: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? y más
• Kevok: vuela con una paloma sobre las montañas, hasta la nube con la palabra correcta
• Solo, en línea con amigos o en un solo teléfono que pasa de mano en mano
• Cada día, una ronda gratis de cada juego, y unirte a la partida de un amigo siempre es gratis

SIGUE ADELANTE
• Una racha diaria, ligas semanales e insignias
• Un jardín que plantas y haces crecer con lo que te dan tus lecciones
• Misiones diarias y recompensas para tu perfil

JUNTOS
• Amigos, mensajes y grupos
• Tu día en una foto o unas palabras, que desaparece a las 24 horas
• Escribe una carta, y una paloma se la lleva a una nueva amistad
• Publica relatos, poemas e imágenes en kurdo
• Todo lo que se publica se puede denunciar, y a cualquiera se le puede bloquear

Toda la aplicación está en kurmancî, soranî, español, inglés, neerlandés, alemán, francés, sueco, turco, árabe y persa.

Aprender es gratis. Los menores de 18 años no ven anuncios, y en las lecciones no los hay. Puedes probarlo sin cuenta. La cuenta es a partir de 13 años.
```

## Turkish

**Name**: Hevalo: Kürtçe öğren

**Subtitle**: Kurmancî dersleri ve oyunlar

**Promotional text**: Günde birkaç dakikada Kürtçe öğren: kısa Kurmancî dersleri, arkadaşlarınla kelime oyunları, hikâyeler ve ücretsiz bir sözlük. Öğrenmek ücretsiz.

**Keywords**: kurmanji,sorani,kurdi,kürt,dil,konuşma,başlangıç,sözlük,kelime,alfabe,dilbilgisi,cümle

**What’s new**: Hevalo’nun App Store’daki ilk sürümü.

**Description**:

```text
Hevalo sana Kürtçeyi bir arkadaşın öğreteceği gibi öğretir: her seferinde birkaç dakika, sesli ve birlikte.

ÖĞREN
• Latin alfabesiyle kısa Kurmancî dersleri, ilk kelimelerinden tam cümlelere kadar
• Yanlış yaptıklarını, akılda kalana kadar yeniden getiren tekrarlar
• Kurmancî ve Soranî alfabeleri, harf harf ve her birinin nasıl okunduğuyla
• Renkler, sayılar, günler ve aylar kendi kelime setleri olarak
• Kelimeleri açıklanmış, bazıları seslendirilmiş okunacak hikâyeler
• Ücretsiz bir Kürtçe sözlük

OYNA
• Kürtçe kelime oyunları: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? ve daha fazlası
• Kevok: güvercinini dağların üzerinden doğru kelimenin yazdığı buluta uçur
• Tek başına, arkadaşlarınla çevrim içi ya da elden ele dolaşan tek bir telefonda
• Her gün her oyundan bir ücretsiz tur; bir arkadaşının oyununa katılmak her zaman ücretsiz

DEVAM ET
• Günlük seri, haftalık ligler ve rozetler
• Derslerinden kazandıklarınla ekip büyüttüğün bir bahçe
• Günlük görevler ve profilin için ödüller

BİRLİKTE
• Arkadaşlar, mesajlar ve gruplar
• Bir fotoğraf ya da birkaç kelimeyle günün; 24 saat sonra kaybolur
• Bir mektup yaz, güvercin onu yeni bir mektup arkadaşına götürsün
• Kürtçe hikâyeler, şiirler ve resimler paylaş
• Paylaşılan her şey şikâyet edilebilir, herkes engellenebilir

Uygulamanın tamamı Kurmancî, Soranî, Türkçe, İngilizce, Felemenkçe, Almanca, Fransızca, İspanyolca, İsveççe, Arapça ve Farsça dillerinde.

Öğrenmek ücretsizdir. 18 yaşından küçükler reklam görmez, derslerde de reklam yoktur. Hesap açmadan deneyebilirsin. Hesap 13 yaş ve üzeri içindir.
```

## Arabic

**Name**: Hevalo: تعلّم الكردية

**Subtitle**: دروس كرمانجية وألعاب كلمات

**Promotional text**: تعلّم الكردية في بضع دقائق يوميًا: دروس قصيرة بالكرمانجية، وألعاب كلمات مع الأصدقاء، وقصص، وقاموس مجاني. التعلّم مجاني.

**Keywords**: كرمانجي,سوراني,كردي,لغة,قاموس,الأبجدية,مفردات,kurmanji

**What’s new**: أول إصدار من Hevalo على App Store.

**Description**:

```text
يعلّمك Hevalo الكردية كما يعلّمك صديق: بضع دقائق في كل مرة، بصوت عالٍ، ومعًا.

تعلّم
• دروس قصيرة بالكرمانجية بالأبجدية اللاتينية، من أولى كلماتك إلى الجمل الكاملة
• مراجعة تعيد إليك ما أخطأت فيه حتى يثبت
• الأبجديتان الكرمانجية والسورانية، حرفًا حرفًا، مع نطق كل حرف
• الألوان والأعداد والأيام والشهور في مجموعات كلمات خاصة بها
• قصص للقراءة مع شرح الكلمات، وبعضها مسموع
• قاموس كردي مجاني

العب
• ألعاب كلمات بالكردية: Peyvok وPeyvên Hevserwa وXapînok وEz kî me? وغيرها
• Kevok: حلّق مع حمامة فوق الجبال إلى الغيمة التي تحمل الكلمة الصحيحة
• وحدك، أو مع أصدقائك عبر الإنترنت، أو على هاتف واحد يدور بين الحاضرين
• كل يوم جولة مجانية من كل لعبة، والانضمام إلى لعبة صديق مجاني دائمًا

استمر
• سلسلة يومية ودوريات أسبوعية وشارات
• حديقة تزرعها وتنمّيها بما تكسبه من دروسك
• مهام يومية ومكافآت لملفك الشخصي

معًا
• أصدقاء ورسائل ومجموعات
• يومك في صورة أو بضع كلمات تختفي بعد 24 ساعة
• اكتب رسالة، فتحملها حمامة إلى صديق مراسلة جديد
• انشر قصصًا وقصائد وصورًا بالكردية
• يمكن الإبلاغ عن كل ما يُنشر، ويمكن حظر أي شخص

التطبيق كله متوفر بالكرمانجية والسورانية والعربية والإنجليزية والهولندية والألمانية والفرنسية والإسبانية والسويدية والتركية والفارسية.

التعلّم مجاني. من هم دون 18 عامًا لا يرون إعلانات، ولا إعلانات في الدروس. يمكنك تجربته دون حساب. الحساب لمن هم في الثالثة عشرة فما فوق.
```

## Swedish

**Name**: Hevalo: Lär dig kurdiska

**Subtitle**: Kurmancî-lektioner och ordspel

**Promotional text**: Lär dig kurdiska några minuter om dagen: korta lektioner i Kurmancî, ordspel med vänner, berättelser och en gratis ordbok. Att lära sig är gratis.

**Keywords**: kurmanji,sorani,kurdi,kurder,språk,tala,nybörjare,ordbok,ordförråd,alfabet,fraser,grammatik

**What’s new**: Den första versionen av Hevalo i App Store.

**Description**:

```text
Hevalo lär dig kurdiska så som en vän skulle göra: några minuter i taget, högt och tillsammans.

LÄR DIG
• Korta lektioner i Kurmancî med latinska bokstäver, från dina första ord till hela meningar
• Repetition som tar tillbaka det du svarade fel på, tills det sitter
• Kurmancîs och Soranîs alfabet, bokstav för bokstav, med hur var och en låter
• Färger, siffror, dagar och månader som egna ordgrupper
• Berättelser att läsa, med orden förklarade, och några av dem upplästa
• En gratis kurdisk ordbok

SPELA
• Ordspel på kurdiska: Peyvok, Peyvên Hevserwa, Xapînok, Ez kî me? och fler
• Kevok: flyg med en duva över bergen, in i molnet med rätt ord
• Spela själv, med vänner på nätet eller på en mobil som går runt i rummet
• En gratis omgång av varje spel om dagen, och det är alltid gratis att vara med i en väns spel

HÅLL I GÅNG
• En daglig svit, ligor varje vecka och märken
• En trädgård som du planterar och låter växa med det du tjänar på lektionerna
• Dagliga uppdrag och belöningar till din profil

TILLSAMMANS
• Vänner, meddelanden och grupper
• Din dag i ett foto eller några ord, borta igen efter 24 timmar
• Skriv ett brev, så bär en duva det till en ny brevvän
• Lägg ut berättelser, dikter och bilder på kurdiska
• Allt som någon lägger ut kan anmälas, och vem som helst kan blockeras

Hela appen finns på Kurmancî, Soranî, svenska, engelska, nederländska, tyska, franska, spanska, turkiska, arabiska och persiska.

Att lära sig är gratis. Ingen under 18 ser reklam, och i lektionerna finns ingen alls. Du kan prova utan konto. Ett konto kan man ha från 13 år.
```

## Screenshots

Seven pictures, in this order, one headline each (English; the same pictures
serve every language until each has its own). They are in
`docs/app-store/screenshots/`, a set per store:

| # | Headline | What it shows | App Store, 1320 × 2868 | Google Play, 1080 × 1920 |
|---|---|---|---|---|
| 1 | Speak Kurdish with your family | a lesson's question answered ("Tu çawa yî?", "How are you?"); Hevalo comes in from the edge under the apple bough and bites the apple, as on the lesson road; the badge "Free to learn" | `ios-01-lesson.jpg` | `play-01-lesson.jpg` |
| 2 | Chat with friends, in Kurdish | a chat with a friend in Kurdish, one message lifted out with the friend's ❤️; the road's pigeon comes down on its twig with a letter in its beak | `ios-02-chat.jpg` | `play-02-chat.jpg` |
| 3 | Fly into the right word | the pigeon game: over a stone bridge in a valley of fields and poplars the pigeon turns toward the cloud that says "sêv", asked for by "apple" | `ios-03-flight.jpg` | `play-03-flight.jpg` |
| 4 | A few minutes a day | Learn at chapter 3, with the streak, today's goal, the gems and the Zêr lifted out; Hamo comes in with his tea tray, one sugar cube too many in the air over the glass | `ios-04-road.jpg` | `play-04-road.jpg` |
| 5 | Word games with friends | the games page, opened from the garden: the ring of game stamps turned to Peyvok, with Solo and With friends under it; the Peyvok stamp lifted out, perforated edges and all | `ios-05-games.jpg` | `play-05-games.jpg` |
| 6 | Grow a garden as you learn | the garden on its hill above the clouds: stone paths round the well, beds of flowers and vegetables, the pomegranate, almond and apple trees, the village cart, and the stamp that opens the games | `ios-06-garden.jpg` | `play-06-garden.jpg` |
| 7 | Kurmancî and Soranî alphabets | both alphabets, two phones crossed; Xezo peeks up from the corner with a wink and her slate of ê, ç and ş | `ios-07-alphabet.jpg` | `play-07-alphabet.jpg` |

Google Play also takes the feature graphic, `play-feature-graphic.jpg`
(1024 × 500): Hevalo with the apple, "Hevalo" and "Learn Kurdish,
together" beside him in the sun, the ribbon, and the lesson and chat screens.
Its store icon, `play-icon.png` (512 × 512), is the app icon, made with it by
`scripts/generate-brand-marks.mjs`.

- Each set is cut from one long picture of grass, so its light and the kilim
  ribbon lying in it (madder, ivory, saffron and indigo, woven in stepped
  lozenges) run on from one picture into the next as the store shows them
  side by side. The grass is painted blade by blade, all bent one way by the
  wind, with cool shade from trees out of sight, flecks of sun inside it,
  warm sun falling across from the upper left, and small white flowers and
  petals. The headlines sit in shade so they stay easy to read. Upload the
  pictures in their numbered order.
- The characters are the lesson road's own little scenes, drawn as the app
  draws them, each coming in from its picture's edge and cut off by it as on
  the road. They say nothing, so the pictures add no Kurdish of their own.
- The badge says only what is true of every build: free to learn. No
  rating or award appears on them.
- The learner in the screens (Rojîn), her friends, their chat and her numbers
  are made up for the pictures; no real account is shown.
- Play's pictures are 9:16, inside its 2:1 limit and the shape it can feature;
  all of them are JPEG without transparency, as both stores ask.

To change a headline, edit `scripts/store-screenshots/copy.mjs`; to retake a
screen, replace its file in `scripts/store-screenshots/screens/en/` with the
app in light mode at 1320 × 2868, without the status bar (the phone frame
draws it at 9:41). Then, from the repo root, on a machine with a headless
browser for the script to draw the pictures in:

```bash
node scripts/store-screenshots/generate.mjs --locale en
```

`--no-ribbon` draws the grass without the kilim, `--only ios|play|feature`
draws one set, and `--sheet <dir>` also writes each set's whole strip.

A language with its own words in `copy.mjs` and its own screens in
`screens/<locale>/` gets its own set with `--locale` and `--out`; a screen it
lacks falls back to the English one.
