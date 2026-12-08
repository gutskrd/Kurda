import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Soranî, read right to left. Every line opens with a Soranî word, so a phone sets it from the right
 * whatever name comes first, and no suffix is added to a filled-in name: a sentence that would need one is turned to
 * say it with لەلایەن or بە instead. Badges are named in Soranî as the apps name them.
 */
export const ckb: PushLanguage = {
  lines: {
    groupRemoved: { title: 'لە گرووپێک دەرکرایت', body: 'لە {group} دەرکرایت. بەڕێوەبەرێک دەتوانێت دووبارە زیادت بکات.' },
    groupBannedDay: { title: 'لە گرووپێک قەدەغە کرایت', body: 'بۆ ڕۆژێک لە {group} قەدەغە کرایت.' },
    groupBannedWeek: { title: 'لە گرووپێک قەدەغە کرایت', body: 'بۆ هەفتەیەک لە {group} قەدەغە کرایت.' },
    groupBannedForGood: { title: 'لە گرووپێک قەدەغە کرایت', body: 'بۆ هەمیشە لە {group} قەدەغە کرایت.' },
    groupRequestOne: { title: 'داواکارییەکانی گەڕانەوە', body: 'کەسێک داوای کرد بگەڕێتەوە بۆ {group}.' },
    groupRequestMany: { title: 'داواکارییەکانی گەڕانەوە', body: 'بۆ {group}، {count} کەس داوای گەڕانەوەیان کرد.' },
    groupBack: { title: 'داواکاری پەسەند کرا', body: 'گەڕایتەوە بۆ {group}.' },
    groupAddAgain: { title: 'داواکاری پەسەند کرا', body: 'بەڕێوەبەرێک دەتوانێت دووبارە زیادت بکات بۆ {group}.' },
    groupDeclinedWait: {
      title: 'داواکاری پەسەند نەکرا',
      body: 'داواکارییەکەت بۆ گەڕانەوە بۆ {group} پەسەند نەکرا. دەتوانیت لە {date} دووبارە داوا بکەیت.',
    },
    groupDeclinedClosed: {
      title: 'داواکاری پەسەند نەکرا',
      body: 'داواکارییەکەت بۆ گەڕانەوە بۆ {group} پەسەند نەکرا. بەڕێوەبەران چیتر بۆ ئەم گرووپە داواکاری لە تۆ وەرناگرن.',
    },
    familyJoined: { title: 'کەسێک هاتە ناو خێزانەکەت', body: 'لە Hevalo، {name} بوو بە ئەندامی خێزانەکەت.' },
    familyAdded: {
      title: 'زیاد کرایت بۆ خێزانێک',
      body: 'لەلایەن {owner} زیاد کرایت بۆ خێزانەکەی لە Hevalo. خێزانەکەت XPی ئەم هەفتەیەت دەبینێت. دەتوانیت لە ڕێکخستنەکان › خێزان دەربچیت.',
    },
    familyEnded: { title: 'خێزانەکەت کۆتایی هات', body: 'خێزانەکە لەلایەن {owner} کۆتایی پێهێنرا.' },
    familyRemoved: { title: 'لە خێزانێک دەرکرایت', body: 'لەلایەن {owner} لە خێزانەکەی دەرکرایت.' },
    familyLeft: { title: 'کەسێک لە خێزانەکەت دەرچوو', body: 'لە Hevalo، {name} لە خێزانەکەت دەرچوو.' },
    familyAsked: {
      title: 'داوایەکی نوێ لەلایەن {child}',
      body: 'منداڵەکەت، {child}، شتێکی دەوێت کە دەکڕدرێت. دەتوانیت لە ڕێکخستنەکان › خێزان وەڵام بدەیتەوە.',
    },
    familyThirteen: {
      title: 'ئێستا {child} 13 ساڵە',
      body: 'ئێستا {child} دەتوانێت هەژماری خۆی هەبێت، کە بە چاودێریی دایک و باوک بە تۆوە بەستراوە. دەتوانیت لە ڕێکخستنەکان › خێزان دروستی بکەیت.',
    },
    familyPinLockedHour: {
      title: 'داخرانی PIN-ی خێزان',
      body:
        'لەسەر تەلەفۆنێک کە لەسەر پرۆفایلی منداڵەکەت بوو، چەند جار PIN-ی خێزان بە هەڵە نووسرا، بۆیە بۆ ماوەی کاتژمێرێک داخرا. ' +
        'دەتوانیت لە ڕێکخستنەکان › خێزان PIN-ێکی نوێ هەڵبژێریت.',
    },
    familyPinLockedHours: {
      title: 'داخرانی PIN-ی خێزان',
      body:
        'لەسەر تەلەفۆنێک کە لەسەر پرۆفایلی منداڵەکەت بوو، چەند جار PIN-ی خێزان بە هەڵە نووسرا، بۆیە بۆ ماوەی {hours} کاتژمێر داخرا. ' +
        'دەتوانیت لە ڕێکخستنەکان › خێزان PIN-ێکی نوێ هەڵبژێریت.',
    },
    parentalConnected: {
      title: 'چاودێریی دایک و باوک بەسترا',
      body: 'لەلایەن {teen} وەک دایک یان باوک بەسترایتەوە. ئێستا دەتوانیت فێربوونی ببینیت و سنوورەکانی دابنێیت.',
    },
    parentalParentAdded: {
      title: 'دایک یان باوکێکی تر بەسترا',
      body: 'لە Hevalo، {parent} وەک دایک یان باوک بە {teen} بەسترایەوە. دەتوانێت ڕێکخستنەکان توندتر بکات، بەڵام نەرمتر نا.',
    },
    parentalEndedByTeen: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'لەلایەن {teen} لە چاودێریی دایک و باوک جیا کرایتەوە.' },
    parentalEndedLeft: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'چاودێریی {parent} کۆتایی هات، وەک خۆت داوات کردبوو.' },
    parentalEndedByParent: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'چاودێریی هەژمارەکەت لەلایەن {parent} ڕاگیرا.' },
    parentalEndedAccount: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'چاودێریی دایک و باوک لەگەڵ {parent} کۆتایی هات.' },
    parentalEndedAgeTeen: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'ئێستا 18 ساڵیت، بۆیە چاودێریی دایک و باوک کۆتایی هات.' },
    parentalEndedAgeParent: { title: 'چاودێریی دایک و باوک کۆتایی هات', body: 'چاودێریی دایک و باوک کۆتایی هات، چونکە {teen} ئێستا 18 ساڵە.' },
    parentalLeaveAsked: { title: 'داوای کۆتاییهێنانی چاودێری', body: 'لە Hevalo، {teen} داوای کرد چاودێری ڕابگیرێت. لە {date} کۆتایی دێت.' },
    parentalLeaveKept: { title: 'پەیوەندییەکە دەمێنێتەوە', body: 'لە Hevalo، {teen} بڕیاری دا بەستراوە بمێنێتەوە.' },
    parentalBirthTeen: {
      title: 'مانگی لەدایکبوونت ڕاستکرایەوە',
      body: 'مانگی لەدایکبوونت لەلایەن {parent} ڕاستکرایەوە بۆ {month}. ئەگەر ئەمە هەڵەیە، بۆمان بنووسە.',
    },
    parentalBirthParent: { title: 'مانگی لەدایکبوون ڕاستکرایەوە', body: 'مانگی لەدایکبوونی {teen} لەلایەن {parent} ڕاستکرایەوە بۆ {month}.' },
    parentalChangedTeen: {
      title: 'چاودێریی دایک و باوک گۆڕدرا',
      body: 'ڕێکخستنەکانت لەلایەن {parent} گۆڕدران. چاودێریی دایک و باوک بکەرەوە بۆ ئەوەی ببینیت ئێستا چی دانراوە.',
    },
    parentalChangedParent: {
      title: 'چاودێریی دایک و باوک گۆڕدرا',
      body: 'ڕێکخستنەکانی {teen} لەلایەن {parent} گۆڕدران. چاودێریی دایک و باوک بکەرەوە بۆ ئەوەی ببینیت ئێستا چی دانراوە.',
    },
    parentalZone: { title: 'ناوچەی کات گۆڕدرا', body: 'ناوچەی کاتی {teen} گۆڕا بۆ {zone}.' },
    leaguePromotion: { title: 'بۆ لیگێکی بەرزتر سەرکەوتیت', body: 'هەفتەی ڕابردوو بۆ لیگێکی بەرزتر بردیتی. دەستخۆش.' },
    leagueTrophy: { title: 'هەفتەیەکی شەپۆل', body: 'هەفتەی ڕابردوو لە سێ یەکەمی گرووپی ئۆقیانووسەکەت بوویت.' },
    badgeOne: { title: 'نیشانەیەکی نوێ', body: 'ئەمڕۆ نیشانەی {badge} بەدەستت هێنا.' },
    badgeSecret: { title: 'نیشانەیەکی نوێ', body: 'ئەمڕۆ نیشانەیەکی نهێنیت دۆزییەوە.' },
    badgeMany: { title: 'نیشانەی نوێ', body: 'ئەمڕۆ {count} نیشانەت بەدەست هێنا.' },
    messageGroupGift: { title: '{group}', body: '{name} دیارییەکی نارد 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} هەمووتانی بۆ یاری بانگهێشت کرد 🎮' },
    messageDirectGift: { title: '{name}', body: 'دیارییەکی بۆ ناردیت 🎁' },
    messageDirectGame: { title: '{name}', body: 'بانگهێشتی کردیت بۆ یاری 🎮' },
  },
  banReason: 'هۆکار: «{reason}»',
  askBack: 'دەتوانیت داوای گەڕانەوە بکەیت.',
  months: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'],
  // the badges anyone can still earn and see named, as the apps' Soranî catalogues write them
  badges: {
    ders: 'وانە',
    'peyven-min': 'وشەکانم',
    bekemasi: 'بێکەموکوڕی',
    dubare: 'دووبارە',
    cirokbej: 'چیرۆکبێژ',
    rewi: 'ڕێبوار',
    ferheng: 'فەرهەنگ',
    zengil: 'زەنگ',
    penus: 'پێنووس',
    belur: 'بلوور',
    gencine: 'گەنجینە',
    agir: 'ئاگر',
    hefte: 'هەفتە',
    roj: 'ڕۆژ',
    vegera: 'گەڕانەوە',
    pela: 'شەپۆل',
    cay: 'چا',
    'gula-hefte': 'گوڵی هەفتە',
    'heyva-cardehe': 'مانگی چواردە',
    peyvzan: 'وشەزان',
    helbestvan: 'هۆنەر',
    bilez: 'خێرا',
    rastnivis: 'ڕاستنووس',
    guhdar: 'گوێگر',
    hemereng: 'هەمەڕەنگ',
    mamik: 'مەتەڵ',
    bilbil: 'بولبول',
    elmas: 'ئەڵماس',
    heval: 'هاوڕێ',
    diyari: 'دیاری',
    mevandar: 'میواندار',
    name: 'نامە',
    dilgerm: 'دڵگەرم',
    newroz: 'ئاگری نەورۆز',
    'roja-ziman': 'ڕۆژی زمانی کوردی',
    'zimane-dayike': 'زمانی دایک',
    sersal: 'سەری ساڵ',
    yelda: 'شەوی یەلدا',
    zivistan: 'زستان',
    bihar: 'بەهار',
    havin: 'هاوین',
    payiz: 'پاییز',
    mehane: 'مانگانە',
  },
};
