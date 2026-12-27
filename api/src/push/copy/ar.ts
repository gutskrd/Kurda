import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Arabic, read right to left. Every line opens with an Arabic word, so a phone sets it from the
 * right whatever name comes first, and nothing said about another person depends on whether they are a man or a woman:
 * where a verb would, the sentence speaks of their account or turns passive. A count goes after a colon, so no noun has
 * to agree with it. Kurdish names stay as Kurdish writes them.
 */
export const ar: PushLanguage = {
  lines: {
    groupRemoved: { title: 'أُزلت من مجموعة', body: 'تمت إزالتك من {group}. يمكن لأحد المشرفين إضافتك مجددًا.' },
    groupBannedDay: { title: 'حُظرت من مجموعة', body: 'حُظرت من {group} لمدة يوم.' },
    groupBannedWeek: { title: 'حُظرت من مجموعة', body: 'حُظرت من {group} لمدة أسبوع.' },
    groupBannedForGood: { title: 'حُظرت من مجموعة', body: 'حُظرت من {group} نهائيًا.' },
    groupRequestOne: { title: 'طلبات العودة', body: 'طلب شخص العودة إلى {group}.' },
    groupRequestMany: { title: 'طلبات العودة', body: 'عدد من طلبوا العودة إلى {group}: {count}.' },
    groupBack: { title: 'قُبل الطلب', body: 'عدت إلى {group}.' },
    groupAddAgain: { title: 'قُبل الطلب', body: 'يمكن لأحد المشرفين إضافتك إلى {group} مجددًا.' },
    groupDeclinedWait: { title: 'لم يُقبل الطلب', body: 'لم يُقبل طلبك للعودة إلى {group}. يمكنك الطلب مجددًا في {date}.' },
    groupDeclinedClosed: { title: 'لم يُقبل الطلب', body: 'لم يُقبل طلبك للعودة إلى {group}. لا يقبل المشرفون طلبات منك لهذه المجموعة.' },
    familyJoined: { title: 'عضو جديد في عائلتك', body: 'لدى عائلتك في Hevalo عضو جديد: {name}.' },
    familyAdded: {
      title: 'أُضفت إلى عائلة',
      body: 'أُضفت إلى عائلة {owner} في Hevalo. ترى عائلتك نقاط XP التي جمعتها هذا الأسبوع. يمكنك المغادرة من الإعدادات › العائلة.',
    },
    familyEnded: { title: 'أُنهيت عائلتك', body: 'أُنهيت عائلة {owner} في Hevalo.' },
    familyRemoved: { title: 'أُخرجت من عائلة', body: 'أُخرجت من عائلة {owner} في Hevalo.' },
    familyLeft: { title: 'غادر أحدهم عائلتك', body: 'لم تعد عائلتك في Hevalo تضم {name}.' },
    familyAsked: { title: 'طلب جديد من {child}', body: 'لدى {child} طلب لشيء يُشترى. يمكنك الرد من الإعدادات › العائلة.' },
    familyThirteen: {
      title: 'عمر {child} الآن 13 عامًا',
      body: 'يمكن الآن أن يكون لدى {child} حساب خاص، مرتبط بك عبر الرقابة الأبوية. يمكنك إعداده من الإعدادات › العائلة.',
    },
    familyPinLockedHour: {
      title: 'رمز PIN العائلي مقفل',
      body: 'أُدخل رمز PIN العائلي خطأً مرات كثيرة على هاتف يعرض ملف طفلك، لذا قُفل لمدة ساعة. يمكنك اختيار رمز جديد من الإعدادات › العائلة.',
    },
    familyPinLockedHours: {
      title: 'رمز PIN العائلي مقفل',
      body: 'أُدخل رمز PIN العائلي خطأً مرات كثيرة على هاتف يعرض ملف طفلك، لذا قُفل لمدة {hours} ساعة. يمكنك اختيار رمز جديد من الإعدادات › العائلة.',
    },
    parentalConnected: {
      title: 'تم ربط الرقابة الأبوية',
      body: 'رُبط حسابك بحساب {teen} بصفتك وليّ أمر. يمكنك الآن رؤية التعلّم وضبط الحدود.',
    },
    parentalParentAdded: {
      title: 'ارتبط وليّ أمر آخر',
      body: 'رُبط الحساب {parent} بحساب {teen} بصفته وليّ أمر. يمكنه جعل الإعدادات أكثر صرامة، لا أكثر تساهلًا.',
    },
    parentalEndedByTeen: { title: 'انتهت الرقابة الأبوية', body: 'فُصل حسابك عن الرقابة الأبوية من حساب {teen}.' },
    parentalEndedLeft: { title: 'انتهت الرقابة الأبوية', body: 'انتهى إشراف {parent}، كما طلبت.' },
    parentalEndedByParent: { title: 'انتهت الرقابة الأبوية', body: 'توقّفت متابعة {parent} لحسابك.' },
    parentalEndedAccount: { title: 'انتهت الرقابة الأبوية', body: 'انتهت الرقابة الأبوية مع {parent}.' },
    parentalEndedAgeTeen: { title: 'انتهت الرقابة الأبوية', body: 'بلغت 18 عامًا، لذا انتهت الرقابة الأبوية.' },
    parentalEndedAgeParent: { title: 'انتهت الرقابة الأبوية', body: 'انتهت الرقابة الأبوية لأن عمر {teen} الآن 18 عامًا.' },
    parentalLeaveAsked: { title: 'طلب لإيقاف الإشراف', body: 'وصل من {teen} طلب بإيقاف الإشراف. ينتهي الإشراف في {date}.' },
    parentalLeaveKept: { title: 'يبقى الارتباط قائمًا', body: 'سُحب طلب {teen} لإيقاف الإشراف، فيبقى الارتباط قائمًا.' },
    parentalBirthTeen: {
      title: 'صُحّح شهر ميلادك',
      body: 'صحّح حساب {parent} شهر ميلادك إلى {month}. إن كان هذا خطأً، فاكتب إلينا.',
    },
    parentalBirthParent: { title: 'صُحّح شهر الميلاد', body: 'صحّح حساب {parent} شهر ميلاد {teen} إلى {month}.' },
    parentalChangedTeen: {
      title: 'تغيّرت الرقابة الأبوية',
      body: 'غيّر حساب {parent} إعداداتك. افتح الرقابة الأبوية لترى ما حُدّد الآن.',
    },
    parentalChangedParent: {
      title: 'تغيّرت الرقابة الأبوية',
      body: 'غيّر حساب {parent} إعدادات {teen}. افتح الرقابة الأبوية لترى ما حُدّد الآن.',
    },
    parentalZone: { title: 'تغيّرت المنطقة الزمنية', body: 'تغيّرت المنطقة الزمنية في حساب {teen} إلى {zone}.' },
    leaguePromotion: { title: 'صعدت إلى دوري أعلى', body: 'صعد بك الأسبوع الماضي إلى دوري أعلى. المنظر من هنا أجمل.' },
    leagueTrophy: { title: 'أسبوع Pêla', body: 'أنهيت الأسبوع الماضي ضمن الثلاثة الأوائل في مجموعة Okyanûs. حتى الأسماك تصفّق.' },
    badgeOne: { title: 'شارة جديدة', body: 'حصلت اليوم على {badge}. تليق بك.' },
    badgeSecret: { title: 'شارة جديدة', body: 'وجدت اليوم شارة سرية. كيف وجدتها؟' },
    badgeMany: { title: 'شارات جديدة', body: 'عدد الشارات التي حصلت عليها اليوم: {count}. قد تحتاج إلى رفّ أكبر.' },
    messageGroupSticker: { title: '{group}', body: 'ملصق من {name}' },
    messageDirectSticker: { title: '{name}', body: 'ملصق لك' },
    messageGroupGift: { title: '{group}', body: 'هدية من {name} 🎁' },
    messageGroupGame: { title: '{group}', body: 'دعوة من {name} للعب 🎮' },
    messageDirectGift: { title: '{name}', body: 'هدية لك 🎁' },
    messageDirectGame: { title: '{name}', body: 'دعوة لك للعب 🎮' },
    messageGroupHidden: { title: '{group}', body: 'رسالة من {name}' },
    messageDirectHidden: { title: '{name}', body: 'رسالة لك' },
    gardenWatered: { title: 'مساعدة في حديقتك', body: 'سُقيت حديقتك بمساعدة {name}. نباتاتك تقول شكرًا.' },
    gardenWord: { title: 'زيارة لحديقتك', body: 'كلمة طيبة في حديقتك من {name}. قرأتها الأزهار قبلك.' },
    togetherAsked: { title: 'تعلّموا معًا', body: '{name} يدعوك إلى التعلّم معًا هذا الأسبوع. معًا تصبح الكلمات أخفّ.' },
    togetherBuilt: { title: 'بنيتموه معًا', body: 'اكتمل ما كانت دائرتكم تبنيه، ولم تُصب أي إصبع بالمطرقة. وهو بانتظار حديقتك.' },
    togetherCheered: { title: 'تهنئة لك', body: 'هنّأك {name} على تقدّمك. سمعناه من هنا.' },
    mentionedPost: { title: 'إشارة إليك', body: 'إشارة إليك من {name} في منشور.' },
    mentionedComment: { title: 'إشارة إليك', body: 'إشارة إليك من {name} في تعليق.' },
    mentionedBio: { title: 'إشارة إليك', body: 'إشارة إليك من {name} في الملف الشخصي.' },
    usernameTicket: { title: 'تغيير مجاني لاسم المستخدم', body: 'هدية من فريق Hevalo. استخدمه متى شئت.' },
    plusTrialEnds: {
      title: 'ينتهي أسبوعك المجاني في {date}',
      body: 'ستبقى مع \u2068Hevalo+\u2069؟ لا داعي لفعل أي شيء. وإن لم تبقَ، فألغِه قبل ذلك من متجر التطبيقات في هاتفك ولن تدفع شيئًا.',
    },
  },
  banReason: 'السبب: «{reason}»',
  askBack: 'يمكنك طلب العودة.',
  months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
};
