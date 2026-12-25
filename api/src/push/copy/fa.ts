import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Persian, read right to left. Every line opens with a Persian word, so a phone sets it from the
 * right whatever name comes first. Persian verbs and pronouns never say whether someone is a man or a woman, and a
 * counted noun stays singular, so names and numbers fill their slots as they are.
 */
export const fa: PushLanguage = {
  lines: {
    groupRemoved: { title: 'از یک گروه حذف شدید', body: 'از گروه {group} حذف شدید. یکی از مدیران می‌تواند دوباره شما را اضافه کند.' },
    groupBannedDay: { title: 'ورودتان به یک گروه ممنوع شد', body: 'ورودتان به گروه {group} برای یک روز ممنوع شد.' },
    groupBannedWeek: { title: 'ورودتان به یک گروه ممنوع شد', body: 'ورودتان به گروه {group} برای یک هفته ممنوع شد.' },
    groupBannedForGood: { title: 'ورودتان به یک گروه ممنوع شد', body: 'ورودتان به گروه {group} برای همیشه ممنوع شد.' },
    groupRequestOne: { title: 'درخواست بازگشت', body: 'یک نفر خواسته است به گروه {group} برگردد.' },
    groupRequestMany: { title: 'درخواست‌های بازگشت', body: 'برای بازگشت به گروه {group}، {count} نفر درخواست داده‌اند.' },
    groupBack: { title: 'درخواست پذیرفته شد', body: 'به گروه {group} برگشتید.' },
    groupAddAgain: { title: 'درخواست پذیرفته شد', body: 'یکی از مدیران می‌تواند دوباره شما را به گروه {group} اضافه کند.' },
    groupDeclinedWait: { title: 'درخواست پذیرفته نشد', body: 'درخواست بازگشت شما به گروه {group} پذیرفته نشد. از {date} می‌توانید دوباره درخواست بدهید.' },
    groupDeclinedClosed: {
      title: 'درخواست پذیرفته نشد',
      body: 'درخواست بازگشت شما به گروه {group} پذیرفته نشد. مدیران این گروه دیگر از شما درخواستی نمی‌پذیرند.',
    },
    familyJoined: { title: 'یک نفر به گروه خانواده‌تان پیوست', body: 'حالا {name} هم در Hevalo عضو گروه خانوادهٔ شماست.' },
    familyAdded: {
      title: 'به یک گروه خانواده اضافه شدید',
      body: 'در Hevalo به گروه خانوادهٔ {owner} اضافه شدید. خانواده‌تان XP این هفتهٔ شما را می‌بیند. می‌توانید از تنظیمات، بخش خانواده، خارج شوید.',
    },
    familyEnded: { title: 'گروه خانواده‌تان بسته شد', body: 'گروه خانوادهٔ {owner} در Hevalo بسته شد.' },
    familyRemoved: { title: 'از یک گروه خانواده حذف شدید', body: 'از گروه خانوادهٔ {owner} در Hevalo حذف شدید.' },
    familyLeft: { title: 'یک نفر از گروه خانواده‌تان خارج شد', body: 'حالا {name} دیگر در Hevalo عضو گروه خانوادهٔ شما نیست.' },
    familyAsked: { title: 'یک خواهش از طرف {child}', body: 'چیزی که {child} می‌خواهد خریدنی است. از تنظیمات، بخش خانواده، جواب بدهید.' },
    familyThirteen: {
      title: 'حالا {child} ۱۳ ساله است',
      body: 'از این پس {child} می‌تواند حساب خودش را داشته باشد که با کنترل والدین به شما وصل است. از تنظیمات، بخش خانواده، آن را بسازید.',
    },
    familyPinLockedHour: {
      title: 'پین خانوادگی قفل شد',
      body: 'روی گوشی‌ای که در اختیار کودکتان است، بارها پین نادرست وارد شده و پین خانوادگی یک ساعت قفل است. می‌توانید از تنظیمات، بخش خانواده، پین جدیدی بگذارید.',
    },
    familyPinLockedHours: {
      title: 'پین خانوادگی قفل شد',
      body: 'روی گوشی‌ای که در اختیار کودکتان است، بارها پین نادرست وارد شده و پین خانوادگی {hours} ساعت قفل است. می‌توانید از تنظیمات، بخش خانواده، پین جدیدی بگذارید.',
    },
    parentalConnected: { title: 'کنترل والدین فعال شد', body: 'حساب {teen} به شما وصل شد. حالا می‌توانید یادگیری‌اش را ببینید و محدودیت‌هایش را تنظیم کنید.' },
    parentalParentAdded: { title: 'والد دیگری وصل شد', body: 'حساب {parent} به‌عنوان والد {teen} وصل شد. این والد می‌تواند تنظیمات را سخت‌گیرانه‌تر کند، ولی نه آسان‌تر.' },
    parentalEndedByTeen: { title: 'کنترل والدین پایان یافت', body: 'حساب {teen} دیگر به شما وصل نیست؛ خودش اتصال را قطع کرد.' },
    parentalEndedLeft: { title: 'کنترل والدین پایان یافت', body: 'همان‌طور که خواسته بودید، حسابتان دیگر زیر نظارت {parent} نیست.' },
    parentalEndedByParent: { title: 'کنترل والدین پایان یافت', body: 'نظارت {parent} بر حساب شما پایان یافت.' },
    parentalEndedAccount: { title: 'کنترل والدین پایان یافت', body: 'حساب {parent} دیگر نمی‌تواند بر حساب شما نظارت کند؛ برای همین کنترل والدین پایان یافت.' },
    parentalEndedAgeTeen: { title: 'کنترل والدین پایان یافت', body: 'حالا ۱۸ ساله‌اید؛ برای همین کنترل والدین پایان یافت.' },
    parentalEndedAgeParent: { title: 'کنترل والدین پایان یافت', body: 'حالا {teen} ۱۸ ساله است؛ برای همین کنترل والدین پایان یافت.' },
    parentalLeaveAsked: { title: 'درخواست پایان نظارت', body: 'درخواستی از {teen} برای پایان نظارت رسید. نظارت در {date} پایان می‌یابد.' },
    parentalLeaveKept: { title: 'اتصال برقرار می‌ماند', body: 'حساب {teen} به انتخاب خودش همچنان به شما وصل می‌ماند.' },
    parentalBirthTeen: { title: 'ماه تولدتان اصلاح شد', body: 'ماه تولد شما را {parent} به {month} اصلاح کرد. اگر درست نیست، به پشتیبانی بنویسید.' },
    parentalBirthParent: { title: 'ماه تولد اصلاح شد', body: 'ماه تولد {teen} را {parent} به {month} اصلاح کرد.' },
    parentalChangedTeen: { title: 'کنترل والدین شما تغییر کرد', body: 'تنظیمات شما را {parent} تغییر داد. برای دیدن آن‌ها بخش کنترل والدین را باز کنید.' },
    parentalChangedParent: { title: 'کنترل والدین تغییر کرد', body: 'تنظیمات {teen} را {parent} تغییر داد. برای دیدن آن‌ها بخش کنترل والدین را باز کنید.' },
    parentalZone: { title: 'منطقهٔ زمانی تغییر کرد', body: 'روز و ساعت خواب {teen} از این پس با منطقهٔ زمانی {zone} حساب می‌شود.' },
    leaguePromotion: { title: 'یک لیگ بالا رفتید', body: 'با XP هفتهٔ پیش یک لیگ بالا رفتید. آفرین!' },
    leagueTrophy: { title: 'یک هفتهٔ Pêla', body: 'هفتهٔ پیش یکی از سه نفر اول گروه Okyanûs شدید.' },
    badgeOne: { title: 'یک نشان تازه', body: 'امروز نشان {badge} را گرفتید.' },
    badgeSecret: { title: 'یک نشان تازه', body: 'امروز یک نشان پنهان پیدا کردید.' },
    badgeMany: { title: 'نشان‌های تازه', body: 'امروز {count} نشان گرفتید.' },
    messageGroupSticker: { title: '{group}', body: 'از طرف {name} یک استیکر رسید' },
    messageDirectSticker: { title: '{name}', body: 'برایتان استیکر فرستاد' },
    messageGroupGift: { title: '{group}', body: 'از طرف {name} یک هدیه رسید 🎁' },
    messageGroupGame: { title: '{group}', body: 'همه را {name} به بازی دعوت کرد 🎮' },
    messageDirectGift: { title: '{name}', body: 'برایتان هدیه فرستاد 🎁' },
    messageDirectGame: { title: '{name}', body: 'شما را به بازی دعوت کرد 🎮' },
    messageGroupHidden: { title: '{group}', body: 'پیامی از {name} رسید' },
    messageDirectHidden: { title: '{name}', body: 'برایتان پیام فرستاد' },
    gardenWatered: { title: 'کمک در باغچه‌تان', body: 'مهمان امروزتان، {name}، باغچه‌تان را آب داد.' },
    gardenWord: { title: 'مهمان باغچه‌تان', body: 'مهمان امروزتان، {name}، در باغچه‌تان حرف قشنگی برایتان گذاشت.' },
    togetherAsked: { title: 'یادگیری با هم', body: 'از طرف {name} دعوت شده‌اید که این هفته با هم یاد بگیرید.' },
    togetherBuilt: { title: 'با هم ساختید', body: 'چیزی که حلقهٔ شما می‌ساخت کامل شد و منتظر باغچهٔ شماست.' },
    togetherCheered: { title: 'یک تشویق برای شما', body: 'برای پیشرفتتان از طرف {name} تشویق شدید.' },
    plusTrialEnds: {
      title: 'هفتهٔ رایگانتان {date} تمام می‌شود',
      body: 'با Hevalo+ می‌مانید؟ لازم نیست کاری بکنید. نمی‌مانید؟ پیش از آن تاریخ در فروشگاه اپلیکیشن گوشی‌تان لغوش کنید تا پولی از شما کم نشود.',
    },
  },
  banReason: 'دلیل: «{reason}»',
  askBack: 'می‌توانید درخواست بازگشت بدهید.',
};
