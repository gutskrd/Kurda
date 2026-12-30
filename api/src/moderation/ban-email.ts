import type pg from 'pg';
import { reportCategoryInfo, type AppLocale, type BanContentChoice, type ReportCategory, type SanctionKind, type SanctionOrigin } from '@kurda/shared';
import { isPlaceholderAddress } from '../email/service.js';
import { emailMoment } from '../email/dates.js';
import { emailLocaleFor, type EmailLocale } from '../email/templates.js';
import { contentSentence, formatUtc } from './notices.js';
import type { BanMailer } from './sanctions-service.js';

/**
 * The emailed statement of reasons for a suspension or ban (templates `account-suspended` and `account-closed`): the
 * moderator's words, the rule, until when, what happens to what they shared, how it came about and how to ask for a
 * review, in the reader's language. The sanctions outbox sends each once (sanctions-service.ts `sendNoticeEmails`).
 */

/** The rules as each language's apps name them (mobile/src/i18n `report.category.*`); English uses the fuller policy label. */
const RULES: Record<Exclude<AppLocale, 'en'>, Readonly<Record<string, string>>> = {
  ku: {
    childSafety: 'Zarokek dikeve metirsiyê', selfHarm: 'Dibe ku yek xwe biêşîne', violence: 'Gefên tundiyê', sexual: 'Naveroka zayendî an tazî', hate: 'Kîn',
    privateInfo: 'Parvekirina agahiyên taybet', harassment: 'Zordarî an tengavkirin', spam: 'Xapandin an spam', copyright: 'Karê kesekî din kopî dike',
    impersonation: 'Xwe wek yekî din nîşan dide', other: 'Tiştekî din',
  },
  ckb: {
    childSafety: 'منداڵێک دەخرێتە مەترسییەوە', selfHarm: 'لەوانەیە کەسێک ئازاری خۆی بدات', violence: 'هەڕەشەی توندوتیژی', sexual: 'ناوەڕۆکی سێکسی یان ڕووت', hate: 'ڕق',
    privateInfo: 'بڵاوکردنەوەی زانیاری تایبەت', harassment: 'زۆرداری یان هەراسانکردن', spam: 'فێڵ یان سپام', copyright: 'کاری کەسێکی تر کۆپی دەکات',
    impersonation: 'خۆی وەک کەسێکی تر نیشان دەدات', other: 'شتێکی تر',
  },
  de: {
    childSafety: 'Ein Kind wird in Gefahr gebracht', selfHarm: 'Jemand könnte sich etwas antun', violence: 'Gewaltdrohungen', sexual: 'Sexuelle Inhalte oder Nacktheit', hate: 'Hass',
    privateInfo: 'Teilt private Informationen', harassment: 'Mobbing oder Belästigung', spam: 'Betrug oder Spam', copyright: 'Kopiert das Werk von jemand anderem',
    impersonation: 'Gibt sich als jemand anderes aus', other: 'Etwas anderes',
  },
  nl: {
    childSafety: 'Een kind wordt in gevaar gebracht', selfHarm: 'Iemand doet zichzelf misschien iets aan', violence: 'Dreiging met geweld', sexual: 'Seksuele inhoud of naaktheid', hate: 'Haat',
    privateInfo: 'Privégegevens delen', harassment: 'Pesten of intimidatie', spam: 'Oplichting of spam', copyright: 'Kopieert het werk van iemand anders',
    impersonation: 'Doet zich voor als iemand anders', other: 'Iets anders',
  },
  sv: {
    childSafety: 'Ett barn utsätts för fara', selfHarm: 'Någon kan göra sig själv illa', violence: 'Hot om våld', sexual: 'Sexuellt innehåll eller nakenhet', hate: 'Hat',
    privateInfo: 'Sprider privata uppgifter', harassment: 'Mobbning eller trakasserier', spam: 'Bluff eller skräppost', copyright: 'Kopierar någon annans verk',
    impersonation: 'Utger sig för att vara någon annan', other: 'Något annat',
  },
  fr: {
    childSafety: 'Un enfant est mis en danger', selfHarm: 'Quelqu’un pourrait se faire du mal', violence: 'Menaces de violence', sexual: 'Contenu sexuel ou nudité', hate: 'Haine',
    privateInfo: 'Partage d’informations privées', harassment: 'Harcèlement', spam: 'Arnaque ou spam', copyright: 'Copie le travail de quelqu’un d’autre',
    impersonation: 'Se fait passer pour quelqu’un', other: 'Autre chose',
  },
  es: {
    childSafety: 'Se pone en peligro a un menor', selfHarm: 'Alguien podría hacerse daño', violence: 'Amenazas de violencia', sexual: 'Contenido sexual o desnudos', hate: 'Odio',
    privateInfo: 'Compartir información privada', harassment: 'Acoso o intimidación', spam: 'Estafa o spam', copyright: 'Copia el trabajo de otra persona',
    impersonation: 'Se hace pasar por otra persona', other: 'Otra cosa',
  },
  tr: {
    childSafety: 'Bir çocuk tehlikeye atılıyor', selfHarm: 'Birisi kendine zarar verebilir', violence: 'Şiddet tehdidi', sexual: 'Cinsel veya çıplak içerik', hate: 'Nefret',
    privateInfo: 'Özel bilgi paylaşımı', harassment: 'Zorbalık veya taciz', spam: 'Dolandırıcılık veya spam', copyright: 'Başkasının eserini kopyalamak',
    impersonation: 'Kendini başkası gibi göstermek', other: 'Başka bir şey',
  },
  ar: {
    childSafety: 'طفل معرّض للخطر', selfHarm: 'قد يؤذي شخص نفسه', violence: 'تهديد بالعنف', sexual: 'محتوى جنسي أو عُري', hate: 'كراهية',
    privateInfo: 'مشاركة معلومات خاصة', harassment: 'تنمّر أو مضايقة', spam: 'احتيال أو رسائل مزعجة', copyright: 'ينسخ عمل شخص آخر',
    impersonation: 'انتحال شخصية', other: 'شيء آخر',
  },
  fa: {
    childSafety: 'کودکی در معرض خطر است', selfHarm: 'ممکن است کسی به خودش آسیب بزند', violence: 'تهدید به خشونت', sexual: 'محتوای جنسی یا برهنگی', hate: 'نفرت‌پراکنی',
    privateInfo: 'پخش اطلاعات خصوصی', harassment: 'قلدری یا آزار', spam: 'کلاهبرداری یا هرزنامه', copyright: 'کپی از کار کس دیگری',
    impersonation: 'جعل هویت', other: 'چیز دیگر',
  },
};

