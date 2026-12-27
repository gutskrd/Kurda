import type { AppLocale } from './locales.js';
import { foldForSearch } from './shop-items.js';

/**
 * The descriptions of the items the shop ships with (api/content/cosmetics.json and the Kurdish tag, where they are
 * English), in every other interface language. Keyed by the English, since several items share one; an item an admin
 * adds or rewords has no entry and is shown as written.
 */
const DESCRIPTIONS: Record<string, Record<Exclude<AppLocale, 'en'>, string>> = {
  'The citadel of Hewlêr': {
    ku: 'Keleha Hewlêrê', ckb: 'قەڵای هەولێر', de: 'Die Zitadelle von Hewlêr', es: 'La ciudadela de Hewlêr',
    fr: 'La citadelle de Hewlêr', nl: 'De citadel van Hewlêr', sv: 'Citadellet i Hewlêr', tr: 'Hewlêr Kalesi', ar: 'قلعة هولير', fa: 'ارگ هولیر',
  },
  'The Delal bridge': {
    ku: 'Pira Delal', ckb: 'پردی دەلال', de: 'Die Delal-Brücke', es: 'El puente Delal',
    fr: 'Le pont Delal', nl: 'De Delalbrug', sv: 'Delalbron', tr: 'Delal Köprüsü', ar: 'جسر دلال', fa: 'پل دلال',
  },
  'Winter evening in Hewraman': {
    ku: 'Êvareke zivistanê li Hewramanê', ckb: 'ئێوارەیەکی زستان لە هەورامان', de: 'Winterabend in Hewraman', es: 'Noche de invierno en Hewraman',
    fr: 'Soir d’hiver à Hewraman', nl: 'Winteravond in Hewraman', sv: 'Vinterkväll i Hewraman', tr: 'Hewraman’da kış akşamı', ar: 'مساء شتوي في هورامان', fa: 'شب زمستانی در هورامان',
  },
  'Newroz torches in Akrê': {
    ku: 'Meşaleyên Newrozê li Akrê', ckb: 'مەشخەڵی نەورۆز لە ئاکرێ', de: 'Newroz-Fackeln in Akrê', es: 'Antorchas de Newroz en Akrê',
    fr: 'Torches de Newroz à Akrê', nl: 'Newroz-fakkels in Akrê', sv: 'Newrozfacklor i Akrê', tr: 'Akrê’de Newroz meşaleleri', ar: 'مشاعل نوروز في آكري', fa: 'مشعل‌های نوروز در آکری',
  },
  'The black tent': {
    ku: 'Konê reş', ckb: 'ڕەشماڵ', de: 'Das schwarze Zelt', es: 'La tienda negra',
    fr: 'La tente noire', nl: 'De zwarte tent', sv: 'Det svarta tältet', tr: 'Kara çadır', ar: 'الخيمة السوداء', fa: 'سیاه‌چادر',
  },
  'Narcissus meadow': {
    ku: 'Mêrga nêrgizan', ckb: 'مێرگی نێرگز', de: 'Narzissenwiese', es: 'Pradera de narcisos',
    fr: 'Pré de narcisses', nl: 'Narcissenweide', sv: 'Narcissäng', tr: 'Nergis çayırı', ar: 'مرج النرجس', fa: 'نرگس‌زار',
  },
  'Watermelons of Amed': {
    ku: 'Zebeşên Amedê', ckb: 'شووتیی ئامەد', de: 'Wassermelonen aus Amed', es: 'Sandías de Amed',
    fr: 'Pastèques d’Amed', nl: 'Watermeloenen uit Amed', sv: 'Vattenmeloner från Amed', tr: 'Amed karpuzları', ar: 'بطيخ آمد', fa: 'هندوانه‌های آمد',
  },
  'Sheep on the high pastures': {
    ku: 'Pez li zozanan', ckb: 'مەڕ لە کوێستان', de: 'Schafe auf den Hochweiden', es: 'Ovejas en los pastos de montaña',
    fr: 'Moutons sur les alpages', nl: 'Schapen op de bergweiden', sv: 'Får på sommarbetet', tr: 'Yaylada koyunlar', ar: 'أغنام في المراعي العالية', fa: 'گوسفندان در ییلاق',
  },
  'Olive groves of Efrîn': {
    ku: 'Zeytûnên Efrînê', ckb: 'باخەکانی زەیتوونی عەفرین', de: 'Olivenhaine von Efrîn', es: 'Olivares de Efrîn',
    fr: 'Oliveraies d’Efrîn', nl: 'Olijfgaarden van Efrîn', sv: 'Olivlundar i Efrîn', tr: 'Efrîn zeytinlikleri', ar: 'بساتين زيتون عفرين', fa: 'باغ‌های زیتون عفرین',
  },
  'Pomegranate orchard': {
    ku: 'Baxê hinaran', ckb: 'باخی هەنار', de: 'Granatapfelgarten', es: 'Huerto de granados',
    fr: 'Verger de grenadiers', nl: 'Granaatappelboomgaard', sv: 'Granatäppelträdgård', tr: 'Nar bahçesi', ar: 'بستان الرمان', fa: 'باغ انار',
  },
  'Night of the fireflies': {
    ku: 'Şeva gûstêrkan', ckb: 'شەوی گوڵەستێرەکان', de: 'Nacht der Glühwürmchen', es: 'Noche de luciérnagas',
    fr: 'Nuit des lucioles', nl: 'Nacht van de vuurvliegjes', sv: 'Eldflugornas natt', tr: 'Ateş böceklerinin gecesi', ar: 'ليلة اليراعات', fa: 'شب کرم‌های شب‌تاب',
  },
  'Cranes over the mountains': {
    ku: 'Quling li ser çiyayan', ckb: 'قوڵنگ بەسەر چیاکانەوە', de: 'Kraniche über den Bergen', es: 'Grullas sobre las montañas',
    fr: 'Grues au-dessus des montagnes', nl: 'Kraanvogels boven de bergen', sv: 'Tranor över bergen', tr: 'Dağların üstünde turnalar', ar: 'كراكي فوق الجبال', fa: 'درناها بر فراز کوه‌ها',
  },
  'Hevalo violet': {
    ku: 'Mora Hevalo', ckb: 'مۆری Hevalo', de: 'Hevalo-Violett', es: 'Violeta Hevalo',
    fr: 'Violet Hevalo', nl: 'Hevalo-violet', sv: 'Hevalo-violett', tr: 'Hevalo moru', ar: 'بنفسجي Hevalo', fa: 'بنفش Hevalo',
  },
  'Night on the high pastures': {
    ku: 'Şev li zozanan', ckb: 'شەو لە کوێستان', de: 'Nacht auf den Hochweiden', es: 'Noche en los pastos de montaña',
    fr: 'Nuit sur les alpages', nl: 'Nacht op de bergweiden', sv: 'Natt på sommarbetet', tr: 'Yaylada gece', ar: 'ليلة في المراعي العالية', fa: 'شب در ییلاق',
  },
  'Sky full of stars': {
    ku: 'Ezmanê tijî stêrk', ckb: 'ئاسمانێکی پڕ لە ئەستێرە', de: 'Himmel voller Sterne', es: 'Cielo lleno de estrellas',
    fr: 'Ciel plein d’étoiles', nl: 'Hemel vol sterren', sv: 'Himmel full av stjärnor', tr: 'Yıldızlarla dolu gökyüzü', ar: 'سماء مليئة بالنجوم', fa: 'آسمان پرستاره',
  },
  'Silver moon': {
    ku: 'Heyva zîvîn', ckb: 'مانگی زیوین', de: 'Silbermond', es: 'Luna de plata',
    fr: 'Lune d’argent', nl: 'Zilveren maan', sv: 'Silvermåne', tr: 'Gümüş ay', ar: 'قمر فضي', fa: 'ماه نقره‌ای',
  },
  'Snow on the mountains': {
    ku: 'Berf li çiyayan', ckb: 'بەفر لەسەر چیاکان', de: 'Schnee auf den Bergen', es: 'Nieve en las montañas',
    fr: 'Neige sur les montagnes', nl: 'Sneeuw op de bergen', sv: 'Snö på bergen', tr: 'Dağlarda kar', ar: 'ثلج على الجبال', fa: 'برف بر کوه‌ها',
  },
  'Blue lake': { ku: 'Gola şîn', ckb: 'دەریاچەی شین', de: 'Blauer See', es: 'Lago azul', fr: 'Lac bleu', nl: 'Blauw meer', sv: 'Blå sjö', tr: 'Mavi göl', ar: 'بحيرة زرقاء', fa: 'دریاچهٔ آبی' },
  'Northern lights': {
    ku: 'Ronahiya bakur', ckb: 'ڕووناکیی باکوور', de: 'Nordlicht', es: 'Aurora boreal',
    fr: 'Aurore boréale', nl: 'Noorderlicht', sv: 'Norrsken', tr: 'Kuzey ışıkları', ar: 'الشفق القطبي', fa: 'شفق قطبی',
  },
  'Under the Judas trees': {
    ku: 'Binê darên erxewanê', ckb: 'لە ژێر دارە ئەرخەوانەکان', de: 'Unter den Judasbäumen', es: 'Bajo los árboles de Judas',
    fr: 'Sous les arbres de Judée', nl: 'Onder de judasbomen', sv: 'Under judasträden', tr: 'Erguvanların altında', ar: 'تحت أشجار الأرجوان', fa: 'زیر درختان ارغوان',
  },
  'Daybreak': { ku: 'Berbang', ckb: 'بەرەبەیان', de: 'Morgengrauen', es: 'Amanecer', fr: 'Point du jour', nl: 'Dageraad', sv: 'Gryning', tr: 'Şafak', ar: 'الفجر', fa: 'سپیده‌دم' },
  'Rose mist': { ku: 'Mija gulan', ckb: 'تەمی گوڵان', de: 'Rosennebel', es: 'Niebla rosa', fr: 'Brume rose', nl: 'Rozenmist', sv: 'Rosendimma', tr: 'Gül sisi', ar: 'ضباب وردي', fa: 'مه گلگون' },
  'Golden evening': {
    ku: 'Êvara zêrîn', ckb: 'ئێوارەی زێڕین', de: 'Goldener Abend', es: 'Atardecer dorado',
    fr: 'Soir doré', nl: 'Gouden avond', sv: 'Gyllene kväll', tr: 'Altın akşam', ar: 'مساء ذهبي', fa: 'غروب طلایی',
  },
  'Newroz fire': {
    ku: 'Agirê Newrozê', ckb: 'ئاگری نەورۆز', de: 'Newroz-Feuer', es: 'Fuego de Newroz',
    fr: 'Feu de Newroz', nl: 'Newroz-vuur', sv: 'Newrozeld', tr: 'Newroz ateşi', ar: 'نار نوروز', fa: 'آتش نوروز',
  },
  'Red evening': {
    ku: 'Êvara sor', ckb: 'ئێوارەی سوور', de: 'Roter Abend', es: 'Atardecer rojo',
    fr: 'Soir rouge', nl: 'Rode avond', sv: 'Röd kväll', tr: 'Kızıl akşam', ar: 'مساء أحمر', fa: 'غروب سرخ',
  },
  'Red night': { ku: 'Şeva sor', ckb: 'شەوی سوور', de: 'Rote Nacht', es: 'Noche roja', fr: 'Nuit rouge', nl: 'Rode nacht', sv: 'Röd natt', tr: 'Kızıl gece', ar: 'ليلة حمراء', fa: 'شب سرخ' },
  'Tulip field': {
    ku: 'Zeviya laleyan', ckb: 'کێڵگەی لالە', de: 'Tulpenfeld', es: 'Campo de tulipanes',
    fr: 'Champ de tulipes', nl: 'Tulpenveld', sv: 'Tulpanfält', tr: 'Lale tarlası', ar: 'حقل توليب', fa: 'لاله‌زار',
  },
  'High pasture': { ku: 'Zozan', ckb: 'کوێستان', de: 'Hochweide', es: 'Pasto de montaña', fr: 'Alpage', nl: 'Bergweide', sv: 'Sommarbete', tr: 'Yayla', ar: 'مرعى جبلي', fa: 'ییلاق' },
  'Spring': { ku: 'Bihar', ckb: 'بەهار', de: 'Frühling', es: 'Primavera', fr: 'Printemps', nl: 'Lente', sv: 'Vår', tr: 'Bahar', ar: 'الربيع', fa: 'بهار' },
  'Forest at night': {
    ku: 'Daristan bi şev', ckb: 'دارستان لە شەودا', de: 'Wald bei Nacht', es: 'Bosque de noche',
    fr: 'Forêt la nuit', nl: 'Bos bij nacht', sv: 'Skog om natten', tr: 'Gece orman', ar: 'غابة في الليل', fa: 'جنگل در شب',
  },
  'Mist': { ku: 'Mij', ckb: 'تەم', de: 'Nebel', es: 'Niebla', fr: 'Brume', nl: 'Mist', sv: 'Dimma', tr: 'Sis', ar: 'ضباب', fa: 'مه' },
  'The colours of Newroz': {
    ku: 'Rengên Newrozê', ckb: 'ڕەنگەکانی نەورۆز', de: 'Die Farben von Newroz', es: 'Los colores de Newroz',
    fr: 'Les couleurs de Newroz', nl: 'De kleuren van Newroz', sv: 'Newroz färger', tr: 'Newroz’un renkleri', ar: 'ألوان نوروز', fa: 'رنگ‌های نوروز',
  },
  'Red kilim': {
    ku: 'Kilîma sor', ckb: 'بەڕەی سوور', de: 'Roter Kelim', es: 'Kilim rojo',
    fr: 'Kilim rouge', nl: 'Rode kelim', sv: 'Röd kelim', tr: 'Kırmızı kilim', ar: 'كليم أحمر', fa: 'گلیم قرمز',
  },
  'Purple kilim': {
    ku: 'Kilîma mor', ckb: 'بەڕەی مۆر', de: 'Lila Kelim', es: 'Kilim morado',
    fr: 'Kilim violet', nl: 'Paarse kelim', sv: 'Lila kelim', tr: 'Mor kilim', ar: 'كليم بنفسجي', fa: 'گلیم بنفش',
  },
  'Gold kilim': {
    ku: 'Kilîma zer', ckb: 'بەڕەی زێڕین', de: 'Goldener Kelim', es: 'Kilim dorado',
    fr: 'Kilim doré', nl: 'Gouden kelim', sv: 'Guldkelim', tr: 'Altın kilim', ar: 'كليم ذهبي', fa: 'گلیم طلایی',
  },
  'Green kilim': {
    ku: 'Kilîma kesk', ckb: 'بەڕەی سەوز', de: 'Grüner Kelim', es: 'Kilim verde',
    fr: 'Kilim vert', nl: 'Groene kelim', sv: 'Grön kelim', tr: 'Yeşil kilim', ar: 'كليم أخضر', fa: 'گلیم سبز',
  },
  'Blue kilim': {
    ku: 'Kilîma şîn', ckb: 'بەڕەی شین', de: 'Blauer Kelim', es: 'Kilim azul',
    fr: 'Kilim bleu', nl: 'Blauwe kelim', sv: 'Blå kelim', tr: 'Mavi kilim', ar: 'كليم أزرق', fa: 'گلیم آبی',
  },
  'Rose kilim': {
    ku: 'Kilîma gulan', ckb: 'بەڕەی گوڵان', de: 'Rosa Kelim', es: 'Kilim rosa',
    fr: 'Kilim rose', nl: 'Roze kelim', sv: 'Rosa kelim', tr: 'Pembe kilim', ar: 'كليم وردي', fa: 'گلیم صورتی',
  },
  'Night kilim': {
    ku: 'Kilîma şevê', ckb: 'بەڕەی شەو', de: 'Nacht-Kelim', es: 'Kilim nocturno',
    fr: 'Kilim de nuit', nl: 'Nachtkelim', sv: 'Nattkelim', tr: 'Gece kilimi', ar: 'كليم ليلي', fa: 'گلیم شب',
  },
  'Pomegranate': { ku: 'Hinar', ckb: 'هەنار', de: 'Granatapfel', es: 'Granada', fr: 'Grenade', nl: 'Granaatappel', sv: 'Granatäpple', tr: 'Nar', ar: 'رمان', fa: 'انار' },
  'Sun': { ku: 'Roj', ckb: 'خۆر', de: 'Sonne', es: 'Sol', fr: 'Soleil', nl: 'Zon', sv: 'Sol', tr: 'Güneş', ar: 'شمس', fa: 'خورشید' },
  'Mountain': { ku: 'Çiya', ckb: 'چیا', de: 'Berg', es: 'Montaña', fr: 'Montagne', nl: 'Berg', sv: 'Berg', tr: 'Dağ', ar: 'جبل', fa: 'کوه' },
  'Tulip': { ku: 'Lale', ckb: 'لالە', de: 'Tulpe', es: 'Tulipán', fr: 'Tulipe', nl: 'Tulp', sv: 'Tulpan', tr: 'Lale', ar: 'توليب', fa: 'لاله' },
  'Purple tulip': {
    ku: 'Laleya mor', ckb: 'لالەی مۆر', de: 'Lila Tulpe', es: 'Tulipán morado',
    fr: 'Tulipe violette', nl: 'Paarse tulp', sv: 'Lila tulpan', tr: 'Mor lale', ar: 'توليب بنفسجي', fa: 'لالهٔ بنفش',
  },
  'Deer': { ku: 'Ask', ckb: 'ئاسک', de: 'Hirsch', es: 'Ciervo', fr: 'Cerf', nl: 'Hert', sv: 'Hjort', tr: 'Geyik', ar: 'غزال', fa: 'گوزن' },
  'Sun seal': {
    ku: 'Mohra Rojê', ckb: 'مۆری خۆر', de: 'Sonnensiegel', es: 'Sello del sol',
    fr: 'Sceau du soleil', nl: 'Zonnezegel', sv: 'Solsigill', tr: 'Güneş mührü', ar: 'ختم الشمس', fa: 'مُهر خورشید',
  },
  'Tea glass': {
    ku: 'Piyana çayê', ckb: 'پیاڵەی چا', de: 'Teeglas', es: 'Vaso de té',
    fr: 'Verre à thé', nl: 'Theeglas', sv: 'Teglas', tr: 'Çay bardağı', ar: 'كأس شاي', fa: 'استکان چای',
  },
  'Saz': { ku: 'Saz', ckb: 'ساز', de: 'Saz', es: 'Saz', fr: 'Saz', nl: 'Saz', sv: 'Saz', tr: 'Saz', ar: 'ساز', fa: 'ساز' },
  'Tembûr': { ku: 'Tembûr', ckb: 'تەمبوور', de: 'Tembûr', es: 'Tembûr', fr: 'Tembûr', nl: 'Tembûr', sv: 'Tembûr', tr: 'Tembûr', ar: 'طنبور', fa: 'تنبور' },
  'Dove': { ku: 'Kevok', ckb: 'کۆتر', de: 'Taube', es: 'Paloma', fr: 'Colombe', nl: 'Duif', sv: 'Duva', tr: 'Güvercin', ar: 'حمامة', fa: 'کبوتر' },
  'Wheat': { ku: 'Genim', ckb: 'گەنم', de: 'Weizen', es: 'Trigo', fr: 'Blé', nl: 'Tarwe', sv: 'Vete', tr: 'Buğday', ar: 'قمح', fa: 'گندم' },
  'Kilim diamond': {
    ku: 'Neqşê kilîmê', ckb: 'نەخشی بەڕە', de: 'Kelim-Raute', es: 'Rombo de kilim',
    fr: 'Losange de kilim', nl: 'Kelimruit', sv: 'Kelimromb', tr: 'Kilim motifi', ar: 'معيّن الكليم', fa: 'لوزی گلیم',
  },
  'Newroz flame': {
    ku: 'Pêta Newrozê', ckb: 'گڕی نەورۆز', de: 'Newroz-Flamme', es: 'Llama de Newroz',
    fr: 'Flamme de Newroz', nl: 'Newroz-vlam', sv: 'Newrozlåga', tr: 'Newroz alevi', ar: 'شعلة نوروز', fa: 'شعلهٔ نوروز',
  },
  'Full moon': {
    ku: 'Heyva çardehê', ckb: 'مانگی چواردە', de: 'Vollmond', es: 'Luna llena',
    fr: 'Pleine lune', nl: 'Volle maan', sv: 'Fullmåne', tr: 'Dolunay', ar: 'البدر', fa: 'ماه شب چهارده',
  },
  'Strong rabbit': {
    ku: 'Kêroşka bihêz', ckb: 'کەروێشکی بەهێز', de: 'Starker Hase', es: 'Conejo forzudo',
    fr: 'Lapin costaud', nl: 'Sterk konijn', sv: 'Stark kanin', tr: 'Güçlü tavşan', ar: 'أرنب قوي', fa: 'خرگوش نیرومند',
  },
  'Fox knight': {
    ku: 'Rovîyê şûrdar', ckb: 'ڕێوی شمشێرباز', de: 'Fuchsritter', es: 'Zorro caballero',
    fr: 'Renard chevalier', nl: 'Vossenridder', sv: 'Rävriddare', tr: 'Şövalye tilki', ar: 'الثعلب الفارس', fa: 'روباه شوالیه',
  },
  'Cat in boots': {
    ku: 'Pisîka bi çizme', ckb: 'پشیلەی چەکمەدار', de: 'Katze mit Stiefeln', es: 'Gato con botas',
    fr: 'Chat botté', nl: 'Kat met laarzen', sv: 'Katt i stövlar', tr: 'Çizmeli kedi', ar: 'قطة بالجزمة', fa: 'گربهٔ چکمه‌پوش',
  },
  'Kitten with a bow': {
    ku: 'Pisîka bi qurdele', ckb: 'بەچکە پشیلەی قوردێلەدار', de: 'Kätzchen mit Schleife', es: 'Gatito con lazo',
    fr: 'Chaton au ruban', nl: 'Kitten met strik', sv: 'Kattunge med rosett', tr: 'Fiyonklu yavru kedi', ar: 'قطيطة بشريطة', fa: 'بچه‌گربهٔ پاپیونی',
  },
  'Duck': { ku: 'Werdek', ckb: 'مراوی', de: 'Ente', es: 'Pato', fr: 'Canard', nl: 'Eend', sv: 'Anka', tr: 'Ördek', ar: 'بطة', fa: 'اردک' },
  'Bear': { ku: 'Hirç', ckb: 'ورچ', de: 'Bär', es: 'Oso', fr: 'Ours', nl: 'Beer', sv: 'Björn', tr: 'Ayı', ar: 'دب', fa: 'خرس' },
  'White bear': { ku: 'Hirça spî', ckb: 'ورچی سپی', de: 'Weißer Bär', es: 'Oso blanco', fr: 'Ours blanc', nl: 'Witte beer', sv: 'Vit björn', tr: 'Beyaz ayı', ar: 'دب أبيض', fa: 'خرس سفید' },
  'Cow': { ku: 'Çêlek', ckb: 'مانگا', de: 'Kuh', es: 'Vaca', fr: 'Vache', nl: 'Koe', sv: 'Ko', tr: 'İnek', ar: 'بقرة', fa: 'گاو' },
  'Hen': { ku: 'Mirîşk', ckb: 'مریشک', de: 'Henne', es: 'Gallina', fr: 'Poule', nl: 'Kip', sv: 'Höna', tr: 'Tavuk', ar: 'دجاجة', fa: 'مرغ' },
  'Kiwi': { ku: 'Kîwî', ckb: 'کیوی', de: 'Kiwi', es: 'Kiwi', fr: 'Kiwi', nl: 'Kiwi', sv: 'Kiwi', tr: 'Kivi', ar: 'طائر الكيوي', fa: 'کیوی (پرنده)' },
  'Tulip wreath': {
    ku: 'Xeleka laleyan', ckb: 'ئەڵقەی لالە', de: 'Tulpenkranz', es: 'Corona de tulipanes',
    fr: 'Couronne de tulipes', nl: 'Tulpenkrans', sv: 'Tulpankrans', tr: 'Lale çelengi', ar: 'إكليل توليب', fa: 'حلقهٔ گل لاله',
  },
  'Wheat wreath': {
    ku: 'Xeleka genim', ckb: 'ئەڵقەی گەنم', de: 'Weizenkranz', es: 'Corona de trigo',
    fr: 'Couronne de blé', nl: 'Tarwekrans', sv: 'Vetekrans', tr: 'Buğday çelengi', ar: 'إكليل قمح', fa: 'حلقهٔ گندم',
  },
  'Kilim band': {
    ku: 'Xeleka kilîmê', ckb: 'ئەڵقەی بەڕە', de: 'Kelimband', es: 'Banda de kilim',
    fr: 'Bande de kilim', nl: 'Kelimband', sv: 'Kelimband', tr: 'Kilim şeridi', ar: 'شريط كليم', fa: 'نوار گلیم',
  },
  'Sun rays': {
    ku: 'Tîrêjên rojê', ckb: 'تیشکی خۆر', de: 'Sonnenstrahlen', es: 'Rayos de sol',
    fr: 'Rayons de soleil', nl: 'Zonnestralen', sv: 'Solstrålar', tr: 'Güneş ışınları', ar: 'أشعة الشمس', fa: 'پرتوهای خورشید',
  },
  'Night sky': {
    ku: 'Ezmanê şevê', ckb: 'ئاسمانی شەو', de: 'Nachthimmel', es: 'Cielo nocturno',
    fr: 'Ciel nocturne', nl: 'Nachthemel', sv: 'Natthimmel', tr: 'Gece göğü', ar: 'سماء الليل', fa: 'آسمان شب',
  },
  'Spring vine': {
    ku: 'Mêwa biharê', ckb: 'مێوی بەهار', de: 'Frühlingsranke', es: 'Enredadera de primavera',
    fr: 'Vigne de printemps', nl: 'Lenterank', sv: 'Vårranka', tr: 'Bahar sarmaşığı', ar: 'كرمة الربيع', fa: 'پیچک بهاری',
  },
  'Rose wreath': {
    ku: 'Xeleka gulan', ckb: 'ئەڵقەی گوڵ', de: 'Kranz aus Rosen', es: 'Corona de rosas',
    fr: 'Couronne de roses', nl: 'Krans van rozen', sv: 'Krans av rosor', tr: 'Gül çelengi', ar: 'إكليل ورد', fa: 'حلقهٔ گل سرخ',
  },
  'Violet wreath': {
    ku: 'Xeleka binefşan', ckb: 'ئەڵقەی وەنەوشە', de: 'Veilchenkranz', es: 'Corona de violetas',
    fr: 'Couronne de violettes', nl: 'Viooltjeskrans', sv: 'Violkrans', tr: 'Menekşe çelengi', ar: 'إكليل بنفسج', fa: 'حلقهٔ گل بنفشه',
  },
  'Narcissus wreath': {
    ku: 'Xeleka nêrgizan', ckb: 'ئەڵقەی نێرگز', de: 'Narzissenkranz', es: 'Corona de narcisos',
    fr: 'Couronne de narcisses', nl: 'Narcissenkrans', sv: 'Narcisskrans', tr: 'Nergis çelengi', ar: 'إكليل نرجس', fa: 'حلقهٔ گل نرگس',
  },
  'Almond blossom': {
    ku: 'Kulîlka behîvê', ckb: 'گوڵی بادەم', de: 'Mandelblüte', es: 'Flor de almendro',
    fr: 'Fleur d’amandier', nl: 'Amandelbloesem', sv: 'Mandelblom', tr: 'Badem çiçeği', ar: 'زهر اللوز', fa: 'شکوفهٔ بادام',
  },
  'Fawn': { ku: 'Askek biçûk', ckb: 'بەچکە ئاسک', de: 'Rehkitz', es: 'Cervatillo', fr: 'Faon', nl: 'Reekalf', sv: 'Hjortkalv', tr: 'Geyik yavrusu', ar: 'ظبي صغير', fa: 'بچه‌گوزن' },
  'Sleeping fox': {
    ku: 'Roviyê razayî', ckb: 'ڕێوی نووستوو', de: 'Schlafender Fuchs', es: 'Zorro dormido',
    fr: 'Renard endormi', nl: 'Slapende vos', sv: 'Sovande räv', tr: 'Uyuyan tilki', ar: 'ثعلب نائم', fa: 'روباه خفته',
  },
  'Serpent': { ku: 'Mar', ckb: 'مار', de: 'Schlange', es: 'Serpiente', fr: 'Serpent', nl: 'Slang', sv: 'Orm', tr: 'Yılan', ar: 'أفعى', fa: 'مار' },
  'White wings': {
    ku: 'Baskên spî', ckb: 'باڵی سپی', de: 'Weiße Flügel', es: 'Alas blancas',
    fr: 'Ailes blanches', nl: 'Witte vleugels', sv: 'Vita vingar', tr: 'Beyaz kanatlar', ar: 'أجنحة بيضاء', fa: 'بال‌های سفید',
  },
  'Black wings': {
    ku: 'Baskên reş', ckb: 'باڵی ڕەش', de: 'Schwarze Flügel', es: 'Alas negras',
    fr: 'Ailes noires', nl: 'Zwarte vleugels', sv: 'Svarta vingar', tr: 'Siyah kanatlar', ar: 'أجنحة سوداء', fa: 'بال‌های سیاه',
  },
  'Ring of stars': {
    ku: 'Xeleka stêrkan', ckb: 'ئەڵقەی ئەستێرە', de: 'Sternenkranz', es: 'Anillo de estrellas',
    fr: 'Anneau d’étoiles', nl: 'Sterrenkring', sv: 'Stjärnkrans', tr: 'Yıldız halkası', ar: 'حلقة نجوم', fa: 'حلقهٔ ستاره‌ها',
  },
  'Clock face': {
    ku: 'Rûyê saetê', ckb: 'ڕووی کاتژمێر', de: 'Zifferblatt', es: 'Esfera de reloj',
    fr: 'Cadran d’horloge', nl: 'Wijzerplaat', sv: 'Urtavla', tr: 'Saat kadranı', ar: 'وجه ساعة', fa: 'صفحهٔ ساعت',
  },
  'Enchanted ring': {
    ku: 'Xeleka efsûnî', ckb: 'ئەڵقەی جادوویی', de: 'Verzauberter Ring', es: 'Anillo encantado',
    fr: 'Anneau enchanté', nl: 'Betoverde ring', sv: 'Förtrollad ring', tr: 'Büyülü halka', ar: 'حلقة مسحورة', fa: 'حلقهٔ جادویی',
  },
  'Black scrollwork': {
    ku: 'Neqşên reş', ckb: 'نەخشی ڕەش', de: 'Schwarzes Rankenwerk', es: 'Volutas negras',
    fr: 'Volutes noires', nl: 'Zwart krulwerk', sv: 'Svarta rankor', tr: 'Siyah kıvrım süsleri', ar: 'زخارف سوداء', fa: 'اسلیمی سیاه',
  },
  'Inlaid band': {
    ku: 'Xeleka neqşkirî', ckb: 'ئەڵقەی نەخشێنراو', de: 'Eingelegtes Band', es: 'Banda con incrustaciones',
    fr: 'Bande incrustée', nl: 'Ingelegde band', sv: 'Inlagt band', tr: 'Kakma şerit', ar: 'شريط مطعّم', fa: 'نوار خاتم‌کاری',
  },
  'Golden leaves': {
    ku: 'Pelên zêrîn', ckb: 'گەڵای زێڕین', de: 'Goldene Blätter', es: 'Hojas doradas',
    fr: 'Feuilles dorées', nl: 'Gouden bladeren', sv: 'Gyllene blad', tr: 'Altın yapraklar', ar: 'أوراق ذهبية', fa: 'برگ‌های طلایی',
  },
  'Crosshair': { ku: 'Nîşangeh', ckb: 'نیشانگر', de: 'Fadenkreuz', es: 'Mira', fr: 'Réticule', nl: 'Vizier', sv: 'Hårkors', tr: 'Nişangah', ar: 'شعيرات التصويب', fa: 'نشانهٔ هدف‌گیری' },
  'Instant photo': {
    ku: 'Wêneyê bilez', ckb: 'وێنەی دەستبەجێ', de: 'Sofortbild', es: 'Foto instantánea',
    fr: 'Photo instantanée', nl: 'Instantfoto', sv: 'Direktbild', tr: 'Anlık fotoğraf', ar: 'صورة فورية', fa: 'عکس فوری',
  },
  'Black thorns': {
    ku: 'Stiriyên reş', ckb: 'دڕکی ڕەش', de: 'Schwarze Dornen', es: 'Espinas negras',
    fr: 'Épines noires', nl: 'Zwarte doornen', sv: 'Svarta törnen', tr: 'Siyah dikenler', ar: 'أشواك سوداء', fa: 'خارهای سیاه',
  },
  'Silver thorns': {
    ku: 'Stiriyên zîvîn', ckb: 'دڕکی زیوین', de: 'Silberne Dornen', es: 'Espinas de plata',
    fr: 'Épines d’argent', nl: 'Zilveren doornen', sv: 'Silvertörnen', tr: 'Gümüş dikenler', ar: 'أشواك فضية', fa: 'خارهای نقره‌ای',
  },
  'Ring of thorns': {
    ku: 'Xeleka stiriyan', ckb: 'ئەڵقەی دڕک', de: 'Dornenkranz', es: 'Anillo de espinas',
    fr: 'Couronne d’épines', nl: 'Doornenkrans', sv: 'Törnekrans', tr: 'Diken halkası', ar: 'حلقة أشواك', fa: 'حلقهٔ خار',
  },
  'Smoke ring': {
    ku: 'Xeleka dûkelê', ckb: 'ئەڵقەی دووکەڵ', de: 'Rauchring', es: 'Anillo de humo',
    fr: 'Rond de fumée', nl: 'Rookring', sv: 'Rökring', tr: 'Duman halkası', ar: 'حلقة دخان', fa: 'حلقهٔ دود',
  },
  'A Kurdish identity tag for your profile.': {
    ku: 'Nîşaneke nasnameya kurdî ji bo profîla te.', ckb: 'تاگێکی ناسنامەی کوردی بۆ پرۆفایلەکەت.', de: 'Ein kurdisches Identitäts-Tag für dein Profil.', es: 'Una etiqueta de identidad kurda para tu perfil.',
    fr: 'Une étiquette d’identité kurde pour ton profil.', nl: 'Een Koerdische identiteitstag voor je profiel.', sv: 'En kurdisk identitetstagg för din profil.', tr: 'Profilin için bir Kürt kimliği etiketi.', ar: 'وسم هوية كردية لملفك الشخصي.', fa: 'یک برچسب هویت کردی برای پروفایلتان.',
  },
  'Eclipse': {
    ku: 'Rojgirtin', ckb: 'خۆرگیران', de: 'Sonnenfinsternis', es: 'Eclipse',
    fr: 'Éclipse', nl: 'Zonsverduistering', sv: 'Solförmörkelse', tr: 'Güneş tutulması', ar: 'كسوف', fa: 'خورشیدگرفتگی',
  },
  'Crown ring': {
    ku: 'Xeleka bi tac', ckb: 'ئەڵقەی تاج', de: 'Kronenring', es: 'Aro con corona',
    fr: 'Anneau couronné', nl: 'Kroonring', sv: 'Kronring', tr: 'Taçlı halka', ar: 'حلقة التاج', fa: 'حلقهٔ تاج',
  },
  'Royal velvet': {
    ku: 'Qedîfeya şahane', ckb: 'مەخمەری شاهانە', de: 'Königlicher Samt', es: 'Terciopelo real',
    fr: 'Velours royal', nl: 'Koninklijk fluweel', sv: 'Kunglig sammet', tr: 'Kraliyet kadifesi', ar: 'مخمل ملكي', fa: 'مخمل شاهانه',
  },
  'Member': { ku: 'Endam', ckb: 'ئەندام', de: 'Mitglied', es: 'Miembro', fr: 'Membre', nl: 'Lid', sv: 'Medlem', tr: 'Üye', ar: 'عضو', fa: 'عضو' },
  'Friend': { ku: 'Heval', ckb: 'هاوڕێ', de: 'Freund/Freundin', es: 'Amigo/amiga', fr: 'Ami/amie', nl: 'Vriend', sv: 'Vän', tr: 'Arkadaş', ar: 'صديق', fa: 'دوست' },
  'Learner': { ku: 'Xwendekar', ckb: 'فێرخواز', de: 'Lernende', es: 'Aprendiz', fr: 'Élève', nl: 'Leerling', sv: 'Elev', tr: 'Öğrenci', ar: 'متعلّم', fa: 'زبان‌آموز' },
  'Traveller': { ku: 'Rêwî', ckb: 'ڕێبوار', de: 'Reisende', es: 'Trotamundos', fr: 'Voyageur/voyageuse', nl: 'Reiziger', sv: 'Resenär', tr: 'Yolcu', ar: 'مسافر', fa: 'مسافر' },
  'Villager': { ku: 'Gundî', ckb: 'گوندنشین', de: 'Dorfkind', es: 'De pueblo', fr: 'Enfant du village', nl: 'Dorpeling', sv: 'Byabo', tr: 'Köylü', ar: 'قروي', fa: 'روستایی' },
  'Gardener': {
    ku: 'Baxçevan', ckb: 'باخەوان', de: 'Gärtner/Gärtnerin', es: 'Jardinero/jardinera',
    fr: 'Jardinier/jardinière', nl: 'Tuinier', sv: 'Trädgårdsmästare', tr: 'Bahçıvan', ar: 'بستاني', fa: 'باغبان',
  },
  'Kind-hearted': {
    ku: 'Dilovan', ckb: 'میهرەبان', de: 'Gutherzig', es: 'De buen corazón',
    fr: 'Au grand cœur', nl: 'Goedhartig', sv: 'Godhjärtad', tr: 'İyi kalpli', ar: 'طيّب القلب', fa: 'خوش‌قلب',
  },
  'Hospitable': {
    ku: 'Mêvanperwer', ckb: 'میواندۆست', de: 'Gastfreundlich', es: 'Hospitalario/hospitalaria',
    fr: 'Accueillant/accueillante', nl: 'Gastvrij', sv: 'Gästfri', tr: 'Misafirperver', ar: 'كريم الضيافة', fa: 'مهمان‌نواز',
  },
  'Highlander': {
    ku: 'Çiyayî', ckb: 'شاخاوی', de: 'Bergkind', es: 'De la montaña',
    fr: 'Enfant des montagnes', nl: 'Bergbewoner', sv: 'Bergsbo', tr: 'Dağlı', ar: 'جبلي', fa: 'کوه‌نشین',
  },
  'A new day': {
    ku: 'Wateya Newrozê', ckb: 'ڕۆژی نوێ', de: 'Ein neuer Tag', es: 'Un nuevo día',
    fr: 'Un jour nouveau', nl: 'Een nieuwe dag', sv: 'En ny dag', tr: 'Yeni bir gün', ar: 'يوم جديد', fa: 'روزی نو',
  },
  'Stargazer': {
    ku: 'Stêrknas', ckb: 'ئەستێرەناس', de: 'Astronom/Astronomin', es: 'Astrónomo/astrónoma',
    fr: 'Astronome', nl: 'Sterrenkijker', sv: 'Stjärnskådare', tr: 'Gökbilimci', ar: 'فلكي', fa: 'ستاره‌شناس',
  },
  'Singer of tales': { ku: 'Dengbêj', ckb: 'دەنگبێژ', de: 'Barde', es: 'Bardo', fr: 'Barde', nl: 'Bard', sv: 'Bard', tr: 'Ozan', ar: 'منشد الحكايات', fa: 'نقال آوازخوان' },
  'Poet': { ku: 'Helbestvan', ckb: 'شاعیر', de: 'Dichter/Dichterin', es: 'Poeta', fr: 'Poète', nl: 'Dichter', sv: 'Poet', tr: 'Şair', ar: 'شاعر', fa: 'شاعر' },
};

/** Whether a shipped description has its words in every language. */
export function hasShopDescription(english: string): boolean {
  return english in DESCRIPTIONS;
}

/**
 * An item's description as `locale` reads it: a shipped one in that language, anything else as stored. None where it
 * only repeats the item's name, as a Kurdish one often would.
 */
export function shopItemDescription(item: { name: string; description?: string | null }, locale: string): string | null {
  const stored = item.description?.trim();
  if (!stored) return null;
  const said = (DESCRIPTIONS[stored] as Partial<Record<string, string>> | undefined)?.[locale] ?? stored;
  return foldForSearch(said) === foldForSearch(item.name) ? null : said;
}
