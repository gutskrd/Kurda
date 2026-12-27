/**
 * The reminders' words in every app language, enough of each kind that a week goes by without the same line twice.
 * Most make a small joke out of Hevalo's own world (the tea, the rooster, his apple), written afresh in each language
 * rather than word for word; the first few of a kind are plain, so that the send log can tell whether the jokes work.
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
      (n) => m('Even the rooster is practising', `He only knows one word. You already know more. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('The tea needs five minutes', `So does a lesson. What a coincidence. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('Hevalo is guarding your apple', `He promises not to touch it before your lesson. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('A goat ate our long reminder', `So here is the short one: a little Kurdish today? Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('Surprise someone at home', `One new sentence today, one raised eyebrow at dinner. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('Knock, knock. It’s Kurdish.', `It only wants five minutes, and it brought its own words. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
      (n) => m('Your words want to know', `Do you still remember them? They say yes. A short review would settle it. Your streak is ${n} ${n === 1 ? 'day' : 'days'}.`),
    ],
    gentle: [
      m('A few minutes of Kurdish?', 'One short lesson or practice is enough for today.'),
      m('Ready when you are', 'Pick up where you left off. A short lesson takes about five minutes.'),
      m('The pigeon has a question', 'Do you have five minutes for a little Kurdish? It is happy to wait on the windowsill.'),
      m('Hevalo is practising too', 'He is still at the word “apple”. He eats it every time. Your turn?'),
      m('Smaller than a snack', 'One short lesson, five minutes, and not a single crumb.'),
      m('The chicks learned a new word', 'It was “cheep” again. Do you have a better one?'),
      m('Found: five minutes', 'They were hiding between two videos. Shall we give them to Kurdish?'),
    ],
    welcome: [
      m('Come in, the tea is ready', 'Your first lesson takes about five minutes. The tea will still be warm.'),
      m('Say hello to a whole village', 'One short lesson gives you your first Kurdish words. You can use them right away.'),
      m('Hevalo saved you a seat', 'Short lessons, a few minutes each, whenever suits you today. Bring an apple if you like.'),
    ],
    lastChance: [
      m('There is still time today', 'A short practice before midnight counts for today.'),
      m('The sheep are still awake', 'There is time for one short practice before midnight.'),
    ],
    stop: [
      m('The pigeon takes a rest', 'We’ll stop reminding you now. Your place and your garden are saved. Come back whenever you like.'),
    ],
    saved: [
      m('Your place is saved', 'Your garden and every word you learned are here whenever you come back.'),
      m('Your chair is still warm', 'Hevalo sat on it to make sure. Your garden and your words are here whenever you come back.'),
    ],
  },
  ku: {
    streak: [
      (n) => m('Çend xulek bi kurdî?', `Rêzeya te ${n} roj e. Dersek an temrîneke kurt ji bo îro bes e.`),
      (n) => m('Kengî tu amade bî', `Rêzeya te ${n} roj e. Pênc xulek kurdî ji bo îro bes e.`),
      (n) => m('Kurdiya îro', `Rêzeya te niha ${n} roj e. Dubarekirineke kurt ji bo îro tê hesibandin.`),
      (n) => m('Dîk jî kurdî hîn dibe', `Ew tenê peyvekê dizane. Tu ji niha ve bêtir dizanî. Rêzeya te ${n} roj e.`),
      (n) => m('Çay pênc xulekan dixwaze', `Dersek jî pênc xulekan dixwaze. Çi lihevhatineke xweş. Rêzeya te ${n} roj e.`),
      (n) => m('Hevalo sêva te diparêze', `Ew soz dide ku heta dersa te dest lê nade. Rêzeya te ${n} roj e.`),
      (n) => m('Bizinekê peyama me ya dirêj xwar', `Ev jî ya kurt e: îro hinekî kurdî? Rêzeya te ${n} roj e.`),
      (n) => m('Yekî li malê matmayî bihêle', `Îro hevokeke nû, li ser sifrê rûyekî bi ken. Rêzeya te ${n} roj e.`),
      (n) => m('Teq teq. Kurdî li ber derî ye.', `Ew tenê pênc xulekan dixwaze û peyvên xwe jî bi xwe re anîne. Rêzeya te ${n} roj e.`),
      (n) => m('Peyvên te dipirsin', `Gelo tu hîn me nas dikî? Dubarekirineke kurt bersivê dide. Rêzeya te ${n} roj e.`),
    ],
    gentle: [
      m('Çend xulek bi kurdî?', 'Dersek an temrîneke kurt ji bo îro bes e.'),
      m('Kengî tu amade bî', 'Ji cihê ku te hişt bidomîne. Derseke kurt nêzî pênc xulekan dikişîne.'),
      m('Pirseke kevokê heye', 'Ji bo hinekî kurdî pênc xulekên te hene? Ew dikare li ber pencereyê bisekine.'),
      m('Hevalo jî hîn dibe', 'Ew hîn li peyva “sêv” e. Her car wê dixwe. Niha dora te ye?'),
      m('Ji pariyekî nan biçûktir', 'Derseke kurt: pênc xulek, û destên te jî paqij dimînin.'),
      m('Cûcik peyveke nû hîn bûn', 'Dîsa “çîk” bû. Peyveke te ya çêtir heye?'),
      m('Pênc xulek hatin dîtin', 'Wan xwe di navbera du vîdyoyan de veşartibû. Em wan bidin kurdî?'),
    ],
    welcome: [
      m('Fermo, çay amade ye', 'Dersa te ya pêşîn nêzî pênc xulekan e. Wê çay hîn jî germ be.'),
      m('Silavê bide hemû gund', 'Derseke kurt peyvên te yên pêşîn ên kurdî hînî te dike. Tu dikarî wan yekser bi kar bînî.'),
      m('Hevalo cihek ji te re girt', 'Dersên kurt, her yek çend xulek, kengî îro ji te re guncav be. Heke tu bixwazî, sêvekê jî bîne.'),
    ],
    lastChance: [
      m('Îro hîn dem heye', 'Temrîneke kurt berî nîvê şevê ji bo îro tê hesibandin.'),
      m('Pez hîn şiyar e', 'Berî nîvê şevê dema temrîneke kurt heye.'),
    ],
    stop: [
      m('Kevok bêhna xwe vedide', 'Em êdî bîranînan naşînin. Cihê te û baxçeyê te parastî ne. Kengî bixwazî vegere.'),
    ],
    saved: [
      m('Cihê te parastî ye', 'Baxçeyê te û her peyva ku te hîn kiriye li benda te ne, kengî tu vegerî.'),
      m('Cihê te hîn germ e', 'Hevalo li ser rûnişt da ku wisa bimîne. Baxçe û peyvên te li vir in, kengî tu vegerî.'),
    ],
  },
  ckb: {
    streak: [
      (n) => m('چەند خولەکێک بە کوردی؟', `زنجیرەکەت ${n} ڕۆژە. وانەیەک یان ڕاهێنانێکی کورت بۆ ئەمڕۆ بەسە.`),
      (n) => m('هەرکات ئامادە بوویت', `زنجیرەکەت ${n} ڕۆژە. پێنج خولەک کوردی بۆ ئەمڕۆ بەسە.`),
      (n) => m('کوردیی ئەمڕۆ', `زنجیرەکەت ئێستا ${n} ڕۆژە. پێداچوونەوەیەکی کورت بۆ ئەمڕۆ هەژمار دەکرێت.`),
      (n) => m('کەڵەشێرەکەش کوردی فێر دەبێت', `ئەو تەنیا یەک وشە دەزانێت. تۆ لە ئێستاوە زیاتر دەزانیت. زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('چایەکە پێنج خولەکی دەوێت', `وانەیەکیش پێنج خولەکی دەوێت. چ ڕێکەوتێکی خۆشە. زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('Hevalo پاسەوانی سێوەکەت دەکات', `بەڵێن دەدات تا وانەکەت دەستی لێ نەدات. زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('بزنێک پەیامە درێژەکەمانی خوارد', `ئەمەیان کورتەکەیە: ئەمڕۆ کەمێک کوردی؟ زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('کەسێک لە ماڵەوە سەرسام بکە', `ئەمڕۆ ڕستەیەکی نوێ، لەسەر سفرەش زەردەخەنەیەک. زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('تەق تەق. کوردی لەبەر دەرگایە.', `تەنیا پێنج خولەکی دەوێت، وشەکانیشی لەگەڵ خۆی هێناوە. زنجیرەکەت ${n} ڕۆژە.`),
      (n) => m('وشەکانت دەپرسن', `ئایا هێشتا دەمانناسیت؟ پێداچوونەوەیەکی کورت وەڵامەکە دەدات. زنجیرەکەت ${n} ڕۆژە.`),
    ],
    gentle: [
      m('چەند خولەکێک بە کوردی؟', 'وانەیەک یان ڕاهێنانێکی کورت بۆ ئەمڕۆ بەسە.'),
      m('هەرکات ئامادە بوویت', 'لەو شوێنەوە بەردەوام بە کە وەستایت. وانەیەکی کورت نزیکەی پێنج خولەک دەخایەنێت.'),
      m('کۆترەکە پرسیارێکی هەیە', 'پێنج خولەکت بۆ کەمێک کوردی هەیە؟ بە دڵخۆشییەوە لەبەر پەنجەرەکە دەوەستێت.'),
      m('Hevalo خۆیشی فێر دەبێت', 'هێشتا لە وشەی «سێو»ە. هەموو جارێک دەیخوات. ئێستا نۆرەی تۆیە؟'),
      m('لە پاروویەک بچووکتر', 'وانەیەکی کورت: پێنج خولەک، دەستەکانیشت پاک دەمێننەوە.'),
      m('جووجەڵەکان وشەیەکی نوێ فێر بوون', 'دیسان «جیک» بوو. تۆ وشەیەکی باشترت هەیە؟'),
      m('پێنج خولەک دۆزرایەوە', 'لەنێوان دوو ڤیدیۆدا خۆیان شاردبووەوە. بیاندەین بە کوردی؟'),
    ],
    welcome: [
      m('فەرموو، چا ئامادەیە', 'یەکەم وانەت نزیکەی پێنج خولەکە. چایەکە هێشتا گەرم دەبێت.'),
      m('سڵاو لە هەموو گوندەکە بکە', 'وانەیەکی کورت یەکەم وشە کوردییەکانت فێر دەکات. دەتوانیت یەکسەر بەکاریان بهێنیت.'),
      m('Hevalo شوێنێکی بۆ گرتوویت', 'وانەی کورت، هەریەکە چەند خولەکێک، هەرکاتێک ئەمڕۆ بۆت گونجاو بێت. ئەگەر حەزت لێیە سێوێکیش بهێنە.'),
    ],
    lastChance: [
      m('ئەمڕۆ هێشتا کات هەیە', 'ڕاهێنانێکی کورت پێش نیوەشەو بۆ ئەمڕۆ هەژمار دەکرێت.'),
      m('مەڕەکان هێشتا بەئاگان', 'پێش نیوەشەو کاتی ڕاهێنانێکی کورت ماوە.'),
    ],
    stop: [
      m('کۆترەکە پشوو دەدات', 'ئیتر بیرخستنەوەت بۆ نانێرین. شوێنەکەت و باخچەکەت پارێزراون. هەرکات ویستت بگەڕێوە.'),
    ],
    saved: [
      m('شوێنەکەت پارێزراوە', 'باخچەکەت و هەموو ئەو وشانەی فێریان بوویت چاوەڕێتن، هەرکات گەڕایتەوە.'),
      m('شوێنەکەت هێشتا گەرمە', 'Hevalo لەسەری دانیشت تا وا بمێنێتەوە. باخچەکەت و وشەکانت لێرەن، هەرکات گەڕایتەوە.'),
    ],
  },
  ar: {
    streak: [
      (n) => m('بضع دقائق من الكردية؟', `أيام سلسلتك: ${n}. درس قصير أو تدريب واحد يكفي لليوم.`),
      (n) => m('متى شئت', `أيام سلسلتك: ${n}. خمس دقائق من الكردية تكفي لليوم.`),
      (n) => m('كردية اليوم', `أيام سلسلتك حتى الآن: ${n}. مراجعة قصيرة تُحتسب لليوم.`),
      (n) => m('حتى الديك يتدرّب', `هو يعرف كلمة واحدة فقط. أنت تعرف أكثر منه. أيام سلسلتك: ${n}.`),
      (n) => m('الشاي يحتاج إلى خمس دقائق', `والدرس كذلك. يا لها من مصادفة. أيام سلسلتك: ${n}.`),
      (n) => m('Hevalo يحرس تفاحتك', `ويعدك بألا يلمسها قبل درسك. أيام سلسلتك: ${n}.`),
      (n) => m('أكلت عنزة تذكيرنا الطويل', `وهذا هو القصير: قليل من الكردية اليوم؟ أيام سلسلتك: ${n}.`),
      (n) => m('فاجئ أحدًا في البيت', `جملة جديدة اليوم، وحاجب مرفوع على العشاء. أيام سلسلتك: ${n}.`),
      (n) => m('طق طق. إنها الكردية.', `لا تريد سوى خمس دقائق، وقد جلبت كلماتها معها. أيام سلسلتك: ${n}.`),
      (n) => m('كلماتك تتساءل', `هل ما زلت تتذكرها؟ هي تقول نعم. مراجعة قصيرة تحسم الأمر. أيام سلسلتك: ${n}.`),
    ],
    gentle: [
      m('بضع دقائق من الكردية؟', 'درس قصير أو تدريب واحد يكفي لليوم.'),
      m('متى شئت', 'تابع من حيث توقفت. يستغرق الدرس القصير نحو خمس دقائق.'),
      m('للحمامة سؤال', 'هل لديك خمس دقائق لقليل من الكردية؟ ستنتظر بسرور عند النافذة.'),
      m('Hevalo يتدرّب أيضًا', 'ما زال عند كلمة «تفاحة». في كل مرة يأكلها. هل حان دورك؟'),
      m('أصغر من لقمة', 'درس قصير وخمس دقائق، بلا فتات على الطاولة.'),
      m('تعلّمت الكتاكيت كلمة جديدة', 'كانت «صوصو» مرة أخرى. ألديك كلمة أفضل؟'),
      m('عُثر على خمس دقائق', 'كانت مختبئة بين مقطعي فيديو. هل نهديها للكردية؟'),
    ],
    welcome: [
      m('أهلًا، الشاي جاهز', 'يستغرق درسك الأول نحو خمس دقائق. وسيبقى الشاي ساخنًا.'),
      m('سلّم على القرية كلها', 'درس قصير يعطيك أولى كلماتك الكردية، وتستعملها على الفور.'),
      m('حجز لك Hevalo مكانًا', 'دروس قصيرة، بضع دقائق لكل منها، في الوقت الذي يناسبك اليوم. ولك أن تُحضر تفاحة.'),
    ],
    lastChance: [
      m('ما زال هناك وقت اليوم', 'تدريب قصير قبل منتصف الليل يُحتسب لليوم.'),
      m('الخراف ما زالت مستيقظة', 'ما زال هناك متسع لتدريب قصير قبل منتصف الليل.'),
    ],
    stop: [
      m('الحمامة تستريح', 'سنتوقف عن تذكيرك. مكانك وحديقتك محفوظان. عُد متى شئت.'),
    ],
    saved: [
      m('مكانك محفوظ', 'حديقتك وكل كلمة تعلّمتها بانتظارك متى عدت.'),
      m('كرسيّك ما زال دافئًا', 'جلس عليه Hevalo ليطمئن. حديقتك وكلماتك هنا متى عدت.'),
    ],
  },
  fa: {
    streak: [
      (n) => m('چند دقیقه زبان کردی؟', `زنجیره‌تان ${persianDigits(n)} روزه است. یک درس یا تمرین کوتاه برای امروز کافی است.`),
      (n) => m('هر وقت آماده بودید', `زنجیره‌تان ${persianDigits(n)} روزه است. پنج دقیقه زبان کردی برای امروز بس است.`),
      (n) => m('درس کردی امروز', `زنجیره‌تان تا امروز ${persianDigits(n)} روزه است. یک مرور کوتاه هم برای امروز حساب می‌شود.`),
      (n) => m('خروس هم تمرین می‌کند', `او فقط یک کلمه بلد است. شما همین حالا بیشتر بلدید. زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('چای پنج دقیقه وقت می‌خواهد', `یک درس هم همین‌قدر. چه خوش‌موقع! زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('Hevalo مواظب سیب شماست', `قول داده پیش از درستان به آن دست نزند. زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('یک بز یادآوری بلندمان را خورد', `این هم کوتاهش: امروز کمی زبان کردی؟ زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('یک نفر را در خانه غافلگیر کنید', `امروز یک جملهٔ تازه، سر شام یک ابروی بالارفته. زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('تق تق! زبان کردی پشت در است.', `فقط پنج دقیقه می‌خواهد و واژه‌هایش را هم با خودش آورده. زنجیره‌تان ${persianDigits(n)} روزه است.`),
      (n) => m('واژه‌هایتان می‌پرسند', `هنوز ما را یادتان هست؟ یک مرور کوتاه جوابش را می‌دهد. زنجیره‌تان ${persianDigits(n)} روزه است.`),
    ],
    gentle: [
      m('چند دقیقه زبان کردی؟', 'یک درس یا تمرین کوتاه برای امروز کافی است.'),
      m('هر وقت آماده بودید', 'از همان‌جا که مانده بودید ادامه دهید. یک درس کوتاه حدود پنج دقیقه است.'),
      m('کبوتر یک سؤال دارد', 'پنج دقیقه برای کمی زبان کردی وقت دارید؟ با کمال میل لب پنجره صبر می‌کند.'),
      m('Hevalo هم تمرین می‌کند', 'هنوز سر واژهٔ «سیب» است. هر بار آن را می‌خورد. حالا نوبت شماست؟'),
      m('کوچک‌تر از یک لقمه', 'یک درس کوتاه، پنج دقیقه، بدون حتی یک خرده‌نان.'),
      m('جوجه‌ها یک واژهٔ تازه یاد گرفتند', 'باز هم «جیک» بود. شما بهترش را دارید؟'),
      m('پنج دقیقه پیدا شد', 'بین دو ویدیو قایم شده بود. بدهیمش به زبان کردی؟'),
    ],
    welcome: [
      m('بفرمایید، چای حاضر است', 'درس اولتان حدود پنج دقیقه است. چای هنوز گرم می‌ماند.'),
      m('به یک روستا سلام کنید', 'یک درس کوتاه اولین واژه‌های کردی را یادتان می‌دهد. همان لحظه می‌توانید به کارشان ببرید.'),
      m('Hevalo برایتان جا نگه داشته', 'درس‌های کوتاه چنددقیقه‌ای، هر ساعتی از امروز که راحت‌ترید. اگر دوست داشتید سیب هم بیاورید.'),
    ],
    lastChance: [
      m('امروز هنوز وقت هست', 'یک تمرین کوتاه پیش از نیمه‌شب برای امروز حساب می‌شود.'),
      m('گوسفندها هنوز بیدارند', 'تا نیمه‌شب برای یک تمرین کوتاه وقت هست.'),
    ],
    stop: [
      m('کبوتر استراحت می‌کند', 'دیگر یادآوری نمی‌فرستیم. جای شما و باغچه‌تان محفوظ است. هر وقت خواستید برگردید.'),
    ],
    saved: [
      m('جایتان محفوظ است', 'باغچه‌تان و هر واژه‌ای که یاد گرفته‌اید، هر وقت برگردید همین‌جاست.'),
      m('صندلی‌تان هنوز گرم است', 'Hevalo رویش نشسته تا خاطرش جمع شود. باغچه و واژه‌هایتان همین‌جاست، هر وقت برگردید.'),
    ],
  },
  tr: {
    streak: [
      (n) => m('Birkaç dakika Kürtçe?', `Serin ${n} gün. Kısa bir ders ya da alıştırma bugün için yeterli.`),
      (n) => m('Ne zaman istersen', `Serin ${n} gün. Bugün için beş dakika Kürtçe yeterli.`),
      (n) => m('Bugünün Kürtçesi', `Serin ${n} gündür sürüyor. Kısa bir tekrar bugün için sayılır.`),
      (n) => m('Horoz bile çalışıyor', `O tek kelime biliyor. Sen şimdiden daha çoğunu biliyorsun. Serin ${n} gün.`),
      (n) => m('Çayın demlenmesi beş dakika', `Bir ders de tam o kadar sürüyor. Ne tesadüf. Serin ${n} gün.`),
      (n) => m('Hevalo elmanın başında nöbette', `Dersinden önce dokunmayacağına söz veriyor. Serin ${n} gün.`),
      (n) => m('Uzun hatırlatmamızı bir keçi yedi', `Kısası şu: Bugün biraz Kürtçe? Serin ${n} gün.`),
      (n) => m('Evdekilerden birini şaşırt', `Bugün yeni bir cümle, akşam sofrada havaya kalkan bir kaş. Serin ${n} gün.`),
      (n) => m('Tık tık. Kürtçe geldi.', `Sadece beş dakika istiyor, kelimelerini de yanında getirmiş. Serin ${n} gün.`),
      (n) => m('Kelimelerin merak ediyor', `Onları hâlâ hatırlıyor musun? Onlara göre evet. Kısa bir tekrar bunu gösterir. Serin ${n} gün.`),
    ],
    gentle: [
      m('Birkaç dakika Kürtçe?', 'Kısa bir ders ya da alıştırma bugün için yeterli.'),
      m('Ne zaman istersen', 'Kaldığın yerden devam et. Kısa bir ders yaklaşık beş dakika sürer.'),
      m('Güvercinin bir sorusu var', 'Biraz Kürtçe için beş dakikan var mı? Pencerenin önünde seve seve bekler.'),
      m('Hevalo da çalışıyor', 'Hâlâ “elma” kelimesinde. Her seferinde onu yiyor. Sıra sende mi?'),
      m('Bir lokmadan küçük', 'Kısa bir ders, beş dakika ve tek kırıntı yok.'),
      m('Civcivler yeni bir kelime öğrendi', 'Yine “cik”miş. Sende daha iyisi var mı?'),
      m('Bulundu: beş dakika', 'İki videonun arasına saklanmış. Kürtçeye verelim mi?'),
    ],
    welcome: [
      m('Buyur, çay hazır', 'İlk dersin yaklaşık beş dakika sürer. Çay o zaman hâlâ sıcak olur.'),
      m('Bütün köye selam ver', 'Kısa bir ders sana ilk Kürtçe kelimelerini öğretir. Hemen kullanabilirsin.'),
      m('Hevalo sana yer ayırdı', 'Birkaç dakikalık kısa dersler, bugün sana ne zaman uyarsa. İstersen bir elma getir.'),
    ],
    lastChance: [
      m('Bugün için hâlâ vakit var', 'Gece yarısından önce kısa bir alıştırma bugüne sayılır.'),
      m('Koyunlar hâlâ uyanık', 'Gece yarısından önce kısa bir alıştırmaya vakit var.'),
    ],
    stop: [
      m('Güvercin dinleniyor', 'Artık hatırlatma göndermeyeceğiz. Yerin ve bahçen saklı. Ne zaman istersen geri dön.'),
    ],
    saved: [
      m('Yerin saklı', 'Bahçen ve öğrendiğin her kelime, döndüğünde seni bekliyor.'),
      m('Sandalyen hâlâ sıcak', 'Hevalo soğumasın diye üstüne oturdu. Bahçen ve kelimelerin burada, ne zaman dönersen dön.'),
    ],
  },
  de: {
    streak: [
      (n) => m('Ein paar Minuten Kurdisch?', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Eine kurze Lektion oder Übung zählt für heute.`),
      (n) => m('Bereit, wenn du es bist', `Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}. Fünf Minuten Kurdisch reichen für heute.`),
      (n) => m('Kurdisch für heute', `Schon ${n} ${n === 1 ? 'Tag' : 'Tage'} in deiner Serie. Eine kurze Wiederholung zählt für heute.`),
      (n) => m('Sogar der Hahn übt', `Er kann nur ein Wort. Du kannst schon mehr. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Der Tee muss fünf Minuten ziehen', `Eine Lektion dauert genauso lang. So ein Zufall. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Hevalo bewacht deinen Apfel', `Er verspricht, ihn vor deiner Lektion nicht anzurühren. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Eine Ziege fraß unsere lange Erinnerung', `Hier ist die kurze: ein bisschen Kurdisch heute? Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Überrasch jemanden zu Hause', `Heute ein neuer Satz, beim Essen eine hochgezogene Augenbraue. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Klopf, klopf. Es ist Kurdisch.', `Es will nur fünf Minuten und hat eigene Wörter dabei. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
      (n) => m('Deine Wörter wollen es wissen', `Kennst du sie noch? Sie sagen ja. Eine kurze Wiederholung klärt das. Deine Serie steht bei ${n} ${n === 1 ? 'Tag' : 'Tagen'}.`),
    ],
    gentle: [
      m('Ein paar Minuten Kurdisch?', 'Eine kurze Lektion oder Übung reicht für heute.'),
      m('Bereit, wenn du es bist', 'Mach weiter, wo du aufgehört hast. Eine kurze Lektion dauert etwa fünf Minuten.'),
      m('Die Taube hat eine Frage', 'Hast du fünf Minuten für ein bisschen Kurdisch? Sie wartet gern auf der Fensterbank.'),
      m('Hevalo übt auch', 'Er ist immer noch beim Wort „Apfel“. Er isst ihn jedes Mal auf. Jetzt du?'),
      m('Kleiner als ein Snack', 'Eine kurze Lektion, fünf Minuten und kein einziger Krümel.'),
      m('Die Küken haben ein neues Wort gelernt', 'Es war wieder „piep“. Hast du ein besseres?'),
      m('Gefunden: fünf Minuten', 'Sie hatten sich zwischen zwei Videos versteckt. Schenken wir sie dem Kurdischen?'),
    ],
    welcome: [
      m('Komm rein, der Tee ist fertig', 'Deine erste Lektion dauert etwa fünf Minuten. Der Tee ist danach noch warm.'),
      m('Sag einem ganzen Dorf Hallo', 'Eine kurze Lektion bringt dir deine ersten kurdischen Wörter bei. Du kannst sie gleich benutzen.'),
      m('Hevalo hat dir einen Platz freigehalten', 'Kurze Lektionen von ein paar Minuten, wann immer es dir heute passt. Bring gern einen Apfel mit.'),
    ],
    lastChance: [
      m('Heute ist noch Zeit', 'Eine kurze Übung vor Mitternacht zählt für heute.'),
      m('Die Schafe sind noch wach', 'Vor Mitternacht passt noch eine kurze Übung hinein.'),
    ],
    stop: [
      m('Die Taube macht Pause', 'Wir erinnern dich nicht mehr. Dein Platz und dein Garten bleiben gespeichert. Komm zurück, wann immer du magst.'),
    ],
    saved: [
      m('Dein Platz ist gespeichert', 'Dein Garten und jedes Wort, das du gelernt hast, warten auf dich, wann immer du zurückkommst.'),
      m('Dein Stuhl ist noch warm', 'Hevalo hat sich extra daraufgesetzt. Dein Garten und deine Wörter sind da, wann immer du zurückkommst.'),
    ],
  },
  fr: {
    streak: [
      (n) => m('Quelques minutes de kurde ?', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Une courte leçon ou un exercice compte pour aujourd’hui.`),
      (n) => m('Quand tu veux', `Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}. Cinq minutes de kurde suffisent pour aujourd’hui.`),
      (n) => m('Le kurde du jour', `Déjà ${n} ${n === 1 ? 'jour' : 'jours'} dans ta série. Une courte révision compte pour aujourd’hui.`),
      (n) => m('Même le coq s’entraîne', `Il ne connaît qu’un mot. Toi, tu en connais déjà plus. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Le thé infuse cinq minutes', `Une leçon dure aussi cinq minutes. Quelle coïncidence. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Hevalo garde ta pomme', `Il promet de ne pas y toucher avant ta leçon. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Une chèvre a mangé notre long rappel', `Voici donc le court : un peu de kurde aujourd’hui ? Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Surprends quelqu’un à la maison', `Une nouvelle phrase aujourd’hui, un sourcil levé au dîner. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Toc, toc. C’est le kurde.', `Il ne veut que cinq minutes, et il apporte ses propres mots. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
      (n) => m('Tes mots veulent savoir', `Te souviens-tu d’eux ? Ils disent que oui. Une courte révision le dira. Ta série est de ${n} ${n === 1 ? 'jour' : 'jours'}.`),
    ],
    gentle: [
      m('Quelques minutes de kurde ?', 'Une courte leçon ou un exercice suffit pour aujourd’hui.'),
      m('Quand tu veux', 'Reprends où tu en étais. Une courte leçon prend environ cinq minutes.'),
      m('Le pigeon a une question', 'As-tu cinq minutes pour un peu de kurde ? Il attend volontiers au bord de la fenêtre.'),
      m('Hevalo s’entraîne aussi', 'Il en est toujours au mot « pomme ». Il finit chaque fois par la manger. À toi ?'),
      m('Plus petit qu’un goûter', 'Une courte leçon, cinq minutes et pas une miette.'),
      m('Les poussins ont appris un mot', 'C’était encore « cui ». Tu en as un meilleur ?'),
      m('Trouvé : cinq minutes', 'Elles se cachaient entre deux vidéos. On les offre au kurde ?'),
    ],
    welcome: [
      m('Entre, le thé est prêt', 'Ta première leçon prend environ cinq minutes. Le thé sera encore chaud.'),
      m('Dis bonjour à tout un village', 'Une courte leçon te donne tes premiers mots de kurde, à utiliser tout de suite.'),
      m('Hevalo t’a gardé une place', 'Des leçons de quelques minutes, quand tu veux aujourd’hui. Tu peux apporter une pomme.'),
    ],
    lastChance: [
      m('Il reste du temps aujourd’hui', 'Un court exercice avant minuit compte pour aujourd’hui.'),
      m('Les moutons sont encore debout', 'Un court exercice tient encore avant minuit.'),
    ],
    stop: [
      m('Le pigeon se repose', 'Nous arrêtons les rappels. Ta place et ton jardin sont gardés. Reviens quand tu veux.'),
    ],
    saved: [
      m('Ta place est gardée', 'Ton jardin et chaque mot appris t’attendent, quand tu veux revenir.'),
      m('Ta chaise est encore chaude', 'Hevalo s’est assis dessus exprès. Ton jardin et tes mots sont là, quand tu veux revenir.'),
    ],
  },
  es: {
    streak: [
      (n) => m('¿Unos minutos de kurdo?', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Una lección corta o una práctica cuenta para hoy.`),
      (n) => m('Cuando quieras', `Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}. Cinco minutos de kurdo bastan para hoy.`),
      (n) => m('El kurdo de hoy', `Ya llevas ${n} ${n === 1 ? 'día' : 'días'} de racha. Un repaso corto cuenta para hoy.`),
      (n) => m('Hasta el gallo practica', `Solo sabe una palabra. Tú ya sabes más. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('El té necesita cinco minutos', `Una lección, también. Qué casualidad. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('Hevalo vigila tu manzana', `Promete no tocarla antes de tu lección. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('Una cabra se comió el recordatorio largo', `Aquí va el corto: ¿un poco de kurdo hoy? Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('Sorprende a alguien en casa', `Hoy una frase nueva y en la cena una ceja levantada. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('Toc, toc. Es el kurdo.', `Solo quiere cinco minutos y trae sus propias palabras. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
      (n) => m('Tus palabras quieren saberlo', `¿Aún las recuerdas? Ellas dicen que sí. Un repaso corto lo aclara. Tu racha es de ${n} ${n === 1 ? 'día' : 'días'}.`),
    ],
    gentle: [
      m('¿Unos minutos de kurdo?', 'Una lección corta o una práctica basta para hoy.'),
      m('Cuando quieras', 'Sigue donde lo dejaste. Una lección corta dura unos cinco minutos.'),
      m('La paloma tiene una pregunta', '¿Tienes cinco minutos para un poco de kurdo? Espera encantada en la ventana.'),
      m('Hevalo también practica', 'Sigue con la palabra «manzana». Siempre acaba comiéndosela. ¿Te toca?'),
      m('Más pequeño que un tentempié', 'Una lección corta, cinco minutos y ni una miga.'),
      m('Los pollitos aprendieron una palabra', 'Otra vez fue «pío». ¿Tienes una mejor?'),
      m('Encontrados: cinco minutos', 'Estaban escondidos entre dos vídeos. ¿Se los damos al kurdo?'),
    ],
    welcome: [
      m('Pasa, el té está listo', 'Tu primera lección dura unos cinco minutos. El té seguirá caliente.'),
      m('Saluda a un pueblo entero', 'Una lección corta te da tus primeras palabras en kurdo. Puedes usarlas enseguida.'),
      m('Hevalo te ha guardado un sitio', 'Lecciones cortas, de unos minutos, cuando te venga bien hoy. Si quieres, trae una manzana.'),
    ],
    lastChance: [
      m('Todavía hay tiempo hoy', 'Una práctica corta antes de medianoche cuenta para hoy.'),
      m('Las ovejas siguen despiertas', 'Antes de medianoche cabe una práctica corta.'),
    ],
    stop: [
      m('La paloma descansa', 'Dejamos de enviarte recordatorios. Tu lugar y tu jardín quedan guardados. Vuelve cuando quieras.'),
    ],
    saved: [
      m('Tu lugar está guardado', 'Tu jardín y cada palabra que aprendiste te esperan cuando quieras volver.'),
      m('Tu silla sigue caliente', 'Hevalo se ha sentado en ella para asegurarse. Tu jardín y tus palabras siguen aquí para cuando vuelvas.'),
    ],
  },
  nl: {
    streak: [
      (n) => m('Een paar minuten Koerdisch?', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Een korte les of oefening telt voor vandaag.`),
      (n) => m('Wanneer jij wilt', `Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}. Vijf minuten Koerdisch is genoeg voor vandaag.`),
      (n) => m('Koerdisch voor vandaag', `Al ${n} ${n === 1 ? 'dag' : 'dagen'} in je reeks. Een korte herhaling telt voor vandaag.`),
      (n) => m('Zelfs de haan oefent', `Hij kent maar één woord. Jij kent er al meer. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('De thee moet vijf minuten trekken', `Een les duurt ook vijf minuten. Wat een toeval. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('Hevalo bewaakt je appel', `Hij belooft eraf te blijven tot na je les. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('Een geit at onze lange herinnering op', `Dus hier is de korte: een beetje Koerdisch vandaag? Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('Verras iemand thuis', `Vandaag één nieuwe zin, aan tafel één opgetrokken wenkbrauw. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('Klop, klop. Het is het Koerdisch.', `Het wil maar vijf minuten en heeft zelf woorden meegebracht. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
      (n) => m('Je woorden vragen zich iets af', `Ken je ze nog? Zelf denken ze van wel. Een korte herhaling geeft antwoord. Je reeks staat op ${n} ${n === 1 ? 'dag' : 'dagen'}.`),
    ],
    gentle: [
      m('Een paar minuten Koerdisch?', 'Een korte les of oefening is genoeg voor vandaag.'),
      m('Wanneer jij wilt', 'Ga verder waar je gebleven was. Een korte les duurt ongeveer vijf minuten.'),
      m('De duif heeft een vraag', 'Heb je vijf minuten voor wat Koerdisch? Hij wacht graag even op de vensterbank.'),
      m('Hevalo oefent ook', 'Hij is nog steeds bij het woord ‘appel’. Hij eet hem telkens op. Nu jij?'),
      m('Kleiner dan een tussendoortje', 'Eén korte les, vijf minuten en geen kruimel op tafel.'),
      m('De kuikens leerden een nieuw woord', 'Het was weer ‘piep’. Heb jij een beter woord?'),
      m('Gevonden: vijf minuten', 'Ze zaten verstopt tussen twee filmpjes. Geven we ze aan het Koerdisch?'),
    ],
    welcome: [
      m('Kom binnen, de thee is klaar', 'Je eerste les duurt ongeveer vijf minuten. De thee is dan nog warm.'),
      m('Zeg hallo tegen een heel dorp', 'Eén korte les geeft je je eerste Koerdische woorden. Je kunt ze meteen gebruiken.'),
      m('Hevalo hield een plekje voor je vrij', 'Korte lessen van een paar minuten, wanneer het jou vandaag uitkomt. Een appel meebrengen mag.'),
    ],
    lastChance: [
      m('Er is vandaag nog tijd', 'Een korte oefening voor middernacht telt voor vandaag.'),
      m('De schapen zijn nog wakker', 'Voor middernacht past er nog een korte oefening in.'),
    ],
    stop: [
      m('De duif neemt rust', 'We sturen je geen herinneringen meer. Je plek en je tuin blijven bewaard. Kom terug wanneer je wilt.'),
    ],
    saved: [
      m('Je plek is bewaard', 'Je tuin en elk woord dat je leerde wachten op je, wanneer je ook terugkomt.'),
      m('Je stoel is nog warm', 'Hevalo is er even op gaan zitten. Je tuin en je woorden zijn er, wanneer je ook terugkomt.'),
    ],
  },
  sv: {
    streak: [
      (n) => m('Några minuter kurdiska?', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. En kort lektion eller övning räcker för i dag.`),
      (n) => m('När du vill', `Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}. Fem minuter kurdiska räcker för i dag.`),
      (n) => m('Dagens kurdiska', `${n} ${n === 1 ? 'dag' : 'dagar'} och fler på väg. En kort repetition räcker för i dag.`),
      (n) => m('Till och med tuppen övar', `Han kan bara ett ord. Du kan redan fler. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('Teet behöver fem minuter', `Det gör en lektion också. Vilket sammanträffande. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('Hevalo vaktar ditt äpple', `Han lovar att inte röra det före din lektion. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('En get åt upp vår långa påminnelse', `Så här är den korta: lite kurdiska i dag? Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('Överraska någon där hemma', `En ny mening i dag, ett höjt ögonbryn vid middagen. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('Knack, knack. Det är kurdiskan.', `Den vill bara ha fem minuter och har med sig egna ord. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
      (n) => m('Dina ord undrar', `Minns du dem än? De tror det. En kort repetition ger svaret. Din svit är ${n} ${n === 1 ? 'dag' : 'dagar'}.`),
    ],
    gentle: [
      m('Några minuter kurdiska?', 'En kort lektion eller övning räcker för i dag.'),
      m('När du vill', 'Fortsätt där du slutade. En kort lektion tar ungefär fem minuter.'),
      m('Duvan har en fråga', 'Har du fem minuter för lite kurdiska? Den väntar gärna på fönsterbrädan.'),
      m('Hevalo övar också', 'Han är fortfarande på ordet ”äpple”. Han äter upp det varje gång. Din tur?'),
      m('Mindre än ett mellanmål', 'En kort lektion, fem minuter och inte en enda smula.'),
      m('Kycklingarna lärde sig ett nytt ord', 'Det blev ”pip” igen. Har du ett bättre?'),
      m('Upphittat: fem minuter', 'De gömde sig mellan två videor. Ska vi ge dem till kurdiskan?'),
    ],
    welcome: [
      m('Kom in, teet är klart', 'Din första lektion tar ungefär fem minuter. Teet är fortfarande varmt efteråt.'),
      m('Säg hej till en hel by', 'En kort lektion ger dig dina första ord på kurdiska. Du kan använda dem direkt.'),
      m('Hevalo har sparat en plats åt dig', 'Korta lektioner på några minuter, när det passar dig i dag. Ta gärna med ett äpple.'),
    ],
    lastChance: [
      m('Det finns fortfarande tid i dag', 'En kort övning före midnatt räknas för i dag.'),
      m('Fåren är fortfarande vakna', 'En kort övning hinns med före midnatt.'),
    ],
    stop: [
      m('Duvan vilar sig', 'Vi slutar påminna dig. Din plats och din trädgård är sparade. Kom tillbaka när du vill.'),
    ],
    saved: [
      m('Din plats är sparad', 'Din trädgård och alla ord du har lärt dig finns här när du kommer tillbaka.'),
      m('Din stol är fortfarande varm', 'Hevalo satte sig på den för säkerhets skull. Din trädgård och dina ord finns här när du kommer tillbaka.'),
    ],
  },
};
