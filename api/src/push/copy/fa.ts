import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Persian, read right to left. Every line opens with a Persian word, so a phone sets it from the
 * right whatever name comes first. Persian verbs and pronouns never say whether someone is a man or a woman, and a
 * counted noun stays singular, so names and numbers fill their slots as they are.
 */
export const fa: PushLanguage = {
  lines: {
    groupRemoved: { title: 'از گروهی حذف شدید', body: 'از گروه {group} حذف شدید. یکی از مدیران می‌تواند دوباره شما را اضافه کند.' },
    groupBannedDay: { title: 'از گروهی محروم شدید', body: 'برای یک روز از گروه {group} محروم شدید.' },
    groupBannedWeek: { title: 'از گروهی محروم شدید', body: 'برای یک هفته از گروه {group} محروم شدید.' },
    groupBannedForGood: { title: 'از گروهی محروم شدید', body: 'برای همیشه از گروه {group} محروم شدید.' },
    groupRequestOne: { title: 'درخواست بازگشت', body: 'یک نفر خواسته است به گروه {group} برگردد.' },
    groupRequestMany: { title: 'درخواست‌های بازگشت', body: 'برای بازگشت به گروه {group} {count} نفر درخواست داده‌اند.' },
    groupBack: { title: 'درخواست پذیرفته شد', body: 'به گروه {group} برگشتید.' },
    groupAddAgain: { title: 'درخواست پذیرفته شد', body: 'یکی از مدیران می‌تواند دوباره شما را به گروه {group} اضافه کند.' },
    groupDeclinedWait: { title: 'درخواست پذیرفته نشد', body: 'درخواست بازگشت شما به گروه {group} پذیرفته نشد. از {date} می‌توانید دوباره درخواست بدهید.' },
    groupDeclinedClosed: {
      title: 'درخواست پذیرفته نشد',
      body: 'درخواست بازگشت شما به گروه {group} پذیرفته نشد. مدیران دیگر برای این گروه درخواستی از شما نمی‌پذیرند.',
    },
    familyJoined: { title: 'یک نفر به خانواده‌تان پیوست', body: 'حالا {name} هم در Hevalo عضو خانوادهٔ شماست.' },
    familyAdded: {
      title: 'به یک خانواده اضافه شدید',
      body: 'در Hevalo به خانوادهٔ {owner} اضافه شدید. خانواده‌تان XP این هفتهٔ شما را می‌بیند. می‌توانید از تنظیمات، بخش خانواده، خارج شوید.',
    },
    familyEnded: { title: 'خانواده‌تان بسته شد', body: 'خانوادهٔ {owner} در Hevalo بسته شد.' },
    familyRemoved: { title: 'از یک خانواده حذف شدید', body: 'از خانوادهٔ {owner} در Hevalo حذف شدید.' },
    familyLeft: { title: 'یک نفر از خانواده‌تان رفت', body: 'دیگر {name} در Hevalo عضو خانوادهٔ شما نیست.' },
    familyAsked: { title: 'یک خواهش از طرف {child}', body: 'چیزی که {child} می‌خواهد خریدنی است. از تنظیمات، بخش خانواده، جواب بدهید.' },
    familyThirteen: {
      title: 'حالا {child} ۱۳ ساله است',
      body: 'از این پس {child} می‌تواند حساب خودش را داشته باشد که با کنترل والدین به شما وصل است. از تنظیمات، بخش خانواده، آن را بسازید.',
    },
    familyPinLockedHour: {
      title: 'پین خانوادگی قفل شد',
      body: 'روی گوشی‌ای که در اختیار کودکتان است، بارها پین نادرست وارد شده و پین خانوادگی یک ساعت قفل است. می‌توانید از تنظیمات، بخش خانواده، پین تازه‌ای بگذارید.',
    },
    familyPinLockedHours: {
      title: 'پین خانوادگی قفل شد',
      body: 'روی گوشی‌ای که در اختیار کودکتان است، بارها پین نادرست وارد شده و پین خانوادگی {hours} ساعت قفل است. می‌توانید از تنظیمات، بخش خانواده، پین تازه‌ای بگذارید.',
    },
    parentalConnected: { title: 'کنترل والدین وصل شد', body: 'حساب {teen} به شما وصل شد. حالا می‌توانید یادگیری‌اش را ببینید و محدودیت‌هایش را تنظیم کنید.' },
    parentalParentAdded: { title: 'والد دیگری وصل شد', body: 'حساب {parent} به‌عنوان والد {teen} وصل شد. این والد می‌تواند تنظیمات را سخت‌گیرانه‌تر کند، ولی نه آسان‌تر.' },
    parentalEndedByTeen: { title: 'کنترل والدین پایان یافت', body: 'ارتباط شما با کنترل والدین از سوی {teen} قطع شد.' },
    parentalEndedLeft: { title: 'کنترل والدین پایان یافت', body: 'همان‌طور که خواسته بودید، حسابتان دیگر زیر نظارت {parent} نیست.' },
    parentalEndedByParent: { title: 'کنترل والدین پایان یافت', body: 'نظارت {parent} بر حساب شما پایان یافت.' },
    parentalEndedAccount: { title: 'کنترل والدین پایان یافت', body: 'حساب {parent} دیگر نمی‌تواند بر حساب شما نظارت کند؛ برای همین کنترل والدین پایان یافت.' },
    parentalEndedAgeTeen: { title: 'کنترل والدین پایان یافت', body: 'حالا ۱۸ ساله‌اید؛ برای همین کنترل والدین پایان یافت.' },
    parentalEndedAgeParent: { title: 'کنترل والدین پایان یافت', body: 'حالا {teen} ۱۸ ساله است؛ برای همین کنترل والدین پایان یافت.' },
    parentalLeaveAsked: { title: 'درخواست پایان نظارت', body: 'درخواستی از {teen} برای پایان نظارت رسید. نظارت در {date} پایان می‌یابد.' },
    parentalLeaveKept: { title: 'ارتباط سر جایش ماند', body: 'تصمیم {teen} این شد که همچنان وصل بماند.' },
    parentalBirthTeen: { title: 'ماه تولدتان اصلاح شد', body: 'ماه تولد شما از سوی {parent} به {month} اصلاح شد. اگر درست نیست، به پشتیبانی بنویسید.' },
    parentalBirthParent: { title: 'ماه تولد اصلاح شد', body: 'ماه تولد {teen} از سوی {parent} به {month} اصلاح شد.' },
    parentalChangedTeen: { title: 'کنترل والدین شما تغییر کرد', body: 'تنظیمات شما از سوی {parent} تغییر کرد. برای دیدنش بخش کنترل والدین را باز کنید.' },
    parentalChangedParent: { title: 'کنترل والدین تغییر کرد', body: 'تنظیمات {teen} از سوی {parent} تغییر کرد. برای دیدنش بخش کنترل والدین را باز کنید.' },
    parentalZone: { title: 'منطقهٔ زمانی تغییر کرد', body: 'روز و ساعت خواب {teen} از این پس با منطقهٔ زمانی {zone} حساب می‌شود.' },
    leaguePromotion: { title: 'یک لیگ بالا رفتید', body: 'هفتهٔ گذشته شما را یک لیگ بالا برد. آفرین!' },
    leagueTrophy: { title: 'هفتهٔ Pêla', body: 'هفتهٔ گذشته در گروه Okyanûs میان سه نفر اول بودید.' },
    badgeOne: { title: 'یک نشان تازه', body: 'امروز نشان {badge} را گرفتید.' },
    badgeSecret: { title: 'یک نشان تازه', body: 'امروز یک نشان پنهان پیدا کردید.' },
    badgeMany: { title: 'نشان‌های تازه', body: 'امروز {count} نشان گرفتید.' },
    messageGroupGift: { title: '{group}', body: 'از طرف {name} یک هدیه رسید 🎁' },
    messageGroupGame: { title: '{group}', body: 'دعوت {name} از همه برای بازی 🎮' },
    messageDirectGift: { title: '{name}', body: 'برایتان هدیه فرستاد 🎁' },
    messageDirectGame: { title: '{name}', body: 'شما را به بازی دعوت کرد 🎮' },
    messageGroupHidden: { title: '{group}', body: 'پیامی از {name} رسید' },
    messageDirectHidden: { title: '{name}', body: 'برایتان پیام فرستاد' },
    gardenWatered: { title: 'کمک در باغچه‌تان', body: 'مهمان امروزتان، {name}، باغچه‌تان را آب داد.' },
    gardenWord: { title: 'مهمان باغچه‌تان', body: 'مهمان امروزتان، {name}، در باغچه‌تان حرف قشنگی برایتان گذاشت.' },
    togetherAsked: { title: 'یادگیری با هم', body: 'از طرف {name} دعوت شده‌اید که این هفته با هم یاد بگیرید.' },
    togetherReached: { title: 'با هم به هدف رسیدید', body: 'حلقهٔ شما به هدف این هفته رسید. گوهرهایتان منتظرند.' },
    togetherCheered: { title: 'یک تشویق برای شما', body: 'برای پیشرفتتان از طرف {name} تشویق شدید.' },
    plusTrialEnds: {
      title: 'هفتهٔ رایگانتان {date} تمام می‌شود',
      body: 'با \u2068Hevalo+\u2069 می‌مانید؟ کاری لازم نیست. نمی‌مانید؟ پیش از آن در فروشگاه اپلیکیشن گوشی‌تان لغوش کنید تا پولی نپردازید.',
    },
  },
  banReason: 'دلیل: «{reason}»',
  askBack: 'می‌توانید درخواست بازگشت بدهید.',
};