function ruleIn(policy: ReportCategory, locale: AppLocale): string {
  const info = reportCategoryInfo(policy);
  return locale === 'en' ? info.label : (RULES[locale][info.labelKey.replace(/^report\.category\./, '')] ?? info.label);
}

/** Until when, in UTC, which every reader reads alike; in English as the in-app notice says it. */
function untilIn(at: Date, locale: AppLocale): string {
  return locale === 'en' ? formatUtc(at) : emailMoment(at, locale);
}

/** What happens to what they shared, and to their private messages when those go too; English is the in-app notice's sentence. */
interface ContentWords {
  keep: string;
  hide: { suspension: string; ban: string };
  remove: string;
  messages: string;
}

const CONTENT: Record<Exclude<AppLocale, 'en'>, ContentWords> = {
  ku: {
    keep: 'Tiştên ku te parve kirine dimînin, wek yên tomareke ku ne berdest e tên nîşandan.',
    hide: {
      suspension: 'Şandî, şîrove, wêne û profîla te heta dawiya rawestandinê ji her kesî tên veşartin.',
      ban: 'Şandî, şîrove, wêne û profîla te ji her kesî tên veşartin.',
    },
    remove: 'Şandî, şîrove, wêne û profîla te hatin rakirin. Ew şeş mehan bi taybetî tên parastin, heke tu daxwaza nirxandinê bikî, paşê bi tevahî tên jêbirin.',
    messages: ' Peyamên te yên taybet jî wek rakirî tên nîşandan.',
  },
  ckb: {
    keep: 'ئەوەی بڵاوت کردووەتەوە دەمێنێتەوە، و وەک هی هەژمارێکی بەردەست نەبوو پیشان دەدرێت.',
    hide: {
      suspension: 'پۆست، لێدوان، وێنە و پرۆفایلەکەت تا کۆتایی ڕاگرتنەکە لە هەمووان شاردراونەتەوە.',
      ban: 'پۆست، لێدوان، وێنە و پرۆفایلەکەت لە هەمووان شاردراونەتەوە.',
    },
    remove: 'پۆست، لێدوان، وێنە و پرۆفایلەکەت لابران. بۆ ماوەی شەش مانگ بە تایبەتی دەپارێزرێن، بۆ ئەوەی ئەگەر داوای پێداچوونەوەت کرد، پاشان بە یەکجاری دەسڕدرێنەوە.',
    messages: ' نامە تایبەتەکانیشت وەک لابراو پیشان دەدرێن.',
  },
  de: {
    keep: 'Was du geteilt hast, bleibt sichtbar und wird als Inhalt eines nicht verfügbaren Kontos angezeigt.',
    hide: {
      suspension: 'Deine Beiträge, Kommentare, Bilder und dein Profil sind bis zum Ende der Sperre für alle verborgen.',
      ban: 'Deine Beiträge, Kommentare, Bilder und dein Profil sind für alle verborgen.',
    },
    remove:
      'Deine Beiträge, Kommentare, Bilder und dein Profil wurden entfernt. Sie werden sechs Monate lang vertraulich aufbewahrt, falls du eine Überprüfung beantragst, und danach endgültig gelöscht.',
    messages: ' Deine privaten Nachrichten werden ebenfalls als entfernt angezeigt.',
  },
  nl: {
    keep: 'Wat je hebt gedeeld, blijft staan en wordt getoond als afkomstig van een account dat niet beschikbaar is.',
    hide: {
      suspension: 'Je berichten, reacties, afbeeldingen en profiel zijn voor iedereen verborgen tot de schorsing afloopt.',
      ban: 'Je berichten, reacties, afbeeldingen en profiel zijn voor iedereen verborgen.',
    },
    remove:
      'Je berichten, reacties, afbeeldingen en profiel zijn verwijderd. Ze worden zes maanden vertrouwelijk bewaard voor het geval je om een herbeoordeling vraagt, en daarna definitief gewist.',
    messages: ' Je privéberichten worden ook als verwijderd getoond.',
  },
  sv: {
    keep: 'Det du har delat ligger kvar och visas som innehåll från ett konto som inte är tillgängligt.',
    hide: {
      suspension: 'Dina inlägg, kommentarer, bilder och din profil är dolda för alla tills avstängningen är slut.',
      ban: 'Dina inlägg, kommentarer, bilder och din profil är dolda för alla.',
    },
    remove: 'Dina inlägg, kommentarer, bilder och din profil har tagits bort. De förvaras konfidentiellt i sex månader ifall du begär en omprövning och raderas sedan för gott.',
    messages: ' Dina privata meddelanden visas också som borttagna.',
  },
  fr: {
    keep: 'Ce que tu as partagé reste en ligne, affiché comme venant d’un compte indisponible.',
    hide: {
      suspension: 'Tes publications, commentaires, images et ton profil sont masqués pour tout le monde jusqu’à la fin de la suspension.',
      ban: 'Tes publications, commentaires, images et ton profil sont masqués pour tout le monde.',
    },
    remove:
      'Tes publications, commentaires, images et ton profil ont été retirés. Ils sont conservés en privé pendant six mois au cas où tu demanderais un réexamen, puis supprimés définitivement.',
    messages: ' Tes messages privés apparaissent aussi comme retirés.',
  },
  es: {
    keep: 'Lo que has compartido sigue publicado y aparece como de una cuenta no disponible.',
    hide: {
      suspension: 'Tus publicaciones, comentarios, imágenes y tu perfil están ocultos para todo el mundo hasta que termine la suspensión.',
      ban: 'Tus publicaciones, comentarios, imágenes y tu perfil están ocultos para todo el mundo.',
    },
    remove:
      'Tus publicaciones, comentarios, imágenes y tu perfil se han retirado. Se guardan de forma privada durante seis meses por si pides una revisión, y después se eliminan definitivamente.',
    messages: ' Tus mensajes privados también aparecen como retirados.',
  },
  tr: {
    keep: 'Paylaştıkların yayında kalır ve kullanılamayan bir hesaba aitmiş gibi gösterilir.',
    hide: {
      suspension: 'Gönderilerin, yorumların, resimlerin ve profilin askı süresi bitene kadar herkesten gizlenir.',
      ban: 'Gönderilerin, yorumların, resimlerin ve profilin herkesten gizlenir.',
    },
    remove: 'Gönderilerin, yorumların, resimlerin ve profilin kaldırıldı. İnceleme istersen diye altı ay boyunca gizli olarak saklanır, sonra kalıcı olarak silinir.',
    messages: ' Özel mesajların da kaldırılmış olarak görünür.',
  },
  ar: {
    keep: 'يبقى ما شاركته منشورًا، ويظهر كأنه من حساب غير متاح.',
    hide: {
      suspension: 'منشوراتك وتعليقاتك وصورك وملفك الشخصي مخفية عن الجميع حتى انتهاء التعليق.',
      ban: 'منشوراتك وتعليقاتك وصورك وملفك الشخصي مخفية عن الجميع.',
    },
    remove: 'أُزيلت منشوراتك وتعليقاتك وصورك وملفك الشخصي. ونحتفظ بها بشكل خاص مدة ستة أشهر تحسّبًا لطلبك المراجعة، ثم تُحذف نهائيًا.',
    messages: ' وتظهر رسائلك الخاصة أيضًا على أنها أُزيلت.',
  },
  fa: {
    keep: 'آنچه منتشر کرده‌اید سر جایش می‌ماند و از طرف حسابی نشان داده می‌شود که در دسترس نیست.',
    hide: {
      suspension: 'پست‌ها، نظرها، عکس‌ها و پروفایلتان تا پایان تعلیق از همه پنهان است.',
      ban: 'پست‌ها، نظرها، عکس‌ها و پروفایلتان از همه پنهان است.',
    },
    remove: 'پست‌ها، نظرها، عکس‌ها و پروفایلتان برداشته شده است. شش ماه به‌صورت خصوصی نگهشان می‌داریم تا اگر درخواست بازبینی دادید در دسترس باشند، و بعد برای همیشه حذف می‌شوند.',
    messages: ' پیام‌های خصوصی‌تان هم حذف‌شده نشان داده می‌شود.',
  },
};

