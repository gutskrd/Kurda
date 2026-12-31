import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in Kurmancî, addressing the reader as tu, with the app's own words for its screens (web/src/i18n/ku.ts). */
export const ku: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'E-nameya xwe piştrast bike',
      text: 'Bi xêr hatî Hevalo! Kevok dixwaze bizanibe ka wê pencereya rast dîtiye.\n\nJi bo ku sazkirina tomara xwe biqedînî, navnîşana e-nameya xwe piştrast bike: {link}\n\nEv girêdan ji bo 24 demjimêran derbasdar e. Heke te tomareke Hevalo çênekiribe, tu dikarî vê e-nameyê paşguh bikî.\n\nTîma Hevalo',
      button: 'E-nameya xwe piştrast bike',
    },
    'verify-email-code': {
      subject: 'Koda piştrastkirinê ya Hevalo',
      text: 'Bi xêr hatî Hevalo! Kevokê koda te anî.\n\nJi bo ku sazkirina tomara xwe biqedînî, vê kodê binivîse:\n\n{code}\n\nEv kod ji bo 15 xulekan derbasdar e.\n\nHeke te ev kod nexwestibe, tu dikarî vê e-nameyê paşguh bikî.\n\nTîma Hevalo',
    },
    'password-reset': {
      subject: 'Şîfreya xwe ji nû ve saz bike',
      text: 'Silav {username},\n\nKesekî xwest şîfreya tomara te ya Hevalo ji nû ve saz bike. Heke ew tu bûyî, bi vê girêdanê şîfreyeke nû hilbijêre:\n\n{link}\n\nEv girêdan ji bo demjimêrekê derbasdar e û tenê carekê dixebite.\n\nHeke te ev nexwestibe, tu dikarî vê e-nameyê paşguh bikî: şîfreya te wek xwe dimîne.\n\nHeke ev e-name bêyî daxwaza te dîsa û dîsa tên, ji me re binivîse û em ê alîkariya te bikin ku tomara te ewle bimîne.\n\nTîma Hevalo',
      button: 'Şîfreyê nû bike',
    },
    'password-changed': {
      subject: 'Şîfreya te hate guhertin',
      text: 'Silav {username},\n\nŞîfreya tomara te ya Hevalo niha hate guhertin.\n\nHeke ev tu bûyî, ne hewce ye tu tiştekî din bikî.\n\nHeke ne tu bûyî, tavilê şîfreya xwe ji nû ve saz bike (li ser rûpela têketinê “Şîfreya xwe ji bîr kir?” hilbijêre) û bi me re têkilî deyne.\n\nTîma Hevalo',
    },
    'username-changed': {
      subject: 'Navê te yê bikarhêner hate guhertin',
      text: 'Silav {username},\n\nNavê bikarhêner ê tomara te ya Hevalo niha ji {previous} bû {username} ({time}).\n\nHeke ev tu bûyî, ne hewce ye tu tiştekî din bikî. Navê te yê berê {holdDays} rojan ji bo te tê parastin, da ku kesekî din nikaribe wî bigire.\n\nHeke ne tu bûyî, tavilê şîfreya xwe biguherîne (Mîheng, paşê Şîfre) û bi me re têkilî deyne.\n\nTîma Hevalo',
    },
    'details-corrected': {
      subject: 'Me agahiyên tomara te rast kirin',
      text: 'Silav {username},\n\nTîma Hevalo tomara te rast kir. Niha wiha ye:\n\nNav: {name}\nNavê bikarhêner: {username}\n\nŞîfreya te û her tiştê ku te kiriye wek xwe dimînin.\n\nHeke tiştek ne rast be, ji me re binivîse.\n\nTîma Hevalo',
    },
    'email-move': {
      subject: 'Veguhastina tomara xwe ya Hevalo biqedîne',
      text: 'Silav {username},\n\nTîma Hevalo tomara te dibe ser vê navnîşana e-nameyê. Ji bo qedandinê, şîfreyeke nû hilbijêre:\n\n{link}\n\nEv girêdan ji bo sê rojan derbasdar e û tenê carekê dixebite. Paşê tu bi vê navnîşanê û bi şîfreya nû têdikevî. Tu li ser hemû amûran ji tomarê derdikevî.\n\nHeke te ev nexwestibe, tu dikarî vê e-nameyê paşguh bikî: tiştek naguhere.\n\nTîma Hevalo',
      button: 'Şîfreyeke nû hilbijêre',
    },
    'email-moving': {
      subject: 'Tomara te ya Hevalo diçe ser navnîşaneke din',
      text: 'Silav {username},\n\nTîma Hevalo tomara te dibe ser navnîşana {address}. Dema girêdana ku me ji wir re şandiye were bikaranîn, tomar tê veguhastin.\n\nHeke te ev xwestibe, ne hewce ye tu tiştekî din bikî.\n\nHeke te nexwestibe, tavilê şîfreya xwe ji nû ve saz bike (li ser rûpela têketinê “Şîfreya xwe ji bîr kir?” hilbijêre). Bi vî awayî veguhastin disekine.\n\nTîma Hevalo',
    },
    'oauth-no-password': {
      subject: 'Ji bo tomara xwe şîfreyekê saz bike',
      text: 'Silav {username},\n\nKesekî xwest şîfreya tomara te ya Hevalo ji nû ve saz bike. Tomara te hîn bê şîfre ye, ji ber ku tu bi xizmeteke din têdikevî.\n\nHeke tu dixwazî bi navnîşana e-nameya xwe û şîfreyekê jî têkevî, li vir yekê saz bike: {link}\n\nEv girêdan ji bo demjimêrekê derbasdar e. Heke te ev daxwaz nekiriye, tu dikarî vê e-nameyê paşguh bikî: tiştek nayê guhertin.\n\nTîma Hevalo',
      button: 'Şîfreyekê saz bike',
    },
    'deletion-notice': {
      subject: 'Tomara te dê were jêbirin',
      text: 'Silav {username},\n\nTe xwest ku em tomara te ya Hevalo jê bibin. Ew ê piştî {graceDays} rojan, bi hemû tiştên tê de, bi tevahî were jêbirin.\n\nHeke tu poşman bibî, berî wê dîsa têkeve: jêbirin tê betalkirin, û tomar û pêşketina te wek xwe dimînin.\n\nHeke te ev daxwaz nekiriye, niha têkeve û şîfreya xwe biguherîne.\n\nTîma Hevalo',
    },
    'moderation-urgent': {
      subject: 'Raporeke lezgîn a nû li benda nirxandinê ye',
      text: 'Raporeke lezgîn a nû li Hevalo li benda nirxandinê ye. Ji kerema xwe zû lê binêre.\n\nLi vir veke: {link}\n\nModerasyona Hevalo',
      button: 'Raporê veke',
    },
    'copyright-received': {
      subject: 'Me agahdariya te ya mafê nivîskariyê wergirt ({reference})',
      text: 'Spas. Me agahdariya te ya mafê nivîskariyê li ser {link} wergirt.\n\nReferansa te {reference} e. Kesek ji Hevalo dê lê binêre û biryara me bi e-nameyê ji te re bişîne.\n\nHeke tu dixwazî tiştekî zêde bikî, ji {contact} re binivîse û referansa xwe bi nav bike.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Agahdariya te ya mafê nivîskariyê: me naverok rakir ({reference})',
      text: 'Me li agahdariya te ya mafê nivîskariyê {reference} nêrî û naveroka ku te ragihandibû rakir, an jî gihîştina wê girt.\n\nKesê ku ew şandibû ji sedemê hat agahdarkirin. Heke ew bersiveke dijber bişîne, em ê kopiyekê ji te re bişînin.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Agahdariya te ya mafê nivîskariyê: biryara me ({reference})',
      text: 'Me li agahdariya te ya mafê nivîskariyê {reference} nêrî, me ew pejirand û me li dijî tomara têkildar gav avêt.\n\nAgahdariya te ne li ser şandiyekê bû ku em karibin rakin, ji ber vê yekê tiştek ji ber wê nehat rakirin. Heke naverok hîn li Hevalo be, girêdana wê ya rast ji {contact} re bişîne û referansa xwe bi nav bike.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Agahdariya te ya mafê nivîskariyê: biryara me ({reference})',
      text: 'Me li agahdariya te ya mafê nivîskariyê {reference} nêrî û naverok ranekir. Me ji agahdariyê nekarî piştrast bikin ku ew mafên te binpê dike.\n\nHeke tu dikarî bêtir bibêjî, ji {contact} re binivîse û referansa xwe bi nav bike.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Bersiveke dijber ji agahdariya te ya mafê nivîskariyê re ({reference})',
      text: 'Kesê ku naveroka di {reference} de şandibû bersiveke dijber şand. Ew dibêje ku ew bi şaşî hat rakirin an jî şaş hat naskirin. Bersiva wî/wê, wek ku hatiye şandin:\n\nNav: {name}\nNavnîşan: {address}\nTelefon: {phone}\nE-name: {email}\n\nDaxuyanî:\n{statement}\n\nEw di bin cezaya derewê de dibêje ku bi baweriya baş naverok bi şaşî hat rakirin, ku ew dadgehên ku 17 U.S.C. §512(g)(3)(D) bi nav dike dipejirîne, û ku ew ê belgeyên dadgehê ji te bipejirîne. Îmze: {signature}\n\nHeke tu berî {restoreDate} li {contact} ji me re nebêjî ku te dozek vekiriye, dibe ku em naverokê vegerînin.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Têketineke nû li tomara te ya Hevalo',
      text: 'Silav {username},\n\nTomara te ya Hevalo niha li ser amûreke nû hate bikaranîn ({time}).\n\nHeke ev tu bûyî, ne hewce ye tu tiştekî bikî.\n\nHeke ne tu bûyî, niha şîfreya xwe ji nû ve saz bike (li ser rûpela têketinê “Şîfreya xwe ji bîr kir?” hilbijêre). Bi vî awayî tu li ser hemû amûran ji tomarê derdikevî.\n\nTîma Hevalo',
    },
    'session-ended': {
      subject: 'Ji bo parastina tomara te, me amûreke te ji Hevalo derxist',
      text: 'Silav {username},\n\nTêketina Hevalo ya li ser yek ji amûrên te ji amûreke din hate bikaranîn ({time}). Dibe ku yekî ew kopî kiribe, loma me ew amûr ji tomarê derxist da ku tomara te ewle bimîne.\n\nHeke ev tu bûyî, tenê dîsa têkeve.\n\nHeke ne tu bûyî, niha şîfreya xwe ji nû ve saz bike (li ser rûpela têketinê “Şîfreya xwe ji bîr kir?” hilbijêre). Bi vî awayî tu li ser hemû amûran ji tomarê derdikevî.\n\nTîma Hevalo',
    },
    'sign-in-attempts': {
      subject: 'Gelek hewldanên têketinê yên têkçûyî li tomara te ya Hevalo',
      text: 'Silav {username},\n\nKesekî ji bo tomara te ya Hevalo çend şîfreyên şaş ceribandine, ji ber vê yekê me ji bo demekê têketinên ji amûrên nû rawestandin ({time}). Amûrên ku tu jixwe bi kar tînî bandor nabin.\n\nHeke ev tu bûyî, hinekî bisekine an şîfreya xwe ji nû ve saz bike (li ser rûpela têketinê “Şîfreya xwe ji bîr kir?” hilbijêre).\n\nHeke ne tu bûyî, şîfreya te nehatiye guhertin, lê baş e ku tu şîfreyeke nû hilbijêrî ku li cihekî din bi kar naynî.\n\nTîma Hevalo',
    },
    'security-alert': {
      subject: 'Hişyariya ewlehiyê ya Hevalo: {headline}',
      text: 'Tiştek li Hevalo hewceyî baldariya te ye:\n\n{list}\n\nTêbîniyên ewlehiyê veke da ku bibînî çi qewimî, û wê wekî nirxandî nîşan bide: {link}\n\nHeke ew tu bûyî, ne hewce ye tu tiştekî din bikî. Heke ne tu bûyî, niha şîfreya xwe biguherîne.\n\nEwlehiya Hevalo',
      button: 'Têbîniyên ewlehiyê veke',
    },
    'account-suspended': {
      subject: 'Tomara te ya Hevalo hatiye rawestandin',
      text: 'Silav {username},\n\nTomara te ya Hevalo heta {until} hatiye rawestandin. {statement}\n\nRêzik: {rule}.\n\n{content}\n\n{review}\n\nTu difikirî ku me şaşî kiriye? Di nav şeş mehan de tu dikarî bixwazî ku kesek dîsa lê binêre. Têkeve da ku sedemê bixwînî û daxwaza nirxandinê bikî: {link}\n\nTu dikarî vê biryarê bibî ber dadgehê jî, an jî ber saziyeke pejirandî ya ku nakokiyan li derveyî dadgehê çareser dike.\n\nJi wir tu dikarî kopiyeke daneyên xwe an jêbirina tomara xwe jî bixwazî.\n\nTîma Hevalo',
      button: 'Têkeve Hevalo',
    },
    'account-closed': {
      subject: 'Tomara te ya Hevalo hatiye girtin',
      text: 'Silav {username},\n\nTomara te ya Hevalo hatiye girtin, û tu êdî nikarî wê bi kar bînî. {statement}\n\nRêzik: {rule}.\n\n{content}\n\n{review}\n\nTu difikirî ku me şaşî kiriye? Di nav şeş mehan de tu dikarî bixwazî ku kesek dîsa lê binêre. Têkeve da ku sedemê bixwînî û daxwaza nirxandinê bikî: {link}\n\nTu dikarî vê biryarê bibî ber dadgehê jî, an jî ber saziyeke pejirandî ya ku nakokiyan li derveyî dadgehê çareser dike.\n\nJi wir tu dikarî kopiyeke daneyên xwe an jêbirina tomara xwe jî bixwazî.\n\nTîma Hevalo',
      button: 'Têkeve Hevalo',
    },
    'parental-ended': {
      subject: 'Çavdêriya dêûbavan ji bo {teen} bi dawî bû',
      text: 'Silav {username},\n\n{teen} li Hevalo tomara te ji çavdêriya dêûbavan qut kir ({time}). Êdî tu nikarî dema hînbûn û pêşketinê bibînî, an mîhengan biguherînî.\n\nHeke tu dixwazî hûn dîsa werin girêdan, pêşî pê re biaxive. Tu dikarî di Mîhengan de, paşê di Çavdêriya dêûbavan de, kodeke nû çêkî, û ew dikare wê li ser tomara xwe binivîse.\n\nTîma Hevalo',
    },
    'parental-parent-added': {
      subject: 'Kesekî din wekî dêûbav bi {teen} ve hate girêdan',
      text: 'Silav {username},\n\n{parent} li Hevalo wekî dêûbav bi {teen} ve hate girêdan ({time}). Niha ew dikare dema hînbûn û pêşketina {teen} bibîne, û dikare mîhengan hişktir bike, lê ne siviktir.\n\nHeke tu nizanî ev kî ye, bi {teen} re biaxive û bi me re têkilî deyne. {teen} jî dikare di Mîhengan de, paşê di Çavdêriya dêûbavan de, bixwaze ku çavdêriya dêûbavekî bi dawî bibe.\n\nTîma Hevalo',
    },
    'parental-leave-requested': {
      subject: '{teen} xwest ku çavdêrî bi dawî bibe',
      text: 'Silav {username},\n\n{teen} li Hevalo xwest ku çavdêriya te ya dêûbavan bi dawî bibe ({time}). Ew ê di {endsOn} de bi dawî bibe, heke tu berê wê çavdêriyê ranewestînî. Heta wê demê, her tişt wek ku te ji bo ciwanê xwe saz kiriye dimîne.\n\nGava herî baş a pêşîn ew e ku tu pê re biaxivî. Heke tu dixwazî niha çavdêriyê rawestînî, di Mîhengan de, paşê di Çavdêriya dêûbavan de, {teen} veke.\n\nTîma Hevalo',
    },
    'family-child-added': {
      subject: 'Te ji bo {child} profîleke zarokan çêkir',
      text: 'Silav {username},\n\nTe li Hevalo ji bo {child} profîleke zarokan çêkir ({time}). Wekî dêûbavê wan, te qebûl kir ku Hevalo tenê tiştên ku hînbûna wan hewce dike biparêze: nav an nasnavê wan, meh û sala jidayikbûnê, avatar, hînbûna wan û dema di sepanê de, herêma demê û zimanê telefona wan, û telefonên ku pê têketine. Ev tenê ji bo hînbûna wan û kontrolên te tê bikaranîn: qet ne ji bo reklaman e û qet nayê firotin. Li derveyî malbata te, yên din tenê du tiştan dibînin: tevgerên wan ên di lîstikan de, ku tê de wek “Lîstikvan” û hejmarekê xuya dibin, û li ser bawernameyeke ku ew werdigirin, navê wan ê pêşîn û tîpa yekem a paşnavê wan. Tenê xizmetên ku Hevalo mêvandar dikin, e-nameyên wê dişînin û agahdariyên wê digihînin, wan digirin destê xwe.\n\nTu dikarî her dem di Mîhengan de, paşê di Malbatê de, hînbûna wan bibînî, daneyên wan daxînî û profîlê jê bibî. Hevalo çawa li daneyên zarokan xwedî derdikeve: {privacy}\n\nHeke te ev profîl çênekiriye, an tu dixwazî niha jê bibî, vê girêdanê veke: {link}\n\nEw nîşan dide ku kîjan profîl e, û tenê gava tu li wir piştrast bikî wê jê dibe. Ev girêdan ji bo 7 rojan derbasdar e. Piştî wê, profîlê di sepanê de jê bibe.\n\nTîma Hevalo',
      button: 'Profîlê bibîne û jê bibe',
    },
    'family-child-unused': {
      subject: 'Profîla {child} dê di demeke nêz de were jêbirin',
      text: 'Silav {username},\n\nYanzdeh meh in ku kesî profîla zarokan a {child} li Hevalo bi kar neaniye. Profîleke zarokan a ku nayê bikaranîn piştî salekê bi hemû tiştên tê de tê jêbirin, ji ber vê yekê ev profîl dê di nêzîkî mehekê de were jêbirin.\n\nJi bo ku bimîne, vê girêdanê veke: {link}\n\nEv girêdan ji bo 45 rojan derbasdar e. Heke tu dixwazî ew niha here, wê di Mîhengan de, paşê di Malbatê de, jê bibe.\n\nTîma Hevalo',
      button: 'Profîlê bihêle',
    },
    'plus-trial-ends': {
      subject: 'Hefteya te ya belaş a Hevalo+ di {date} de bi dawî dibe',
      text: 'Silav {username},\n\nHefteya te ya belaş a Hevalo+ di {date} de bi dawî dibe. Heke tu bidomînî, plana te wê demê dest pê dike û dayîna yekem tê kirin.\n\nHeke tu naxwazî bidomînî, berî wê demê di firoşgeha sepanan a telefona xwe de betal bike: {link}\n\nHer çi bibe, hemû wane belaş dimînin.\n\nTîma Hevalo',
      button: 'Endametiya xwe birêve bibe',
    },
    'plus-renews': {
      subject: 'Hevalo+ ya te ya salane di {date} de nû dibe',
      text: 'Silav {username},\n\nHevalo+ ya te ya salane di {date} de nû dibe û dayîna sala bê wê demê tê kirin. Heke tu bimînî, ne hewce ye tu tiştekî bikî.\n\nJi bo guhertin an betalkirinê, berî wê demê firoşgeha sepanan a telefona xwe veke: {link}\n\nSpas ku tu Hevalo li ser piyan dihêlî.\n\nTîma Hevalo',
      button: 'Endametiya xwe birêve bibe',
    },
    'plus-renews-half': {
      subject: 'Hevalo+ ya te ya şeşmehî di {date} de nû dibe',
      text: 'Silav {username},\n\nHevalo+ ya te ya şeşmehî di {date} de nû dibe û dayîna şeş mehên bê wê demê tê kirin. Heke tu bimînî, ne hewce ye tu tiştekî bikî.\n\nJi bo guhertin an betalkirinê, berî wê demê firoşgeha sepanan a telefona xwe veke: {link}\n\nSpas ku tu Hevalo li ser piyan dihêlî.\n\nTîma Hevalo',
      button: 'Endametiya xwe birêve bibe',
    },
    'plus-anniversary': {
      subject: 'Hevalo+ ya te ya mehane cara bê di {date} de nû dibe',
      text: 'Silav {username},\n\nEm salê carekê te bi bîr dixin, da ku ti dayîn te ecêbmayî nehêle: Hevalo+ ya te her meh nû dibe, cara bê di {date} de, bi dayîna wê mehê re. Heke tu bimînî, ne hewce ye tu tiştekî bikî.\n\nJi bo guhertin an betalkirinê, firoşgeha sepanan a telefona xwe veke: {link}\n\nSpas ku tu Hevalo li ser piyan dihêlî.\n\nTîma Hevalo',
      button: 'Endametiya xwe birêve bibe',
    },
  },
  help: 'Alîkarî divê? Ji {email} re binivîse.',
  fallback: 'Heke bişkok naxebite, vê girêdanê kopî bike:',
};
