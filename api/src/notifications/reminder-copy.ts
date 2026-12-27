/**
 * The reminders' words in every app language, several per kind so a learner rarely hears the same line twice in a week.
 * Each is an invitation, not a warning: it says how little today needs and never what could be lost. Streak lines state
 * the streak's length ("your streak is N days") rather than "N days of learning in a row", since Peyvok and freezes keep
 * a streak too; only adults hear them. Gentle and welcome lines carry no streak and no number. Where a noun changes with
 * the number the line picks the form or isolates the number; Kurmancî, Soranî and Turkish keep the singular after one.
 */
import { persianDigits, type AppLocale } from '@kurda/shared';

export interface ReminderMessage {
  title: string;
  body: string;
}

export interface ReminderCopy {
  /** an adult with a live streak, at their usual hour */
  streak: ReadonlyArray<(days: number) => ReminderMessage>;
  /** a minor with a live streak, and an adult in the week after a lapse */
  gentle: readonly ReminderMessage[];
  /** the first days after sign-up, before any streak */
  welcome: readonly ReminderMessage[];
  /** 21:00 for a long streak that no freeze would keep */
  lastChance: readonly ReminderMessage[];
  /** the one note that daily reminders stop */
  stop: readonly ReminderMessage[];
  /** two weeks and a month away */
  saved: readonly ReminderMessage[];
}

const m = (title: string, body: string): ReminderMessage => ({ title, body });