function contentIn(kind: SanctionKind, content: { choice: BanContentChoice; includeMessages: boolean }, locale: AppLocale): string {
  if (locale === 'en') return contentSentence(kind, content) ?? '';
  const words = CONTENT[locale];
  const shared = content.choice === 'keep' ? words.keep : content.choice === 'remove' ? words.remove : kind === 'suspension' ? words.hide.suspension : words.hide.ban;
  return shared + (content.includeMessages && content.choice !== 'keep' ? words.messages : '');
}

/** How it came about, and whether a person has looked: [reviewed, not reviewed yet]. */
const REVIEW: Record<AppLocale, Record<SanctionOrigin, readonly [string, string]>> = {
  en: {
    report: ['This came from a report by another member, and a person reviewed it.', 'This came from a report by another member. No person has reviewed it yet.'],
    automatic: ['This came from our automatic checks, and a person reviewed it.', 'This came from our automatic checks. No person has reviewed it yet.'],
    moderator: ['This came from a Hevalo moderator, and a person reviewed it.', 'This came from a Hevalo moderator. No person has reviewed it yet.'],
  },
  ku: {
    report: ['Ev ji raporeke endamekî din hat, û kesekî lê nêrî.', 'Ev ji raporeke endamekî din hat. Hîn tu kesî lê nenêriye.'],
    automatic: ['Ev ji kontrolên me yên otomatîk hat, û kesekî lê nêrî.', 'Ev ji kontrolên me yên otomatîk hat. Hîn tu kesî lê nenêriye.'],
    moderator: ['Ev ji moderatorekî Hevalo hat, û kesekî lê nêrî.', 'Ev ji moderatorekî Hevalo hat. Hîn tu kesî lê nenêriye.'],
  },
  ckb: {
    report: ['ئەمە لە ڕاپۆرتی ئەندامێکی ترەوە هات، و کەسێک لە تیمەکەمان پێیدا چووەوە.', 'ئەمە لە ڕاپۆرتی ئەندامێکی ترەوە هات. هێشتا هیچ کەسێک پێیدا نەچووەتەوە.'],
    automatic: ['ئەمە لە پشکنینە خۆکارەکانمانەوە هات، و کەسێک لە تیمەکەمان پێیدا چووەوە.', 'ئەمە لە پشکنینە خۆکارەکانمانەوە هات. هێشتا هیچ کەسێک پێیدا نەچووەتەوە.'],
    moderator: ['چاودێرێکی ناوەڕۆک لە Hevalo ئەمەی دۆزییەوە، و کەسێک لە تیمەکەمان پێیدا چووەوە.', 'چاودێرێکی ناوەڕۆک لە Hevalo ئەمەی دۆزییەوە. هێشتا هیچ کەسێک پێیدا نەچووەتەوە.'],
  },
  de: {
    report: ['Das geht auf die Meldung eines anderen Mitglieds zurück, und ein Mensch hat den Fall geprüft.', 'Das geht auf die Meldung eines anderen Mitglieds zurück. Noch hat kein Mensch den Fall geprüft.'],
    automatic: ['Das haben unsere automatischen Prüfungen gefunden, und ein Mensch hat den Fall geprüft.', 'Das haben unsere automatischen Prüfungen gefunden. Noch hat kein Mensch den Fall geprüft.'],
    moderator: ['Das kam von der Hevalo-Moderation, und ein Mensch hat den Fall geprüft.', 'Das kam von der Hevalo-Moderation. Noch hat kein Mensch den Fall geprüft.'],
  },
  nl: {
    report: ['Dit kwam uit een melding van een ander lid, en een mens heeft het bekeken.', 'Dit kwam uit een melding van een ander lid. Nog geen mens heeft het bekeken.'],
    automatic: ['Dit kwam uit onze automatische controles, en een mens heeft het bekeken.', 'Dit kwam uit onze automatische controles. Nog geen mens heeft het bekeken.'],
    moderator: ['Dit kwam van de Hevalo-moderatie, en een mens heeft het bekeken.', 'Dit kwam van de Hevalo-moderatie. Nog geen mens heeft het bekeken.'],
  },
  sv: {
    report: ['Det här kom från en anmälan av en annan medlem, och en människa har granskat det.', 'Det här kom från en anmälan av en annan medlem. Ingen människa har granskat det än.'],
    automatic: ['Det här kom från våra automatiska kontroller, och en människa har granskat det.', 'Det här kom från våra automatiska kontroller. Ingen människa har granskat det än.'],
    moderator: ['Det här kom från en moderator på Hevalo, och en människa har granskat det.', 'Det här kom från en moderator på Hevalo. Ingen människa har granskat det än.'],
  },
  fr: {
    report: ['Cela fait suite au signalement d’un autre membre, et une personne a examiné le dossier.', 'Cela fait suite au signalement d’un autre membre. Personne n’a encore examiné le dossier.'],
    automatic: ['Cela provient de nos vérifications automatiques, et une personne a examiné le dossier.', 'Cela provient de nos vérifications automatiques. Personne n’a encore examiné le dossier.'],
    moderator: ['Cela provient de la modération de Hevalo, et une personne a examiné le dossier.', 'Cela provient de la modération de Hevalo. Personne n’a encore examiné le dossier.'],
  },
  es: {
    report: ['Esto viene de una denuncia de otro miembro y una persona lo ha revisado.', 'Esto viene de una denuncia de otro miembro. Todavía no lo ha revisado ninguna persona.'],
    automatic: ['Esto viene de nuestras comprobaciones automáticas y una persona lo ha revisado.', 'Esto viene de nuestras comprobaciones automáticas. Todavía no lo ha revisado ninguna persona.'],
    moderator: ['Esto viene de la moderación de Hevalo y una persona lo ha revisado.', 'Esto viene de la moderación de Hevalo. Todavía no lo ha revisado ninguna persona.'],
  },
  tr: {
    report: ['Bu karar başka bir üyenin şikâyetine dayanıyor ve bir kişi tarafından incelendi.', 'Bu karar başka bir üyenin şikâyetine dayanıyor. Henüz kimse incelemedi.'],
    automatic: ['Bu karar otomatik kontrollerimize dayanıyor ve bir kişi tarafından incelendi.', 'Bu karar otomatik kontrollerimize dayanıyor. Henüz kimse incelemedi.'],
    moderator: ['Bu karar Hevalo moderasyonundan geliyor ve bir kişi tarafından incelendi.', 'Bu karar Hevalo moderasyonundan geliyor. Henüz kimse incelemedi.'],
  },
  ar: {
    report: ['جاء ذلك من بلاغ قدّمه عضو آخر، وراجعه شخص من فريقنا.', 'جاء ذلك من بلاغ قدّمه عضو آخر، ولم يراجعه أي شخص بعد.'],
    automatic: ['جاء ذلك من فحوصاتنا التلقائية، وراجعه شخص من فريقنا.', 'جاء ذلك من فحوصاتنا التلقائية، ولم يراجعه أي شخص بعد.'],
    moderator: ['جاء ذلك من فريق الإشراف على المحتوى في Hevalo، وراجعه شخص من فريقنا.', 'جاء ذلك من فريق الإشراف على المحتوى في Hevalo، ولم يراجعه أي شخص بعد.'],
  },
  fa: {
    report: ['این تصمیم از گزارش یک عضو دیگر آغاز شد و یک نفر از تیم ما آن را بررسی کرد.', 'این تصمیم از گزارش یک عضو دیگر آغاز شد و هنوز کسی آن را بررسی نکرده است.'],
    automatic: ['این تصمیم از بررسی خودکار ما آغاز شد و یک نفر از تیم ما آن را بررسی کرد.', 'این تصمیم از بررسی خودکار ما آغاز شد و هنوز کسی آن را بررسی نکرده است.'],
    moderator: ['این تصمیم از سوی یکی از ناظران Hevalo گرفته شد و یک نفر آن را بررسی کرد.', 'این تصمیم از سوی یکی از ناظران Hevalo گرفته شد و هنوز کسی آن را بررسی نکرده است.'],
  },
};

function reviewIn(origin: SanctionOrigin, reviewed: boolean, locale: AppLocale): string {
  return REVIEW[locale][origin][reviewed ? 0 : 1];
}

export interface BanEmailFacts {
  kind: SanctionKind;
  policy: ReportCategory;
  statement: string;
  endsAt: Date | null;
  origin: SanctionOrigin;
  reviewedByPerson: boolean;
  username: string;
  content: { choice: BanContentChoice; includeMessages: boolean };
}

/** The template and its words for one ban, in one language. Pure. */
export function banEmail(facts: BanEmailFacts, locale: AppLocale, link: string): { template: 'account-suspended' | 'account-closed'; vars: Record<string, string> } {
  const suspended = facts.kind === 'suspension' && facts.endsAt !== null;
  return {
    template: suspended ? 'account-suspended' : 'account-closed',
    vars: {
      username: facts.username,
      // one paragraph in the email, however it was typed
      statement: facts.statement.replace(/\s+/g, ' ').trim(),
      until: facts.endsAt ? untilIn(facts.endsAt, locale) : '',
      rule: ruleIn(facts.policy, locale),
      content: contentIn(facts.kind, facts.content, locale),
      review: reviewIn(facts.origin, facts.reviewedByPerson, locale),
      link,
    },
  };
}