export const REMINDER_COPY: Record<AppLocale, ReminderCopy> = {
  en: {
    streak: [
      (n) => m('A few minutes of Kurdish?', `Your streak is ${n} ${n === 1 ? 'day' : 'days'}. One short lesson or practice counts for today.`),
      (n) => m('Ready when you are', `Your streak is ${n} ${n === 1 ? 'day' : 'days'}. Five minutes of Kurdish is enough for today.`),
      (n) => m('Today’s Kurdish', `${n} ${n === 1 ? 'day' : 'days'} and counting. A short review counts for today.`),
      (n) => m('A word a day', `Your streak is ${n} ${n === 1 ? 'day' : 'days'}. Learn a few new words and today counts.`),
      (n) => m('Hevalo is ready', `Your streak is ${n} ${n === 1 ? 'day' : 'days'}. Pick up where you left off: one lesson is enough.`),
      (n) => m('Time for a little Kurdish', `Your streak is ${n} ${n === 1 ? 'day' : 'days'}. Even a short practice counts for today.`),
    ],
    gentle: [
      m('A few minutes of Kurdish?', 'One short lesson or practice is enough for today.'),
      m('Ready when you are', 'Pick up where you left off. A short lesson takes about five minutes.'),
      m('A word or two today?', 'A quick review brings back the words you already know.'),
      m('Kurdish, a little at a time', 'Five minutes today is a good step.'),
    ],
    welcome: [
      m('Welcome to Hevalo', 'The first lessons take about five minutes. Today is a good day to start.'),
      m('Your first Kurdish words', 'A short lesson teaches you a few words you can use right away.'),
      m('Hevalo is ready for you', 'Short lessons, a few minutes each, whenever suits you today.'),
    ],
    lastChance: [m('There is still time today', 'A short practice before midnight counts for today.')],
    stop: [m('We’ll stop reminding you', 'Your place and your garden are saved. Come back whenever you like.')],
    saved: [m('Your place is saved', 'Your garden and every word you learned are here whenever you come back.')],
  },
  ku: {
    streak: [
      (n) => m('Çend xulek bi kurdî?', `Rêzeya te ${n} roj e. Dersek an temrîneke kurt ji bo îro bes e.`),
      (n) => m('Kengî tu amade bî', `Rêzeya te ${n} roj e. Pênc xulek kurdî ji bo îro bes e.`),
      (n) => m('Kurdiya îro', `Rêzeya te niha ${n} roj e. Dubarekirineke kurt ji bo îro tê hesibandin.`),
      (n) => m('Rojê peyvek', `Rêzeya te ${n} roj e. Çend peyvên nû hîn bibe û îro jî tê hesibandin.`),
      (n) => m('Hevalo amade ye', `Rêzeya te ${n} roj e. Ji cihê ku te hişt bidomîne: dersek bes e.`),
      (n) => m('Dema hinekî kurdî ye', `Rêzeya te ${n} roj e. Temrîneke kurt jî ji bo îro tê hesibandin.`),
    ],
    gentle: [
      m('Çend xulek bi kurdî?', 'Dersek an temrîneke kurt ji bo îro bes e.'),
      m('Kengî tu amade bî', 'Ji cihê ku te hişt bidomîne. Dersek kurt nêzî pênc xulekan dikişîne.'),
      m('Îro peyvek an du?', 'Dubarekirineke bilez peyvên ku tu dizanî tîne bîra te.'),
      m('Kurdî, gav bi gav', 'Îro pênc xulek jî gaveke baş e.'),
    ],
    welcome: [
      m('Bi xêr hatî Hevalo', 'Dersên pêşîn nêzî pênc xulekan in. Îro rojeke baş e ji bo destpêkirinê.'),
      m('Peyvên te yên pêşîn ên kurdî', 'Dersek kurt çend peyvan hînî te dike ku tu dikarî yekser bi kar bînî.'),
      m('Hevalo ji bo te amade ye', 'Dersên kurt, her yek çend xulek, kengî îro ji te re guncav be.'),
    ],
    lastChance: [m('Îro hîn dem heye', 'Temrîneke kurt berî nîvê şevê ji bo îro tê hesibandin.')],
    stop: [m('Em êdî bîranînan naşînin', 'Cihê te û baxçeyê te parastî ne. Kengî bixwazî vegere.')],
    saved: [m('Cihê te parastî ye', 'Baxçeyê te û her peyva ku te hîn kiriye li benda te ne, kengî tu vegerî.')],
  },
  ckb: {
    streak: [
      (n) => m('چەند خولەکێک بە کوردی؟', `زنجیرەکەت ${n} ڕۆژە. وانەیەک یان ڕاهێنانێکی کورت بۆ ئەمڕۆ بەسە.`),
      (n) => m('هەرکات ئامادە بوویت', `زنجیرەکەت ${n} ڕۆژە. پێنج خولەک کوردی بۆ ئەمڕۆ بەسە.`),
      (n) => m('کوردیی ئەمڕۆ', `زنجیرەکەت ئێستا ${n} ڕۆژە. پێداچوونەوەیەکی کورت بۆ ئەمڕۆ هەژمار دەکرێت.`),
      (n) => m('ڕۆژی وشەیەک', `زنجیرەکەت ${n} ڕۆژە. چەند وشەیەکی نوێ فێربە و ئەمڕۆش هەژمار دەکرێت.`),
      (n) => m('Hevalo ئامادەیە', `زنجیرەکەت ${n} ڕۆژە. لەو شوێنەوە بەردەوام بە کە وەستایت: یەک وانە بەسە.`),
      (n) => m('کاتی کەمێک کوردی', `زنجیرەکەت ${n} ڕۆژە. تەنانەت ڕاهێنانێکی کورتیش بۆ ئەمڕۆ هەژمار دەکرێت.`),
    ],
    gentle: [
      m('چەند خولەکێک بە کوردی؟', 'وانەیەک یان ڕاهێنانێکی کورت بۆ ئەمڕۆ بەسە.'),
      m('هەرکات ئامادە بوویت', 'لەو شوێنەوە بەردەوام بە کە وەستایت. وانەیەکی کورت نزیکەی پێنج خولەک دەخایەنێت.'),
      m('ئەمڕۆ وشەیەک یان دوو؟', 'پێداچوونەوەیەکی خێرا ئەو وشانەت بیر دەخاتەوە کە دەیانزانیت.'),
      m('کوردی، هەنگاو بە هەنگاو', 'ئەمڕۆ پێنج خولەکیش هەنگاوێکی باشە.'),
    ],
    welcome: [
      m('بەخێربێیت بۆ Hevalo', 'وانە سەرەتاییەکان نزیکەی پێنج خولەک دەخایەنن. ئەمڕۆ ڕۆژێکی باشە بۆ دەستپێکردن.'),
      m('یەکەم وشە کوردییەکانت', 'وانەیەکی کورت چەند وشەیەکت فێر دەکات کە دەتوانیت یەکسەر بەکاریان بهێنیت.'),
      m('Hevalo بۆ تۆ ئامادەیە', 'وانەی کورت، هەریەکە چەند خولەکێک، هەرکاتێک ئەمڕۆ بۆت گونجاو بێت.'),
    ],
    lastChance: [m('ئەمڕۆ هێشتا کات هەیە', 'ڕاهێنانێکی کورت پێش نیوەشەو بۆ ئەمڕۆ هەژمار دەکرێت.')],
    stop: [m('ئیتر بیرخستنەوەت بۆ نانێرین', 'شوێنەکەت و باخچەکەت پارێزراون. هەرکات ویستت بگەڕێوە.')],
    saved: [m('شوێنەکەت پارێزراوە', 'باخچەکەت و هەموو ئەو وشانەی فێریان بوویت چاوەڕێتن، هەرکات گەڕایتەوە.')],
  },
  ar: {
    streak: [
      (n) => m('بضع دقائق من الكردية؟', `أيام سلسلتك: ${n}. درس قصير أو تدريب واحد يكفي لليوم.`),
      (n) => m('متى شئت', `أيام سلسلتك: ${n}. خمس دقائق من الكردية تكفي لليوم.`),
      (n) => m('كردية اليوم', `أيام سلسلتك حتى الآن: ${n}. مراجعة قصيرة تُحتسب لليوم.`),
      (n) => m('كلمة كل يوم', `أيام سلسلتك: ${n}. تعلّم بضع كلمات جديدة فيُحتسب اليوم.`),
      (n) => m('Hevalo بانتظارك', `أيام سلسلتك: ${n}. تابع من حيث توقفت: درس واحد يكفي.`),
      (n) => m('وقت لقليل من الكردية', `أيام سلسلتك: ${n}. حتى تدريب قصير يُحتسب لليوم.`),
    ],
    gentle: [
      m('بضع دقائق من الكردية؟', 'درس قصير أو تدريب واحد يكفي لليوم.'),
      m('متى شئت', 'تابع من حيث توقفت. يستغرق الدرس القصير نحو خمس دقائق.'),
      m('كلمة أو كلمتان اليوم؟', 'مراجعة سريعة تعيد إليك الكلمات التي تعرفها.'),
      m('الكردية خطوة بخطوة', 'خمس دقائق اليوم خطوة جيدة.'),
    ],
    welcome: [
      m('أهلًا بك في Hevalo', 'تستغرق الدروس الأولى نحو خمس دقائق. اليوم يوم جيد للبدء.'),
      m('كلماتك الكردية الأولى', 'درس قصير يعلّمك بضع كلمات تستعملها على الفور.'),
      m('Hevalo جاهز لك', 'دروس قصيرة، بضع دقائق لكل منها، في الوقت الذي يناسبك اليوم.'),
    ],
    lastChance: [m('ما زال هناك وقت اليوم', 'تدريب قصير قبل منتصف الليل يُحتسب لليوم.')],
    stop: [m('سنتوقف عن تذكيرك', 'مكانك وحديقتك محفوظان. عُد متى شئت.')],
    saved: [m('مكانك محفوظ', 'حديقتك وكل كلمة تعلّمتها بانتظارك متى عدت.')],
  },
  fa: {
    streak: [
      (n) => m('چند دقیقه زبان کردی؟', `زنجیره‌تان ${persianDigits(n)} روزه است. یک درس یا تمرین کوتاه برای امروز کافی است.`),
      (n) => m('هر وقت آماده بودید', `زنجیره‌تان ${persianDigits(n)} روزه است. پنج دقیقه زبان کردی برای امروز بس است.`),
      (n) => m('درس کردی امروز', `زنجیره‌تان تا امروز ${persianDigits(n)} روزه است. یک مرور کوتاه هم برای امروز حساب می‌شود.`),
      (n) => m('روزی یک واژه', `زنجیره‌تان ${persianDigits(n)} روزه است. چند واژهٔ تازه یاد بگیرید تا امروز هم حساب شود.`),
      (n) => m('درستان آماده است', `زنجیره‌تان ${persianDigits(n)} روزه است. از همان‌جا که مانده بودید ادامه دهید؛ یک درس کافی است.`),
      (n) => m('وقت کمی زبان کردی است', `زنجیره‌تان ${persianDigits(n)} روزه است. حتی یک تمرین کوتاه هم برای امروز حساب می‌شود.`),
    ],
    gentle: [
      m('چند دقیقه زبان کردی؟', 'یک درس یا تمرین کوتاه برای امروز کافی است.'),
      m('هر وقت آماده بودید', 'از همان‌جا که مانده بودید ادامه دهید. یک درس کوتاه حدود پنج دقیقه است.'),
      m('امروز یکی دو واژه؟', 'یک مرور کوتاه، واژه‌هایی را که بلدید به یادتان می‌آورد.'),
      m('زبان کردی، قدم‌به‌قدم', 'پنج دقیقهٔ امروز هم قدم خوبی است.'),
    ],
    welcome: [
      m('به Hevalo خوش آمدید', 'درس‌های اول حدود پنج دقیقه‌اند. امروز روز خوبی برای شروع است.'),
      m('اولین واژه‌های کردی شما', 'یک درس کوتاه چند واژه یادتان می‌دهد که همان لحظه به کارتان می‌آید.'),
      m('درس‌هایتان منتظرند', 'درس‌های کوتاه، هرکدام چند دقیقه، هر ساعتی از امروز که راحت‌ترید.'),
    ],
    lastChance: [m('امروز هنوز وقت هست', 'یک تمرین کوتاه پیش از نیمه‌شب برای امروز حساب می‌شود.')],
    stop: [m('دیگر یادآوری نمی‌فرستیم', 'جای شما و باغچه‌تان محفوظ است. هر وقت خواستید برگردید.')],
    saved: [m('جایتان محفوظ است', 'باغچه‌تان و هر واژه‌ای که یاد گرفته‌اید، هر وقت برگردید همین‌جاست.')],
  },
  tr: {
    streak: [
      (n) => m('Birkaç dakika Kürtçe?', `Serin ${n} gün. Kısa bir ders ya da alıştırma bugün için yeterli.`),
      (n) => m('Ne zaman istersen', `Serin ${n} gün. Bugün için beş dakika Kürtçe yeterli.`),
      (n) => m('Bugünün Kürtçesi', `Serin ${n} gündür sürüyor. Kısa bir tekrar bugün için sayılır.`),
      (n) => m('Günde bir kelime', `Serin ${n} gün. Birkaç yeni kelime öğren, bugün de sayılsın.`),
      (n) => m('Hevalo hazır', `Serin ${n} gün. Kaldığın yerden devam et: bir ders yeterli.`),
      (n) => m('Biraz Kürtçe zamanı', `Serin ${n} gün. Kısa bir alıştırma bile bugün için sayılır.`),
    ],
    gentle: [
      m('Birkaç dakika Kürtçe?', 'Kısa bir ders ya da alıştırma bugün için yeterli.'),
      m('Ne zaman istersen', 'Kaldığın yerden devam et. Kısa bir ders yaklaşık beş dakika sürer.'),
      m('Bugün bir iki kelime?', 'Kısa bir tekrar, bildiğin kelimeleri geri getirir.'),
      m('Kürtçe, adım adım', 'Bugün beş dakika bile iyi bir adım.'),
    ],
    welcome: [
      m('Hevalo’ya hoş geldin', 'İlk dersler yaklaşık beş dakika sürer. Bugün başlamak için güzel bir gün.'),
      m('İlk Kürtçe kelimelerin', 'Kısa bir ders, hemen kullanabileceğin birkaç kelime öğretir.'),
      m('Hevalo seni bekliyor', 'Kısa dersler, her biri birkaç dakika; bugün sana ne zaman uyarsa.'),
    ],
    lastChance: [m('Bugün için hâlâ vakit var', 'Gece yarısından önce kısa bir alıştırma bugüne sayılır.')],
    stop: [m('Artık hatırlatma göndermeyeceğiz', 'Yerin ve bahçen saklı. Ne zaman istersen geri dön.')],
    saved: [m('Yerin saklı', 'Bahçen ve öğrendiğin her kelime, döndüğünde seni bekliyor.')],
  },
  de: {
    streak: [
      (n) => m('Ein paar Minuten Kurdisch?', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Eine kurze Lektion oder Übung zählt für heute.`),
      (n) => m('Bereit, wenn du es bist', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Fünf Minuten Kurdisch reichen für heute.`),
      (n) => m('Kurdisch für heute', `Schon ${n} ${n === 1 ? 'Tag' : 'Tage'} in deiner Serie. Eine kurze Wiederholung zählt für heute.`),
      (n) => m('Ein Wort am Tag', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Lerne ein paar neue Wörter, und heute zählt.`),
      (n) => m('Hevalo ist bereit', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Mach weiter, wo du aufgehört hast: Eine Lektion reicht.`),
      (n) => m('Zeit für ein bisschen Kurdisch', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Schon eine kurze Übung zählt für heute.`),
    ],
    gentle: [
      m('Ein paar Minuten Kurdisch?', 'Eine kurze Lektion oder Übung reicht für heute.'),
      m('Bereit, wenn du es bist', 'Mach weiter, wo du aufgehört hast. Eine kurze Lektion dauert etwa fünf Minuten.'),
      m('Ein, zwei Wörter heute?', 'Eine schnelle Wiederholung holt die Wörter zurück, die du schon kennst.'),
      m('Kurdisch, Schritt für Schritt', 'Fünf Minuten heute sind ein guter Schritt.'),
    ],
    welcome: [
      m('Willkommen bei Hevalo', 'Die ersten Lektionen dauern etwa fünf Minuten. Heute ist ein guter Tag zum Anfangen.'),
      m('Deine ersten kurdischen Wörter', 'Eine kurze Lektion bringt dir ein paar Wörter bei, die du gleich verwenden kannst.'),
      m('Hevalo ist bereit für dich', 'Kurze Lektionen von ein paar Minuten, wann immer es dir heute passt.'),
    ],
    lastChance: [m('Heute ist noch Zeit', 'Eine kurze Übung vor Mitternacht zählt für heute.')],
    stop: [m('Wir erinnern dich nicht mehr', 'Dein Platz und dein Garten bleiben gespeichert. Komm zurück, wann immer du magst.')],
    saved: [m('Dein Platz ist gespeichert', 'Dein Garten und jedes Wort, das du gelernt hast, warten auf dich, wann immer du zurückkommst.')],
  },
  fr: {
    streak: [
      (n) => m('Quelques minutes de kurde ?', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Une courte leçon ou un exercice compte pour aujourd’hui.`),
      (n) => m('Quand tu veux', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Cinq minutes de kurde suffisent pour aujourd’hui.`),
      (n) => m('Le kurde du jour', `Déjà ${n} ${n === 1 ? 'jour' : 'jours'} dans ta série. Une courte révision compte pour aujourd’hui.`),
      (n) => m('Un mot par jour', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Apprends quelques mots nouveaux, et aujourd’hui compte.`),
      (n) => m('Hevalo t’attend', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Reprends où tu en étais : une leçon suffit.`),
      (n) => m('Un peu de kurde ?', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Même un court exercice compte pour aujourd’hui.`),
    ],
    gentle: [
      m('Quelques minutes de kurde ?', 'Une courte leçon ou un exercice suffit pour aujourd’hui.'),
      m('Quand tu veux', 'Reprends où tu en étais. Une courte leçon prend environ cinq minutes.'),
      m('Un mot ou deux aujourd’hui ?', 'Une révision rapide ravive les mots que tu connais déjà.'),
      m('Le kurde, petit à petit', 'Cinq minutes aujourd’hui, c’est déjà un bon pas.'),
    ],
    welcome: [
      m('Bienvenue sur Hevalo', 'Les premières leçons prennent environ cinq minutes. Aujourd’hui est un bon jour pour commencer.'),
      m('Tes premiers mots de kurde', 'Une courte leçon t’apprend quelques mots à utiliser tout de suite.'),
      m('Hevalo est prêt pour toi', 'Des leçons courtes, de quelques minutes chacune, quand tu veux aujourd’hui.'),
    ],
    lastChance: [m('Il reste du temps aujourd’hui', 'Un court exercice avant minuit compte pour aujourd’hui.')],
    stop: [m('Nous arrêtons les rappels', 'Ta place et ton jardin sont gardés. Reviens quand tu veux.')],
    saved: [m('Ta place est gardée', 'Ton jardin et chaque mot appris t’attendent, quand tu veux revenir.')],
  },
  es: {
    streak: [
      (n) => m('¿Unos minutos de kurdo?', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Una lección corta o una práctica cuenta para hoy.`),
      (n) => m('Cuando quieras', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Cinco minutos de kurdo bastan para hoy.`),
      (n) => m('El kurdo de hoy', `Ya llevas ${n} ${n === 1 ? 'día' : 'días'} de racha. Un repaso corto cuenta para hoy.`),
      (n) => m('Una palabra al día', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Aprende unas palabras nuevas y hoy cuenta.`),
      (n) => m('Hevalo te espera', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Sigue donde lo dejaste: una lección basta.`),
      (n) => m('Un poco de kurdo', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Incluso una práctica corta cuenta para hoy.`),
    ],
    gentle: [
      m('¿Unos minutos de kurdo?', 'Una lección corta o una práctica basta para hoy.'),
      m('Cuando quieras', 'Sigue donde lo dejaste. Una lección corta dura unos cinco minutos.'),
      m('¿Una o dos palabras hoy?', 'Un repaso rápido te devuelve las palabras que ya conoces.'),
      m('El kurdo, poco a poco', 'Cinco minutos hoy ya son un buen paso.'),
    ],
    welcome: [
      m('Te damos la bienvenida a Hevalo', 'Las primeras lecciones duran unos cinco minutos. Hoy es un buen día para empezar.'),
      m('Tus primeras palabras en kurdo', 'Una lección corta te enseña unas palabras que puedes usar enseguida.'),
      m('Hevalo está listo para ti', 'Lecciones cortas, de unos minutos cada una, cuando te venga bien hoy.'),
    ],
    lastChance: [m('Todavía hay tiempo hoy', 'Una práctica corta antes de medianoche cuenta para hoy.')],
    stop: [m('Dejamos de enviarte recordatorios', 'Tu lugar y tu jardín quedan guardados. Vuelve cuando quieras.')],
    saved: [m('Tu lugar está guardado', 'Tu jardín y cada palabra que aprendiste te esperan cuando quieras volver.')],
  },
  nl: {
    streak: [
      (n) => m('Een paar minuten Koerdisch?', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Een korte les of oefening telt voor vandaag.`),
      (n) => m('Wanneer jij wilt', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Vijf minuten Koerdisch is genoeg voor vandaag.`),
      (n) => m('Koerdisch voor vandaag', `Al ${n} ${n === 1 ? 'dag' : 'dagen'} in je reeks. Een korte herhaling telt voor vandaag.`),
      (n) => m('Een woord per dag', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Leer een paar nieuwe woorden en vandaag telt.`),
      (n) => m('Hevalo staat klaar', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Ga verder waar je gebleven was: één les is genoeg.`),
      (n) => m('Tijd voor wat Koerdisch', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Zelfs een korte oefening telt voor vandaag.`),
    ],
    gentle: [
      m('Een paar minuten Koerdisch?', 'Een korte les of oefening is genoeg voor vandaag.'),
      m('Wanneer jij wilt', 'Ga verder waar je gebleven was. Een korte les duurt ongeveer vijf minuten.'),
      m('Een woordje vandaag?', 'Een snelle herhaling haalt de woorden terug die je al kent.'),
      m('Koerdisch, beetje bij beetje', 'Vijf minuten vandaag is al een goede stap.'),
    ],
    welcome: [
      m('Welkom bij Hevalo', 'De eerste lessen duren ongeveer vijf minuten. Vandaag is een mooie dag om te beginnen.'),
      m('Je eerste Koerdische woorden', 'Een korte les leert je een paar woorden die je meteen kunt gebruiken.'),
      m('Hevalo staat voor je klaar', 'Korte lessen van een paar minuten, wanneer het jou vandaag uitkomt.'),
    ],
    lastChance: [m('Er is vandaag nog tijd', 'Een korte oefening voor middernacht telt voor vandaag.')],
    stop: [m('We sturen je geen herinneringen meer', 'Je plek en je tuin blijven bewaard. Kom terug wanneer je wilt.')],
    saved: [m('Je plek is bewaard', 'Je tuin en elk woord dat je leerde wachten op je, wanneer je ook terugkomt.')],
  },
  sv: {
    streak: [
      (n) => m('Några minuter kurdiska?', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. En kort lektion eller övning räcker för i dag.`),
      (n) => m('När du vill', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. Fem minuter kurdiska räcker för i dag.`),
      (n) => m('Dagens kurdiska', `${n} ${n === 1 ? 'dag' : 'dagar'} och fler på väg. En kort repetition räcker för i dag.`),
      (n) => m('Ett ord om dagen', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. Lär dig några nya ord, så räknas dagen.`),
      (n) => m('Hevalo är redo', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. Fortsätt där du slutade: en lektion räcker.`),
      (n) => m('Dags för lite kurdiska', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. Även en kort övning räknas i dag.`),
    ],
    gentle: [
      m('Några minuter kurdiska?', 'En kort lektion eller övning räcker för i dag.'),
      m('När du vill', 'Fortsätt där du slutade. En kort lektion tar ungefär fem minuter.'),
      m('Ett par ord i dag?', 'En snabb repetition väcker orden du redan kan.'),
      m('Kurdiska, lite i taget', 'Fem minuter i dag är ett bra steg.'),
    ],
    welcome: [
      m('Välkommen till Hevalo', 'De första lektionerna tar ungefär fem minuter. I dag är en bra dag att börja.'),
      m('Dina första ord på kurdiska', 'En kort lektion ger dig några ord du kan använda direkt.'),
      m('Hevalo är redo för dig', 'Korta lektioner på några minuter, när det passar dig i dag.'),
    ],
    lastChance: [m('Det finns fortfarande tid i dag', 'En kort övning före midnatt räknas för i dag.')],
    stop: [m('Vi slutar påminna dig', 'Din plats och din trädgård är sparade. Kom tillbaka när du vill.')],
    saved: [m('Din plats är sparad', 'Din trädgård och alla ord du har lärt dig finns här när du kommer tillbaka.')],
  },
};