export type SendEmail = (to: string, template: 'account-suspended' | 'account-closed', vars: Record<string, string>, locale: EmailLocale) => Promise<void>;

/** The outbox's mailer: reads the ban, its person and what happened to their content, and sends; nothing for a placeholder address. */
export function banMailer(pool: pg.Pool, send: SendEmail, webBaseUrl: string): BanMailer {
  return {
    async send(sanctionId) {
      const r = await pool.query<{
        kind: SanctionKind; policy: ReportCategory; statement: string; ends_at: Date | null; origin: SanctionOrigin;
        created_by: string | null; approved_by: string | null; email: string | null; username: string; locale: string | null;
        guest: boolean; deleted_at: Date | null; choice: 'hide' | 'remove' | null; include_messages: boolean | null;
      }>(
        `SELECT s.kind, s.policy, s.statement, s.ends_at, s.origin, s.created_by, s.approved_by,
                u.email::text AS email, u.username, u.locale, u.guest, u.deleted_at, t.choice, t.include_messages
           FROM sanctions s JOIN users u ON u.id = s.user_id
           LEFT JOIN LATERAL (SELECT choice, include_messages FROM ban_takedowns
                               WHERE user_id = s.user_id AND state = 'hidden' ORDER BY created_at DESC LIMIT 1) t ON true
          WHERE s.id = $1`,
        [sanctionId],
      );
      const row = r.rows[0];
      if (!row || !row.email || row.guest || row.deleted_at || isPlaceholderAddress(row.email)) return 'skipped';
      const locale = emailLocaleFor(row.locale);
      const mail = banEmail(
        {
          kind: row.kind,
          policy: row.policy,
          statement: row.statement,
          endsAt: row.ends_at,
          origin: row.origin,
          reviewedByPerson: row.created_by !== null || row.approved_by !== null,
          username: row.username,
          content: row.choice ? { choice: row.choice, includeMessages: row.include_messages === true } : { choice: 'keep', includeMessages: false },
        },
        locale,
        `${webBaseUrl.replace(/\/+$/, '')}/settings/standing`,
      );
      await send(row.email, mail.template, mail.vars, locale);
      return 'sent';
    },
  };
}
