import type { Catalogue } from './en';

/**
 * Kurmancî (Latin script).
 *
 * The app's own language, and the one where the wording matters most — these
 * are the words the community uses for these things, not translations of
 * English ones.
 */
export const ku: Catalogue = {
  // The bar, the foot and what every page uses.
  'nav.skipToContent': 'Biçe naverokê',
  'nav.dictionary': 'Ferheng',
  'nav.primary': 'Sereke',
  'nav.about': 'Derbarê me de',
  'nav.getApp': 'Sepanê daxe',
  'brand.home': 'Rûpela sereke ya Hevalo',
  'app.description': 'Bi hevalên xwe re fêrî kurdî bibe: waneyên kurt, lîstikên peyvan, axaftin û name di sepanekê de, û ferhengeke kurdî ya bêpere ji bo her kesî.',
  'footer.copyright': 'Mafê nivîskariyê',
  'footer.tagline': 'Fêrî kurdî bibe. Bi hev re bilîzin.',
  'footer.story': 'Kurdî li metbexan, li dawetan û di telefonên bi malê re dijî. Hevalo wê nêzîkî te dihêle, her car çend peyv.',
  'footer.app': 'Sepan',
  'footer.iosSoon': 'iOS (di rê de)',
  'footer.androidSoon': 'Android (di rê de)',
  'footer.imprint': '{name} · KvK {kvk}',
  'footer.byZagrosian': 'Berhemeke {zagrosian}',
  'footer.explore': 'Bigere',
  'footer.company': 'Pargîdanî',
  'footer.privacy': 'Nihênî',
  'footer.terms': 'Merc',
  'footer.teach': 'Hevalo çawa hîn dike',
  'footer.faq': 'Pirs',
  'language.label': 'Ziman',
  'common.loading': 'Tê barkirin…',
  'common.retry': 'Dîsa biceribîne',
  'common.close': 'Bigire',
  'net.loadFailed': 'Ev nehat barkirin',
  'legal.updated': 'Cara dawî di {date} de hat nûkirin',
  'legal.contents': 'Di vê rûpelê de',
  'notFound.title': 'Rûpel nehat dîtin',
  'notFound.body': 'Rûpela ku tu lê digerî tune ye an hatiye guhastin.',
  'notFound.backHome': 'Vegere rûpela sereke',

  // Titles and descriptions of the pages.
  'meta.copyright.title': 'Mafê nivîskariyê · Hevalo',
  'meta.copyright.description': 'Ji Hevalo re bibêje ku şandiyek karê te kopî dike (tomar ne pêwîst e) û heke şandiya te hatibe rakirin, çi bikî.',
  'meta.home.title': 'Hevalo · Bi hevalên xwe re fêrî kurdî bibe',
  'meta.about.title': 'Derbarê Hevalo de',
  'meta.about.description': 'Çima Hevalo heye, îro çi dike û paşê çi tê: cihek ji bo fêrbûna kurdî, pêşî kurmancî, bi lîstik, heval û civakê.',
  'meta.privacy.title': 'Nihênî · Hevalo',
  'meta.privacy.description':
    'Hevalo çi tomar dike, çima, heta kengê, û biryara çi di destê te de ye. Reklam tune, cookie tune, şopandin di sepan û malperên din de tune, û daneyên te tu caran nayên firotin.',
  'meta.terms.title': 'Merc · Hevalo',
  'meta.terms.description':
    'Mercên bikaranîna Hevalo, bi zimanekî sade: kî dikare tevlî bibe, divê tu çawa bi kesên din re tevbigerî, tiştên ku tu diweşînî, çavdêrî çawa dixebite, Zêr û mafên te.',
  'meta.teach.title': 'Hevalo çawa hîn dike, û lêkolînên li pişt wê',
  'meta.teach.description': 'Lêkolînên li ser bîr û fêrbûna zimanan çi dîtine, Hevalo ji bo her yekê çi dike, çi angaşt nake, û lêkolîn bi xwe.',
  'meta.faq.title': 'Pirsên derbarê Hevalo de · PPP',
  'meta.faq.description': 'Bersiv derbarê fêrbûna kurdî bi Hevalo re: çi bêpere ye, kîjan kurdî hîn dike, mirov çawa bi hevalan re dilîze û wane li ku ne.',

  // The front page (pages/Landing.tsx, landing/*). Its Kurdish is in landing/samples.ts; `landing.gloss.*` says what it means.
  'landing.news.new': 'Nû',
  'landing.news.letters': 'Name bi kevokê',
  'landing.news.legends': 'Efsaneyên kurdî',
  'landing.hero.title': 'Bi hevalekî re kurdî hîn bibe.',
  'landing.hero.lead': 'Waneyên kurt ên ku digihin lîstik, name û axaftinên bi kesên ku tu ji wan hez dikî re.',
  'landing.hero.ios': 'Ji bo iOS daxe',
  'landing.hero.android': 'Ji bo Android daxe',
  'landing.gloss.tuCawaYi': 'How are you?',
  'landing.gloss.biXerHati': 'Welcome!',
  'landing.gloss.heval': 'friend',
  'landing.gloss.mal': 'home',
  'landing.gloss.xwisk': 'sister',
  'landing.gloss.dapir': 'grandmother',
  'landing.gloss.bapir': 'grandfather',
  'landing.gloss.ciran': 'neighbour',
  'landing.gloss.sevBas': 'Good night!',
  'landing.gloss.spas': 'Thanks!',
  'landing.gloss.ezBasIm': 'I’m fine, thanks.',
  'landing.gloss.fermo': 'Here you are!',
  'landing.gloss.nosiCanBe': 'Enjoy your food!',
  'landing.gloss.desteTeSaxBe': 'Thank you! (to whoever cooked)',
  'landing.gloss.aferin': 'Well done!',
  'landing.gloss.silavHeval': 'Hello, friend!',
  'landing.who.title': 'Tu ji bo kê hîn dibî?',
  'landing.who.family': 'Malbata min',
  'landing.who.partner': 'Malbata hevjînê min',
  'landing.who.children': 'Zarokên min',
  'landing.who.self': 'Ji bo xwe',
  'landing.who.curious': 'Tenê ji meraqê',
  'landing.who.note': 'Bersiva te di vê gerokê de dimîne.',
  'landing.who.reply.family': 'Dibe ku tu ji ya ku dikarî bibêjî bêtir fêm dikî. Ka em peyvan vegerînin.',
  'landing.who.reply.partner': 'Rûyên wan bîne ber çavên xwe, cara yekem ku tu bi kurdî bersivê didî.',
  'landing.who.reply.children': 'Wê demê bila ji te bibihîzin, peyv bi peyv.',
  'landing.who.reply.self': 'Hingê bi peyvên ku tu her roj bi kar tînî dest pê bike.',
  'landing.who.reply.curious': 'Baş e. Çend peyvan biceribîne û binêre ka çawa ye.',
  'landing.words.title': 'Berî ku biçî, sê peyvan hîn bibe.',
  'landing.words.lead': 'Ne hewce ye ku tu xwe tomar bikî. Wateya her peyvê hilbijêre.',
  'landing.words.of': 'Peyv {n} ji {total}',
  'landing.words.ask': 'Wateya wê çi ye?',
  'landing.words.right': 'Rast e!',
  'landing.words.notQuite': 'Ne tam: wateya wê “{meaning}” e.',
  'landing.words.next': 'Peyva din',
  'landing.words.finish': 'Peyvên xwe bibîne',
  'landing.words.done': 'Sê peyvên kurdî. Carek din li wan binêre û ew ê bibin yên te.',
  'landing.words.allRight': 'Her sê jî rast in. Ev peyv êdî yên te ne.',
  'landing.words.again': 'Dîsa biceribîne',
  'landing.words.note.heval': 'Navê Hevalo ji vir tê: “hevalo!” awayê gazîkirina hevalekî ye.',
  'landing.words.note.dapir': 'Û bapîr: grandfather. Tu her duyan di beşa malbatê de nas dikî.',
  'landing.words.note.biXerHati': 'Tiştê ku li ber her deriyê kurdî tê bihîstin, û zû tu yê li ber deriyê xwe bibêjî.',
  'landing.stories.title': 'Hevalo kesekî dide te ku tu peyvên xwe jê re bibêjî.',
  'landing.stories.lead': 'Her peyva ku tu hîn dibî cihekî wê heye: lîstikek bi hevalekî re, nameyek ji hevalê xwe yê nameyan re, rawestgeha din a rêya te.',
  'landing.stories.label': 'Sê dîmen ji Hevalo',
  'landing.stories.game': 'Lîstikek',
  'landing.stories.letter': 'Nameyek',
  'landing.stories.road': 'Rêya te',
  'landing.stories.pause': 'Dîmenan rawestîne',
  'landing.stories.play': 'Dîmenan bilîze',
  'landing.stories.note': 'Dîmen ji sepanê, ji bo vê rûpelê hatine xêzkirin.',
  'landing.story.game.label': 'Rojîn te vedixwîne pêşbaziyeke Peyvokê. Hûn ji bo dîtina heman peyva kurdî pêşbaziyê dikin, û tu wê bi sê ceribandinan dibînî: heval. Rojîn dinivîse: Aferîn!',
  'landing.story.letter.from': 'Nameyek ji {name}',
  'landing.story.letter.label': 'Kevoka Dilanê bi nameyekê di pencereya te re tê hundir û wê datîne ber pencereyê. Name vedibe: Silav heval! Tu çawa yî? Ez baş im, spas.',
  'landing.story.road.label':
    'Hevalo beşa yekem a rêyê, Silav, dimeşe. Waneya ku ew diqedîne tê mohrkirin, ya din vedibe, û rêzeya te ji sê rojan dibe çar roj. Ew dimeşe û waneya din jî diqedîne.',
  'landing.story.road.streak': 'Rêzeya {n} rojan',
  'landing.table.title.family': 'Hevalo te fêr dike ku tu bi malbata xwe re biaxivî.',
  'landing.table.title.partner': 'Hevalo te fêr dike ku tu bi malbata hevjînê xwe re biaxivî.',
  'landing.table.title.children': 'Hevalo te fêr dike ku tu bi zarokên xwe re biaxivî.',
  'landing.table.title.anyone': 'Hevalo te fêr dike ku tu bi kesên ku tu ji wan hez dikî re biaxivî.',
  'landing.table.lead.family': 'Rê bi wan peyvan dest pê dike ku pêşî vedigerin: bixêrhatinek li ber derî, çay û pirsên dapîrekê.',
  'landing.table.lead.partner': 'Rê li ser sifreyeke kurdî dest pê dike, bi tiştên ku malbat pêşî ji te re dibêje: bi xêr hatî, çay û tu çawa yî.',
  'landing.table.lead.children': 'Rê bi tiştên ku malbatek her roj dibêje dest pê dike, da ku zarokên te ji te bibihîzin.',
  'landing.table.lead.anyone': 'Rê li ser sifreyeke kurdî dest pê dike: çay bi cîranan re, pirsên dapîrekê, bixêrhatinek li ber derî.',
  'landing.table.pick': 'Tiştên ku Hamo dibêje',
  'landing.legends.title': 'Efsaneyên li pişt zimên.',
  'landing.legends.lead': 'Kawayê Hesinkar, Şahmaran, Mem û Zîn: çîrokên kevn, ji bo xwendinê bi kurdî, digel ravekirina peyvên dijwar.',
  'landing.legends.kawa': 'Kawayê Hesinkar',
  'landing.legends.sahmaran': 'Şahbanûya maran',
  'landing.legends.memUZin': 'Mem û Zîn',
  'landing.legends.siyabend': 'Siyabend û Xecê',
  'landing.legends.dimdim': 'Kela Dimdimê',
  'landing.eyebrow.words': 'Niha biceribîne',
  'landing.eyebrow.stories': 'Di nav sepanê de',
  'landing.eyebrow.table': 'Axaftinên rastîn',
  'landing.eyebrow.garden': 'Pêşketina te',
  'landing.news.garden': 'Baxçeyekî ku bi te re mezin dibe',
  'landing.garden.title': 'Hîn bibe, û baxçeyê te mezin dibe.',
  'landing.garden.lead':
    'Wane gewheran tînin, û bîra te avê dide. Bi gewheran tu kulîlk, zebze û darên fêkiyan li ser girê xwe yê li jorî ewran diçînî, û av wan mezin dike. Li wir tu tişt qet namire.',
  'landing.garden.label': 'Baxçeyek li ser girê xwe: {stage}',
  'landing.garden.stages': 'Baxçeyê te gava mezin dibe',
  'landing.garden.stage.1': 'Şitilek û berhema yekem',
  'landing.garden.stage.2': 'Erdê zêdetir, bêtir tişt ji bo çandinê',
  'landing.garden.stage.3': 'Tevahiya girê',
  'landing.garden.firstDay': 'Roja te ya yekem',
  'landing.garden.from': 'Erdê nû piştî {count} satilên rijandî',
  'landing.eyebrow.legends': 'Efsaneyên kurdî',
  'landing.eyebrow.phone': 'Sepan',
  'landing.eyebrow.faq': 'Pirs',
  'landing.phone.title': 'Hevalo, di bêrîka te de.',
  'landing.phone.lead': 'Sepanên telefonê di rê de ne.',
  'landing.games.line': 'Û lîstikên ku hûn bi hev re bilîzin.',
  'landing.games.next': 'Lîstika din nîşan bide',
  'landing.games.prev': 'Lîstika berê nîşan bide',
  'landing.soon.ios': 'Hevalo ji bo iPhone û iPad',
  'landing.soon.android': 'Hevalo ji bo Android',
  'landing.soon.title': 'Sepan hîn derneketiye',
  'landing.soon.body': 'Sepanên telefonê di rê de ne. Heta hingê tu dikarî li vir bigerî.',
  'landing.soon.which': 'Kîjan telefon',
  'landing.soon.optionIos': 'iOS',
  'landing.soon.optionAndroid': 'Android',
  'landing.final.title': 'Peyvên te yên kurdî yên pêşîn li benda te ne.',
  'landing.final.knowOne': 'Tu jixwe peyveke kurdî dizanî. Wê biparêze.',
  'landing.final.knowMany': 'Tu jixwe {count} peyvên kurdî dizanî. Wan biparêze.',
  'landing.final.lead.family': 'Piştre ew peyv tên ku tu yê li malê bibêjî.',
  'landing.final.lead.partner': 'Piştre ew peyv tên ku malbat dê hez bike ji te bibihîze.',
  'landing.final.lead.children': 'Piştre ew peyv tên ku zarokên te dê ji te bibihîzin.',
  'landing.final.lead.anyone': 'Piştre yê mayî yê zimên tê, her car çend xulek.',
  'games.wordle.name': 'Peyvok',
  'games.rhyme.name': 'Peyvên Hevserwa',
  'games.rhyme.meaning': 'Peyvên Hevserwa',
  'games.race.name': 'Pêşbaziya Nivîsandinê',
  'games.race.meaning': 'Pêşbaziya Nivîsandinê',
  'games.you': 'Tu',
  'games.invite.eyebrow': 'Vexwendina lîstikê',
  'games.invite.join': 'Beşdarî lîstikeke {game} bibe',
  'games.rhymeMatch.name': 'Pêşbaziya Serwayan',
  'games.battle.name': 'Pêşbaziya Peyvan',
  'games.battle.join': 'Beşdarî pêşbaziyê bibe',
  'games.battle.solvedIn': 'bi {count} ceribandinan',
  'games.invite.blurb.battle': 'Pêşbaziyê bike ka kî pêşî peyva kurdî dibîne.',
  'games.stories.name': 'Çîrok',
  'games.detective.name': 'Detektîf',
  'games.detective.meaning': 'Detektîf',
  'games.memory.name': 'Dizê Bîrê',
  'games.memory.meaning': 'Dizê Bîrê',
  'games.lastLetter.name': 'Tîpa Dawî',
  'games.lastLetter.meaning': 'Tîpa Dawî',
  'games.impostor.name': 'Xapînok',
  'games.impostor.meaning': 'Xapînok',
  'games.whoAmI.name': 'Ez kî me?',
  'games.whoAmI.meaning': 'Ez kî me?',
  'games.quiz.name': 'Şeva Pirsan',
  'garden.daily.gems': '+{count} gewher rojê',
  'coursemap.unit': 'Beşa {n}',
  'lesson.continue': 'Berdewam bike',

  // About, and the questions people ask.
  'about.providerTitle': 'Kî Hevalo pêşkêş dike',
  'about.copyrightNote': 'Tiştek li vir karê te kopî dike?',
  'about.kicker': 'Derbarê me de',
  'about.title': 'Fêrbûna kurdî, bi hev re.',
  'about.lead': 'Hevalo cihek e ku tu bi kesên din re fêrî kurdî bibî: waneyên kurt, lîstik û civakeke ku bi kurdî dinivîse.',
  'about.nameTitle': 'Çima “Hevalo”',
  'about.nameBody': '“Hevalo!” awayê gazîkirina hevalekî ye. Em bawer dikin ku ziman wisa herî baş tê hînbûn: bi kesekî re, bi dengekî bilind, û bi kêfxweşî.',
  'about.teachBody': 'Waneyên Hevalo li ser encamên lêkolînên li ser bîr û fêrbûna zimanan hatine avakirin. Rûpelek her encamê, tiştê ku Hevalo dike, lêkolînên li pişt wê û tiştên ku em angaşt nakin rave dike:',
  'about.nowTitle': 'Di sepanê de çi heye',
  'about.nowLead': 'Hevalo sepaneke ji bo iPhone û Android e û di rê de ye. Tê de:',
  'about.now.lessons': 'Waneyên kurt, û dubarekirina ku tiştên tu hîn bûyî vedigerîne',
  'about.now.games': 'Lîstikên peyvan bi kurdî, bi tenê an rû bi rû bi hevalan re',
  'about.now.social': 'Heval, peyam û vexwendinên lîstikê',
  'about.now.progress': 'XP, lîgên heftane, rêzbendî û Zêr',
  'about.now.community': 'Çîrok, helbest û wêneyên ji civakê',
  'about.now.dictionary': 'Ferhengeke kurdî ya bêpere',
  'about.now.languages': 'Tevahiya navrûyê bi kurmancî, soranî û neh zimanên din',
  'about.nextTitle': 'Paşê tê',
  'about.next.varieties': 'Kursên bi zaravayên din ên kurdî, piştî kurmancî',
  'about.makerTitle': 'Kî Hevalo çêdike',
  'about.makerBody': 'Hevalo berhemeke Zagrosian e.',
  'about.creditsTitle': 'Spas û lîsans',
  'about.creditsLead': 'Hevalo karê kesên din jî bi kar tîne, bi van lîsansan:',
  'about.credits.icons': 'Phosphor Icons (MIT License)',
  'about.credits.art': 'Paşxane û îkonên Firoşgehê û zeliqokên wêneyan ji aliyê Hevalo ve hatine çêkirin.',
  'faq.kicker': 'Pirs',
  'faq.title': 'Berî ku tu dest pê bikî',
  'faq.lead': 'Pirsên ku mirov herî zêde dipirsin.',
  'faq.all': 'Hemû pirs',
  'faq.what.q': 'Hevalo çi ye?',
  'faq.what.a': 'Cihek e ku tu bi kesên din re fêrî kurdî bibî. Tu di lîstikan de peyvan hîn dibî, bi hevalan re ji bo heman peyvê pêşbaziyê dikî, di lîgeke heftane de bilind dibî û tiştên ku civak dinivîse dixwînî. Pêşî kurmancî.',
  'faq.free.q': 'Bêpere ye?',
  'faq.free.a':
    'Erê: fêrbûna li Hevalo bêpere ye, û malper tiştekî nafiroşe. Her roj ji her lîstikê gerek bêpere heye, û beşdarbûna lîstika hevalekî her tim bêpere ye. Endamên Hevalo+ çiqas ku bixwazin dilîzin, wek mêvandar jî. Zêr, diravê Hevalo yê taybet, li firoşgehê tê xerckirin. Endamên Hevalo+ dema ku fêr dibin wê qezenc dikin, û her kesê 18 salî û mezintir dikare wê di sepana Hevalo ya li ser telefona xwe de bikire. Hevalo+ jî li wir tê firotin, bi Zêrên mehane, diyarî û hîn bêtir.',
  'faq.kurdish.q': 'Hevalo kîjan kurdî hîn dike?',
  'faq.kurdish.a': 'Pêşî kurmancî: kursa yekem wê bi alfabeya latînî hîn dike. Peyvên Hevserwa bi soranî jî tê lîstin, tevahiya navrûyê bi soranî jî heye, û kursên bi zaravayên din ên kurdî jî dê werin.',
  'faq.account.q': 'Tomar pêwîst e?',
  'faq.account.a': 'Ji bo nêrînê na. Tu dikarî sepanê bê tomar biceribînî, û ferhenga li ser vê malperê ji her kesî re vekirî ye. Ji bo heval, peyam, şandî û firoşgehê tomareke bêpere divê.',
  'faq.friends.q': 'Ez çawa bi hevalên xwe re dilîzim?',
  'faq.friends.a': 'Pêşbaziya Peyvan, Pêşbaziya Serwayan an lîstikeke çîrokê dest pê bike û hevalê xwe jê vexwîne, an koda lîstikê pê re parve bike: ew Lîstik › Bi kodekê beşdar bibe vedike û kodê dinivîse. Lîstikên rêzkirî ji bo pileya te ya di her lîstikê de tên hejmartin, û XP-ya te ya heftane dikeve rêzbendiyeke ku hevalên te jî tê de ne.',
  'faq.app.q': 'Ez jixwe dikarim sepanê daxim?',
  'faq.app.a': 'Hîn na. Hevalo ji bo iPhone û Android di rê de ye. Heta hingê tu dikarî li vir bigerî û ferhengê bi kar bînî.',
  'faq.progress.q': 'XP, lîg û Zêr çi ne?',
  'faq.progress.a':
    'XP tiştê ku tu ji wane, dubarekirin, çîrok û lîstikên ku bi kesên din re serhêl tên lîstin bi dest dixî ye (piraniya lîstikên ku bi tenê, û hemû yên ku li ser yek telefonê tên lîstin, XP nadin). Heke tu beşdarî lîgên heftane bibî, ew te dixe komeke heta 20 fêrxwazan. Her hefte yên li serê tabloyê, heke armanca heftane bi cih anîbin, astekê bilind dibin, û hinek ji yên ku negihîştinê dadikevin. Şeş ast hene, ji Dilopê heta Okyanûsê, û ji du astên pêşîn kes danakeve. Lîg ne pêwîst in, û tu dikarî di Mîhengan de ji wan derkevî. Zêr diravê Hevalo yê taybet e ji bo tiştên wek paşxaneyên profîlê, û bi pere nayê guhertin.',
  'faq.heritage.q': 'Ez ji kurdî tê digihîjim lê baş pê naaxivim. Hevalo ji bo min e?',
  'faq.heritage.a':
    'Erê, gelek kes tam ji wir dest pê dikin. Lîstina bi peyvên ku tu nîvco dizanî rêyeke baş e ku kurdiya ku te bihîstiye bibe kurdiyeke ku tu bi kar tînî, bi leza xwe.',
  'faq.research.q': 'Gelo Hevalo li ser lêkolînan hatiye avakirin?',
  'faq.research.a':
    'Li ser lêkolînên li ser bîr û fêrbûna zimanan, erê, û em dibêjin çawa. Wane ji te dixwazin ku tu bînî bîra xwe, ne ku dîsa bixwînî, û tiştên ku te şaş kirine dîsa dipirsin; dubarekirin tiştên ku te bersiv dane piştî navberekê vedigerîne, û li ku hebin tomarkirinên axêverên zikmakî tên lêdan. Piraniya wan lêkolînan li ser zimanên din bûn, û tu sepan bi tena serê xwe kesî nake ku bi herikbarî biaxive.',
  'faq.languages.q': 'Ez dikarim Hevalo bi zimanê xwe bi kar bînim?',
  'faq.languages.a': 'Navrû bi kurmancî, soranî, îngilîzî, holendî, almanî, spanî, fransî, swêdî, tirkî, erebî û farisî heye. Yekê ji Mîhengên sepanê an li binê vê rûpelê hilbijêre.',
  'faq.data.q': 'Daneyên min çi dibin?',
  'faq.data.a': 'Kesên di bin 18 saliyê de tu caran reklaman nabînin, û di dersan de jî qet reklam tune. Em te di sepan û malperên din de naşopînin, û daneyên te tu caran nayên firotin. Ji Mîhengan tu dikarî kopiyekê bixwazî an tomara xwe jê bibî.',
  'faq.who.q': 'Kî Hevalo çêdike?',
  'faq.contact.q': 'Ez çawa dikarim bi we re têkilî daynim?',
  'faq.contact.a': 'Bi e-nameyê ji me re binivîse: {email}. Tu dikarî bi yek ji van zimanan binivîsî: {languages}.',
  'faq.contact.write': 'E-nameyekê binivîse',

  // How Hevalo teaches. Each finding says no more than its study does (teaching/principles.ts).
  'teach.kicker': 'Zanista fêrbûnê',
  'teach.title': 'Hevalo çawa hîn dike',
  'teach.lead': 'Waneyên Hevalo li ser encamên lêkolînên li ser bîr û fêrbûna zimanan hatine avakirin. Ji bo her yekê, ev rûpel dibêje lêkolînê çi dîtiye, Hevalo çi dike, û tu dikarî lêkolînan bi xwe li ku bixwînî. Di dawiyê de tiştên ku em angaşt nakin hene.',
  'teach.contents': 'Li ser vê rûpelê',
  'teach.found': 'Lêkolînê çi dîtiye',
  'teach.does': 'Hevalo çi dike',
  'teach.read': 'Lêkolînan bixwîne',
  'teach.retrieval.title': 'Bersivê bîne bîra xwe, dîsa nexwîne',
  'teach.retrieval.found1': 'Di lêkolînekê de, xwendekarên ku nivîsek dîsa xwendin piştî pênc xulekan di ceribandinê de baştir bûn. Lê di ceribandinên paşê de, yên ku li ser nivîsê hatibûn ceribandin gelek bêtir bi bîr anîn.',
  'teach.retrieval.found2':
    'Lêkolîneke li ser 118 gotarên weşandî dît ku ceribandinên rahênanê ji dîsa xwendinê, û ji hemû rêyên din ên ku pê re hatin berhevkirin, bêtir alîkariya fêrbûnê kirin.',
  'teach.retrieval.does1': 'Her rahênanek di waneyê de bersivê ji te dixwaze (ku tu wê hilbijêrî, li hev bînî, wergerînî an binivîsî) ne ku tu dîsa bixwînî.',
  'teach.retrieval.does2': 'Bersivên pirbijarde di her danişînê de tên tevlihevkirin, ji ber vê yekê cihê bersiva rast tiştekî eşkere nake.',
  'teach.retrieval.does3': 'Danişînên dubarekirinê tiştên ku te di waneyan de bersiv dan dîsa ji te dipirsin.',
  'teach.spacing.title': 'Piştî navberekê vegere',
  'teach.spacing.found1': 'Lêkolîneke li ser 317 ceribandinan dît ku belavkirina xwendinê li ser demê ji kirina wê bi carekê baştir e, û çiqas dirêjtir divê tiştek di bîra te de bimîne, navbera herî baş di navbera danişînan de ewqas dirêjtir dibe.',
  'teach.spacing.found2':
    'Lêkolîneke li ser 37 xebatên fêrbûna zimanê duyem piştrast kir ku navber li wir jî alîkar e, bi qasên cuda ji bo beşên cuda yên zimên, fêrxwazên cuda û çalakiyên cuda.',
  'teach.spacing.does1': 'Tiştê ku tu di waneyê de bersiv didî dibe tiştekî ji bo dubarekirinê. Heke bersiva te rast be, piştî rojekê vedigere, paşê piştî şeş rojan, paşê piştî navberên dirêjtir û dirêjtir. Heke şaş be, piştî rojekê vedigere.',
  'teach.spacing.does2': 'Tiştek tenê wê demê dûrtir diçe ku dubarekirin bi rastî piştî navberekê be: di rojeke paşê de li gorî salnameya te, gava dema wê hatibe an jî bi kêmanî nîvê rê derbas bûbe. Heman êvarê dîsa kirina waneyekê wek navber nayê hejmartin.',
  'teach.spacing.does3': 'Rûpela Fêrbûnê nîşan dide ka çend tişt ji bo dubarekirinê li benda te ne.',
  'teach.spacing.does4': 'Di waneyên bi rahênanên axaftinê de, bersivên te yên axaftinê naçin nav plansaziyê. Tenê te ew nirxandin, loma nikarin jê re bibêjin çi di bîra te de maye.',
  'teach.spacing.does5':
    'Plansazî rêzikên neguhêr dişopîne, rêbazeke bi navê SM-2. Di lêkolînekê de, modeleke ku bi dîroka rahênanên fêrxwazan hatibû perwerdekirin pir baştir ji rêzikên neguhêr pêşbînî kir ka ew ê çi bi bîr bînin. Hevalo modeleke wiha bi kar nayîne.',
  'teach.again.title': 'Heta ku nû be, dîsa bipirse',
  'teach.again.found1':
    'Di lêkolîneke li ser peyvên zimanê duyem de, fêrxwazên ku her peyv di danişînekê de pênc an heft caran anîn bîra xwe, di ceribandinên heta çend hefteyan paşê de ji yên ku yek an sê caran anîn bîra xwe bêtir xal girtin.',
  'teach.again.found2': 'Heman lêkolînê dît ku, li gorî her xulekê, yek car anîna peyvê bîrê ya herî bibandor bû.',
  'teach.again.does1': 'Gava tu di waneyekê an dubarekirinekê de tiştekî şaş dikî, ew nêzîkî sê rahênanan paşê vedigere, dema ku bersiva rast hîn nû ye.',
  'teach.again.does2': 'Ceribandina duyem rahênan e: ew xal, XP an plansaziya dubarekirina te naguherîne.',
  'teach.again.does3': '“Xwe biceribîne” ya alfabeyê jî tîpên ku tu şaş dikî bi heman awayî vedigerîne.',
  'teach.again.does4': 'Ev careke din e, ne pênc an heft car.',
  'teach.feedback.title': 'Şaşî agahî ne',
  'teach.feedback.found1': 'Lêkolîneke li ser 33 xebatan dît ku rastkirina şaşiyan bi giştî bandoreke navîn li ser fêrbûna zimanê duyem kir.',
  'teach.feedback.found2': 'Lêkolînên li ser fêrbûna ji şaşiyan dibînin ku şaşîkirin û paşê dîtina rastkirinê alîkariya fêrbûnê dike, û ku cihên bê pest, ku şaşî tê de serbest e, mirovan han didin ku beşdar bibin.',
  'teach.feedback.does1': 'Piştî her bersivê tu dibînî ka rast bû an na. Heke ne rast bû, tu bersiva xwe li tenişta bersiva rast dibînî.',
  'teach.feedback.does2': 'Şaşiyeke biçûk, wek e li şûna ê, “hema hema” tê gotin û dîsa tê hejmartin. Rahênaneke rastnivîsê dikare her tîpekê bihejmêre, ji ber ku e û ê peyvên cuda çêdikin.',
  'teach.feedback.does3': 'Li ku axêverekî zikmakî kurdiya rahênanekê tomar kiribe, tu dikarî yekser piştî bersiva xwe lê guhdarî bikî.',
  'teach.feedback.does4': 'Di dawiya waneyê de tu dibînî çi divê tu dîsa lê binêrî, bi bersivên rast.',
  'teach.voices.title': 'Dengên kurdî yên rastîn bibihîze',
  'teach.voices.found1':
    'Lêkolîneke li ser 79 xebatan dît ku perwerdeya guhdarîkirinê bi dengên cuda têgihîştina fêrxwazan a dengên zimanê duyem baştir kir, û ku ev pêşketin domiya.',
  'teach.voices.found2':
    'Lêkolîneke li ser 77 xebatan dît ku hînkirina bilêvkirinê herî baş dixebite gava fêrxwaz dengên taybet bi baldarî dibêjin. Bandora wê li ser axaftina xwezayî kêmtir zelal e.',
  'teach.voices.does1': 'Hevalo amûreke xwe heye ji bo tomarkirina axêverên zikmakî dema ku tîp û hevokên waneyan dibêjin. Wane van tomarkirinan di rahênanên guhdarîkirinê de, li ser kartên lihevanînê û piştî bersiva te lê didin.',
  'teach.voices.does2': 'Di waneyên ku rahênanên guhdarîkirinê tê de hene, bişkokeke hêdîtir heye ku tomarkirinê bi leza 0.75× lê dide.',
  'teach.voices.does3':
    'Di waneyên ku rahênanên axaftinê tê de hene, tu xwe tomar dikî, tomara xwe li kêleka ya zikmakî dibihîzî, û biryar didî ka tu çiqas nêzîk bûyî.',
  'teach.voices.does4': 'Alfabe peyvên wek kur û kûr, an ker û kêr, li kêleka hev datîne, da ku tu fêr bibî dengdêra ku peyvê diguherîne bibihîzî.',
  'teach.voices.does5': 'Li ku derê hîn tiştek nehatibe tomarkirin, wane tiştekî lê nade. Alfabe ji bo tîpekê dengê komputerê bi kar tîne heta ku axêverekî zikmakî wê tomar bike, û vê yekê dibêje.',
  'teach.voices.does6': 'Niha ji bo her tîpekê, peyvekê an hevokekê tenê tomarkirinek heye, loma wane hîn wan gelek dengên cuda yên ku perwerdeya guhdarîkirinê bi kar anîn nadin te. Hîn rahênan jî tune ye ji bo gotina dengên taybet, wek ê û e: cotên alfabeyê ji bo bihîstina wan in.',
  'teach.rewards.title': 'Xelatên ku alîkariya fêrbûnê dikin',
  'teach.rewards.found1': 'Lêkolîneke li ser 128 xebatan dît ku xelatên berbiçav ên ku tenê ji bo kirin an qedandina karekî dihatin hêvîkirin, dilxwaziya mirovan bi xwe ya ji bo wî karî kêm kir. Li ser vê lêkolînê hîn gotûbêj heye, loma em wê wek hişyariyekê dibînin, ne wek rêgezekê.',
  'teach.rewards.found2': 'Di lêkolînên li ser hêmanên lîstikê di perwerdeyê de, lîstikkirina fêrbûnê bandorên erênî yên biçûk li ser fêrbûnê kir.',
  'teach.rewards.does1': 'Her ders sê dilan dide te, û tenê bersiva yekem a şaş dilekî dibe; ceribandina duyem û pûana ku tu bi xwe didî axaftina xwe qet nabin. Dil xilas bibin jî ders li te nayê girtin: dersê ji nû ve dest pê kirin her tim belaş e, û şerbetek ji qutiyên erkên te yên rojane, ku qet bi pere nayê firotin, dilên te li cihê lê mayî dîsa tije dike.',
  'teach.rewards.does2': 'Zêrê rojane waneyekê an dubarekirineke qedandî dixwaze: vekirina sepanê ne bes e, û rojeke winda wî venagerîne destpêkê. Lê dîsa jî ew xelatek e ji bo qedandina tiştekî, ji wî cureyî ku hişyariya li jor li ser diaxive. Zêr tenê ji bo xuyabûna profîla te an ji bo diyariyekê ji hevalekî re tê bikaranîn, tu caran ne ji bo tiştekî di waneyê de.',
  'teach.rewards.does3': 'Rêze dibexşînin. Wanaya te ya yekem du cemidandinên rêzeyê dide te, û her pênc wane an dubarekirinên ku tu diqedînî yeke din didin; cemidandinek rojeke winda vedigire. Rêzeya te ya herî dirêj û rojên ku tu fêr bûyî li ser profîla te dimînin gava rêzeyek diqede.',
  'teach.rewards.does4': 'Lîgên heftane ne pêwîst in. Tu dikarî di Mîhengan de ji wan derkevî, û XP, rêze û pêşketina te her wekî xwe tên hejmartin.',
  'teach.rewards.does5':
    'Tenê endamên Hevalo+ Zêr bi dest dixin: ji erkên rojane, darên baxçeyê xwe, qonaxên rêzeyê, serkeftinên li hember kesên din û çalakiyan, tu carî ne ji dubarekirina waneyekê.',
  'teach.younger.title': 'Ewletir ji bo fêrxwazên ciwan',
  'teach.younger.found1': 'Lêkolînerên ku sepanên 160 zarokên 3 heta 5 salî lêkolîn kirin, di piraniya wan de sêwirana manîpulatîf dîtin: pesta demê, xapandin û karakterên ku pestê li zarokê dikin. Tenê yek ji pêncan bê van tiştan bû.',
  'teach.younger.found2': 'Lêkolîneke li ser ka zarok çawa ji sepanan fêr dibin dît ku ew herî baş fêr dibin gava sepan wan dide ramandin ne tenê pêlkirin, wan mijûl dike ne ku bala wan belav bike, bi jiyana wan ve girêdayî ye, û kesên din tê de hene.',
  'teach.younger.found3':
    'Her du lêkolîn li ser zarokên ji fêrxwazên Hevalo biçûktir bûn; fêrxwazên Hevalo hemû 6 salî an mezintir in. Em wan wek sedemên baldariyê dixwînin, ne wek encamên li ser zarokên mezintir û ciwanan.',
  'teach.younger.does1':
    'Her kes ji bo tomarbûnê meh û sala jidayikbûnê dide. Tomar ji bo kesên 13 salî û mezintir in; zarokekî 6 heta 12 salî bi profîleke zarokan fêr dibe ku dêûbavek di sepana Hevalo de çêdike.',
  'teach.younger.does2':
    'Fêrxwazên di bin 18 salî de bi profîleke taybet dest pê dikin, ku tu carî li ser webê ji her kesî re nayê vekirin, û tiştên ku ew diweşînin tenê ji hevalên wan re tên nîşandan.',
  'teach.younger.does3': 'Biyanî nikarin wan bi navê wan bibînin, û ew tu caran wek heval ji kesî re nayên pêşniyarkirin. Gava kesek wan dişopîne, ji wan re nayê gotin: hevaltî tenê dema ku ew bi xwe jî wî kesî dişopînin dest pê dike.',
  'teach.younger.does4':
    'Ew tenê dema hevalekî ku komê bi rê ve dibe wan lê zêde dike dikevin komekê, û lîg û bîrxistinên rêzeyê girtî dimînin heta ku ew wan vekin.',
  'teach.younger.does5': 'Ji bo her kesî, peyamên taybet û diyarî tenê di navbera hevalan de ne.',
  'teach.limits.title': 'Tiştên ku em angaşt nakin',
  'teach.limits.fluent': 'Tu sepan bi tena serê xwe kesî nake ku bi herikbarî biaxive, Hevalo jî.',
  'teach.limits.pronunciation':
    'Hevalo bilêvkirina te bi xweber nanirxîne. Naskirina axaftinê ji bo kurdî hîn têra xwe ne ewle ye ku fêrxwazekî bi dadperwerî binirxîne, loma di waneyên ku hene de, rahênanên axaftinê dihêlin tu xwe bi tomarkirineke zikmakî re bidî ber hev.',
  'teach.limits.languages':
    'Piraniya van lêkolînan li ser zimanên din bûn, ne li ser kurdî. Hevalo wan li ser kurdî bi kar tîne, û dê wan li gorî encamên fêrxwazên xwe kontrol bike.',
  'teach.limits.numbers': 'Encam ji lêkolînekê heta lêkolîneke din diguherin, û yek ji van lêkolînan Hevalo nepîvaye. Tiştek li vir soz nade ka tu ê çiqas an çiqas zû fêr bibî.',
  'teach.sources.title': 'Çavkanî',
  'teach.sources.lead': 'Hemû lêkolînên ku ev rûpel navê wan tîne, bi tevahî. Sernav wek ku hatine weşandin in, bi îngilîzî.',

  // Who provides Hevalo, the privacy policy and the terms.
  'provider.name': 'Nav',
  'provider.tradingAs': 'bi navê bazirganiyê {name}',
  'provider.address': 'Navnîşan',
  'provider.kvk': 'Hejmara KvK (Odeya Bazirganiyê)',
  'provider.vat': 'Hejmara bacê (VAT)',
  'provider.email': 'E-name',
  'provider.phone': 'Telefon',
  'provider.agentName': 'Nûner',
  'provider.forMembers': 'Ji bo fêrxwazan',
  'provider.forAuthorities': 'Ji bo rayedaran',
  'provider.forCopyright': 'Ji bo mafê nivîskariyê',
  'provider.languages': 'Bi van zimanan binivîse: {languages}',
  'privacy.kicker': 'Nihênî',
  'privacy.title': 'Daneyên te, bi zimanekî sade.',
  'privacy.lead':
    'Hevalo hatiye çêkirin da ku alîkariya te bike ku tu fêrî kurdî bibî, ne da ku te bişopîne. Em reklaman nîşan nadin, daneyên te nafiroşin, û te di sepan û malperên din de naşopînin. Ev rûpel dibêje em çi tomar dikin, çima, heta kengê, û tu dikarî li ser wê çi bikî.',
  'privacy.collect.title': 'Em çi tomar dikin',
  'privacy.collect.account':
    'Tomara te: navnîşana e-nameyê, navê bikarhêner, navê xuyayî, meh û sala ku tu tê de ji dayik bûyî, ziman û qada demê ya te, û şîfreya te, ku tenê bi şêweyekî heşkirî (hash) û nexwendbar tê tomarkirin. Heke tu bi Apple an Google têkevî, ew navnîşana e-nameyê û navê te didin me, û em tomar dikin ka te kîjan tomara xwe ya li cem wan girê daye; ji bo Apple em her wiha mifteyeke şîfrekirî jî diparêzin, da ku dema tu tomara xwe jê dibî em karibin wê girêdanê bi dawî bikin.',
  'privacy.collect.profile':
    'Tiştên ku tu bixwazî lê zêde bikî: çend gotin derbarê xwe de, welat, wêneyê profîlê, etîket, û têkiliya te bi kurdî re, wek ku tu diaxivî an nû dest pê dikî, ku tenê hevalên te dibînin. Hin etîket, wek koka etnîkî, zayend an koma temenê, tiştekî hestyar derbarê te de dibêjin: tu dikarî wan tenê lê zêde bikî heke tu 16 salî an mezintir bî û dema lê zêde dikî razîbûna xwe bidî, û tu dikarî wan her dem rakî.',
  'privacy.collect.content': 'Tiştên ku tu diweşînî û dişînî: şandî, şîrove, peyam, name, wêne û tomarkirinên dengî, û bertek, ecibandin û diyariyên ku tu didî. Wêne bêyî agahiyên xwe yên veşartî, wek cihê ku lê hatine kişandin, tên parastin. Em her wiha tomar dikin ku tu kê dişopînî, kî te dişopîne û te daxwaza şopandina kê kiriye.',
  'privacy.collect.home':
    'Li rûpela “Mal” kîjan şandî ji te re hatine nîşandan: ev 30 rojan tê parastin, da ku tu wan du caran nebînî, û heke tu 18 salî an mezintir bî, ji bo rêza rûpela “Mal” tê hejmartin; em qet nanivîsin ku te çiqas li wan nihêrî. Heke tu 18 salî an mezintir bî, tu hinekî zêdetir şandiyên bi heman etîketan jî dibînî, yên wek wan şandiyên ku tu bertekê nîşanî wan didî, şîroveyê li wan dikî, tomar dikî an dîsa parve dikî. Her wiha tu zêdetir rojên wan kesan dibînî ku te berê bertek nîşanî rojên wan dabû. Herwiha şandiyên ku te gotiye ne balkêş in, û kesên ku te bêdeng kirine an tu dixwazî kêmtir bibînî: ev tên parastin heta ku tu wê vegerînî an tomara xwe jê bibî, da ku tu wan kêmtir bibînî. Ji wan kesan re qet nayê gotin.',
  'privacy.collect.learning':
    'Fêrbûna te: wane, bersiv, XP, rêze, nîşan, encamên lîstikan û baxçeyê te, û cara dawî tu kengê çalak bûyî, ya ku hevalên te wek “serhêl” dibînin.',
  'privacy.collect.security':
    'Ji bo ku tomar ewle bimînin: ji bo her gerok an telefoneke ku tu pê têdikevî nasnameyeke bêserûber, navek ji bo wê ku ji gerok an telefonê tê (wek “Chrome li ser Windows”), heke tu destûrê bidî agahdariyan nîşana wê ya agahdariyan, û dem, navnîşana înternetê û welatê her têketinê. Heta ku tu têketî yî, em rojê carekê şêweyekî heşkirî (hash) yê wê tora ku tu bi kar tînî jî tomar dikin, da ku tomarên ku ketine destê kesekî din an ji bo hîlekirinê tên parvekirin bibînin.',
  'privacy.collect.challenge':
    'Dema ku tu tomarekê çêdikî, şîfreyeke nû dixwazî an agahdariyeke mafê telîfê dişînî, piştî çend têketinên çewt, û berî ders an rahênana din a tomareke ku bersivên wê wek yên bernameyekê xuya dikin, kontroleke otomatîk a kurt piştrast dike ku li wir mirovek heye, ne bernameyek. Pargîdaniya me ya torê wê dike: li hûrguliyên teknîkî yên gerok an telefonê dinêre, wek mîheng û navnîşana înternetê, û ji me re dibêje ka kontrol derbas bû an na. Li ser malperê, gava tu tomarekê çêdikî, ev kontrol tenê piştî ku te meh û sala jidayikbûna xwe dabe dest pê dike.',
  'privacy.collect.other':
    'Dema tu ji me re dinivîsî: navnîşana e-nameyê ya te û tiştê ku te nivîsiye. Dema tu agahdariyeke mafê nivîskariyê dişînî an bersiva yekê didî: tiştên di agahdariyê de, tevî nav, navnîşan, hejmara telefonê û navnîşana e-nameyê ya te, û şêweyekî heşkirî yê navnîşana înternetê ya ku jê hatiye. Dema sepan têk diçe: guhertoya sepanê û ya pergalê û çi xelet çû, bêyî ku tu kî yî.',
  'privacy.collect.guest':
    'Li ser telefonê tu dikarî Hevalo bê tomar, wek mêvan, biceribînî. Mêvan tenê pêşketina fêrbûnê û şêweyekî heşkirî yê nasnameya telefonê diparêze, da ku heman telefon dîsa bigihîje mêvanê xwe; mêvanekî ku 60 rojan nehatibe bikaranîn tê girtin.',
  'privacy.collect.sources':
    'Hin ji van ji kesên din tên: ji Apple an Google dema tu bi wan têdikevî, ji dêûbavekî ku ji bo zarokê xwe profîlekê çêdike, ji fêrxwazên ku tiştekî ku te weşandiye ragihînin, û ji firoşgehên sepanan, ku derbarê kirînan de agahiyê didin me.',
  'privacy.collect.required':
    'Ji bo çêkirina tomarekê navnîşaneke e-nameyê û meh û sala jidayikbûna te lazim in; bêyî wan em nikarin tomarekê çêkin. Her tiştê ku tu li profîla xwe zêde dikî vebijarkî ye.',
  'privacy.why.title':
    'Çima em tomar dikin, û li ser kîjan bingehê',
  'privacy.why.contract':
    'Ji bo ku em Hevalo ji bo te bixebitînin, li gorî peymana me ya bi te re: tomara te, wane û pêşketina te, tiştên ku tu diweşînî û dişînî, hevalên te û nameyên te, bîrxistinên ku tu dixwazî, û her tiştê ku tu dikirî.',
  'privacy.why.interest':
    'Ji bo berjewendiya me ya rewa ku Hevalo ewle be û bixebite: çavdêrî, têbîniyên ewlehiyê, dûrxistina kesên qedexekirî, dîtina hîlekirinê û tomarên xweber, bersivdana e-name û agahdariyên mafê nivîskariyê, û hejmartina giştî ya ka taybetmendî çawa tên bikaranîn, da ku em wan baştir bikin. Em van li hember berjewendiyên te dipîvin, û tu dikarî îtiraz bikî (li jêr binêre).',
  'privacy.why.consent':
    'Tenê bi razîbûna te, ku tu dikarî her dem paşve bikişînî: etîketên hestyar, û têbîniyên berfireh ên ka tu Hevalo çawa bi kar tînî, heke em rojekê wan bixwazin. Ji bo kesên di bin 16 saliyê de yek ji van jî nabe. Profîla zarokekî li ser razîbûna dêûbavê wî ava dibe.',
  'privacy.why.law':
    'Ji ber ku qanûn dixwaze: parastina belgeyên kirînê ji bo bacê, bersivdana fermanên derbasdar ên rayedarên Holendayê an Yekîtiya Ewropayê, û ragihandina naveroka ku destdirêjiya li ser zarokekî an gefeke li ser jiyana kesekî nîşan dide.',
  'privacy.why.age':
    'Temenê te diyar dike ka kî dikare te bibîne û ji te re binivîse, nameyên te diçin ba kê û kî dikare şandiyên te bixwîne. Kesên di bin 13 saliyê de nikarin tomarekê çêkin; li şûna wê, dêûbavek dikare ji bo zarokekî profîlekê çêke (binêre “Zarok”). Cihê ku tu Hevalo lê bi kar tînî jî girîng e: em welatê ku te herî dawî Hevalo jê bi kar aniye, wekî ku girêdana te ya înternetê nîşan dide, digel tomara te diparêzin. Li cihê ku qanûna wî welatî dixwaze, hin beşên Hevalo tenê di temenekî mezintir de vedibin û dibe ku ji bo çêkirina tomarekê temenekî mezintir pêwîst be. Li çend eyaletên Amerîkayê yên ku qanûna wan vê dixwaze, em eyaletê jî diparêzin, û li wir Hevalo tenê ji bo fêrbûnê ye.',
  'privacy.why.never':
    'Em daneyên te tu caran ji bo reklamê bi kar naynin, tu caran wan nafiroşin û tu caran ji bo kesekî din dosyayekê li ser te amade nakin.',
  'privacy.object.title': 'Mafê te yê îtirazê',
  'privacy.object.body':
    'Li cihê ku em xwe dispêrin berjewendiya xwe ya rewa, tu dikarî her dem, ji ber sedemên ku bi rewşa te ve girêdayî ne, bi nivîsandina ji me re îtiraz bikî. Wê demê em dev jê berdidin, ji bilî heke sedemên me yên mecbûrî hebin ku ji yên te girantir in, wek ku kesekî qedexekirî venegere, an heke ji bo dozeke hiqûqî daneyan hewce bikin.',
  'privacy.auto.title': 'Biryarên xweber',
  'privacy.auto.pictures':
    'Her wêne berî ku kesekî din wî bibîne ji aliyê xizmeteke zekaya çêkirî ve tê kontrolkirin; tenê wêne ji xizmetê re tê şandin, tu caran ne ku tu kî yî. Wêneyê ku ew bi îhtîmaleke mezin an bi teqezî li dijî rêzikan dibîne, bêyî ku mirovek lê binêre tê redkirin; gava ew ne bawer be, mirovek biryarê dide. Heke redkirin xweber bûbe, ev ji te re tê gotin, û tu dikarî bixwazî ku mirovek dîsa lê binêre.',
  'privacy.auto.words':
    'Peyamên taybet, axaftinên koman, name, navên koman û peyvên ku di lîstikan de tên nivîsandin di parzûneke peyvan re derbas dibin, ku çêran û lîsteyeke kurt a peyvên zayendî bi kurdî, îngilîzî, swêdî, tirkî, erebî û farisî vedişêre. Yê ku wan dubare bi kar bîne tê bêdengkirin: pêşî ji bo saetekê, paşê ji bo rojekê, û di dawiyê de ji bo her tim. Name an peyamek bi peyveke zayendî, an yek ku parzûn girtibe û ji kesekî di bin 18 saliyê de re diçe, her wiha nîşanî çavdêrekî tê dayîn. Name nikare hejmara telefonê, navnîşana e-nameyê, girêdanek an navekî medyaya civakî hilgire; di sohbeteke taybet an komeke ku kesekî di bin 18 saliyê de tê de be, peyameke bi yekê ji van tê rawestandin û, li şûna ku bigihîje, nîşanî çavdêrekî tê dayîn. Şandî, şîrove û peyam ji bo spamê jî tên kontrolkirin.',
  'privacy.auto.limits':
    'Hin sînor bi xweber dixebitin: weşandina pir bilez tomarekê ji bo saetekê bêdeng dike, û spama dubare wî ji bo rojekê radiwestîne. Wêneyê ku sê fêrxwaz di nav rojekê de ragihînin, heta ku mirovek lê binêre tê veşartin. Kirîneke Zêr a ku dişibe xirabbikaranînê, wek gelek kirînên di nav saetekê de, tê rawestandin heta ku mirovek lê binêre.',
  'privacy.auto.accounts':
    'Ji bo dîtina tomarên xweber û yên ku hîle dikin, em li nîşanan dinêrin, wek bersivên ewqas bilez ku mirov nikare bide, saetên ku tomarek tê de çalak e û çend tomar heman amûrê bi kar tînin. Ev nîşan tomarekê nîşan dikin da ku mirovek kontrol bike, û dikarin jê bixwazin ku berî ders an rahênana xwe ya din kontrola otomatîk a kurt derbas bike; ew bi serê xwe tu carî tomarekê asteng nakin û ceza nakin. Tomarek an têketineke nû ya ku bi zelalî bi kesekî qedexekirî re li hev tê, bi xweber tê redkirin; gava hevhatin ne zelal be, mirovek biryarê dide. Bi heman awayî, mezinek ku diyariyan dide çend fêrxwazên di bin 18 saliyê de yên ji derveyî malbata xwe, an gelek caran dide heman kesî, tê nîşankirin da ku çavdêrek lê binêre.',
  'privacy.auto.review': 'Tu dikarî her dem bixwazî ku mirovek biryareke xweber binirxîne, wek ku di Mercan de hatiye ravekirin.',
  'privacy.visibility.title': 'Kî çi dibîne',
  'privacy.visibility.profile':
    'Tu hildibijêrî ka kî profîla te dibîne: fêrxwazên Hevalo, tenê heval, an tu kes. Ji bo mezinan ya standard “Fêrxwazên Hevalo” ye. Profîla fêrxwazekî di bin 18 saliyê de bi “Tenê heval” dest pê dike: di bin 16 saliyê de tenê heval an tu kes dikarin wê bibînin, û ji 16 saliyê pê ve ciwan dikare “Fêrxwazên Hevalo” hilbijêre, piştî ku em rave dikin ev tê çi wateyê. Hevalên te dibînin ka tu serhêl î. Koda te ya hevaltiyê girêdaneke profîla te digire: yê ku wê skan bike, profîla te bi qasî ku mîhenga te destûr dide dibîne û dikare te bişopîne. Du kesên ku hevdu dişopînin heval in. Kesê ku profîla te dibîne, her wiha dibîne ka kî te dişopîne û tu kê dişopînî; kesên di bin 18 saliyê de li wir tenê ji hevalên xwe re tên nîşandan. Tu dikarî her gav şopînerekî derxî, û jê re nayê gotin.',
  'privacy.visibility.posts':
    'Şandiyên civakê yên fêrxwazên 18 salî û mezintir dikarin ji aliyê her kesî ve, bêyî tomar jî, werin xwendin. Heke tomara te taybet be, tenê kesên ku te qebûl kirine dikarin şandiyên te bixwînin; yên din tenê nav, wêne, çend gotinên te yên derbarê xwe de û hejmarên te dibînin. Şîroveya ku tu li bin şandiya kesekî din dinivîsî, her kesê ku wê şandiyê dixwîne dikare bixwîne. Tiştên ku fêrxwazên di bin 18 saliyê de dinivîsin tenê ji wan û hevalên wan re tên nîşandan. Peyam û name tenê diçin ba kesên ku tu ji wan re dişînî. Gava tu şandiyekê ji nû ve biweşînî, hevalên te navê te pê re dibînin, û ew li ser profîla te ye heta ku tu wê vegerînî.',
  'privacy.visibility.mentions':
    'Gava kesek di profîlekê, şandiyekê, şîroveyekê an axaftinekê de @navê te binivîse, ew dibe girêdanek ber bi profîla te ve. Di Mîhengan de tu hildibijêrî ka kî dikare vê bike: her kes, tenê heval an tu kes. Her wiha tu dikarî navê xwe ji profîlekê, şandiyekê an şîroveyekê tenê derxî. Behsa kesên di bin 18 saliyê de tenê hevalên wan, an kesên di heman axaftin an komê de, dikarin bikin.',
  'privacy.visibility.day': 'Roja min a di sepana telefonê de 24 demjimêran tê dîtin: heta 18 saliyê hevalên te wê dibînin, û ji 18 saliyê û pê ve her kesê ku tomara wî heye, heke tu tenê hevalan hilnebijêrî. Heke her kes dikare wê bibîne, ew dikare li rûpela “Mal” di navbera şandiyan de jî derkeve pêşberî mezinên ku te naşopînin. Ji wê dirêjtir tenê hevalên te wê dibînin, heke tu wê wekî bîranîn li ser profîla xwe bihêlî. Tu hildibijêrî kî dikare bertekê nîşanî wê bide. Gava tu bi rûyê xwe bertekê nîşanî roja kesekî didî, tenê ew kes wê dibîne. Li ser şandiyekê tenê kesê ku ew nivîsandiye û hevalên te rûyê te dibînin; yên din tenê emojiyê û hejmarê dibînin. Di axaftinekê an komekê de her kesê ku tê de ye berteka te dibîne, lê tenê hevalên te rûyê te dibînin, û ji 18 saliyê û pê ve mezinên din ên ku tê de ne jî. Em tu carî naskirina rûyan bi kar naynin.',
  'privacy.visibility.rankings':
    'Rêzbendî navê bikarhêner, wêneyek û xalek nîşan didin: XP ya vê hefteyê, ya vê demsalê, an hemû XP ya ku heta niha hatiye qezenckirin. Rêzbendiya her kesî û ya welatekî bêyî tomar jî tên dîtin, û tenê mezinên ku profîla wan ji fêrxwazên Hevalo re xuya ye nîşan didin; heval hev du di rêzbendiya hevalan de dibînin, û yên din ên di lîga te ya heftane de navê te yê bikarhêner û XP ya te dibînin. Fêrxwazên di bin 18 saliyê de tenê heke bi xwe lîgê vekin di lîgeke heftane de cih digirin, û li wir yên ku ne hevalên wan in navê wan ê bikarhêner nabînin. Her kes, tîma Hevalo jî, bi heman rêzikan tê rêzkirin. Heke tu Lîgên heftane di Mîhengê de bigirî, tu di tu rêzbendiyê de nayî nîşandan; heke profîla te tenê ji hevalan re xuya be, tu tenê di rêzbendiya hevalên xwe de yî, û heke ji tu kesî re xuya nebe, di tu yekê de.',
  'privacy.visibility.games':
    'Di lîstikekê de ku bi kodê ji her kesî re vekirî ye, lîstikvanên din nav û wêneyê te tenê dibînin heke ew hevalên te bin an her kesê ku dilîze mezin be; wekî din tu wek “Lîstikvan” û hejmarek xuya dibî. Lîstikên vekirî yên ku lîstikvan tê de ji hev re dinivîsin tenê ji yek koma temenî re ne: 13 heta 15, 16 heta 17, an mezin; yên din axaftin tê de tune ye û ji her temenî re vekirî ne. Di tu lîstikê de hejmarên telefonê, navnîşanên e-nameyê, girêdan û navên medyaya civakî nayên nivîsîn.',
  'privacy.visibility.block': 'Tu dikarî her kesî asteng bikî. Kesê ku tu asteng dikî êdî nikare te bibîne an bi te re têkilî deyne.',
  'privacy.safety.title': 'Ewlehî',
  'privacy.safety.body':
    'Çavdêr tiştên ku fêrxwaz ragihînin û tiştên ku kontrolên xweber nîşan dikin kontrol dikin. Wêneyekî redkirî heta şeş mehan bi taybetî tê hilanîn, da ku tu karibî bixwazî ku dîsa lê were nêrîn, paşê tê jêbirin. Wêneyek ku dibe ku destdirêjiya zayendî ya li ser zarokekî nîşan bide, tu caran nîşanî kesî nayê dayîn: wek delîl bi taybetî tê hilanîn, û gava çavdêrek wê piştrast bike, tomar ji bo her tim tê girtin û rêveberê me yê herî payebilind, wek ku qanûn dixwaze, wê ji rayedaran re radigihîne.',
  'privacy.safety.messages':
    'Tîma me ya ewlehiyê dikare nameyekê an peyameke taybet tenê bixwîne gava kesekî ji axaftinê ew ragihandibe, gava kontroleke ewlehiyê ya xweber ew nîşan kiribe, an jî ji ber sedemeke taybet a ewlehiyê an qanûnî, wek zarokekî di xeterê de an daxwazeke rayedaran. Her car ku karmendên me yekê vedikin, ev tê tomarkirin, û tenê rêveberên me yên herî payebilind dikarin vê qeydê bixwînin. Name û peyam qet ji bo tiştekî din nayên xwendin, ji bo reklamê jî na.',
  'privacy.safety.returns':
    'Da ku kesên hatine qedexekirin bi hêsanî venegerin, Hevalo agahiyên heşkirî (hash) yên tomar, têketin û amûrên kesekî qedexekirî an rawestandî diparêze, û tomar û têketinên nû bi wan re dide ber hev. Navnîşaneke înternetê bi tena serê xwe qet têr nake, ji ber ku gelek kes dikarin yek navnîşanê bi hev re bi kar bînin, û gava hevhatinek ne zelal be, mirovek biryarê dide. Ev agahî tenê heta ku qedexe an rawestandin didome tên parastin, heke tomar were jêbirin jî; têbîniyên têketin û amûrên ku ew jê tên, ji bo demên di bin “Em heta kengê tomar dikin” de tên parastin. Dema ku tomara te hatiye rawestandin an qedexekirin, tu dîsa jî dikarî ji wê ekrana ku dema têdikevî dibînî, kopiyeke daneyên xwe daxî an tomara xwe jê bibî.',
  'privacy.children.title':
    'Zarok',
  'privacy.children.teens':
    'Ciwanên 13 heta 17 salî xwedî tomarên xwe ne, bi mîhengên hişktir. Her hevaltiya ciwanekî ew bi xwe dest pê kiriye: kes wan di lêgerînê an di pêşniyarên hevaltiyê de nabîne, û qet ji wan re nayê gotin ku kesek wan dişopîne. Tenê heval dikarin ji wan re peyaman binivîsin, û komeke ku ciwanek tê de be tenê dikare hevalên wî ciwanî bihewîne. Di sohbet û komên wan ên taybet de hejmarên telefonê, navnîşanên e-nameyê, girêdan û navên medyaya civakî tên rawestandin û nîşanî çavdêrekî tên dayîn, û sohbeta wan a yekem û koma wan a yekem nîşeyeke kurt a ewlehiyê nîşanî wan didin. Name û xelekên fêrbûnê yên bi kesên ku ne heval in re, û lîstikên vekirî yên ku lîstikvan tê de ji hev re dinivîsin, di nav yek koma temenî de dimînin: 13 heta 15, 16 heta 17, an mezin; ciwanekî 13 heta 15 salî tenê heke dêûbavekî girêdayî destûrê bide nameyan, hevalên nameyan ên nû dibîne. Rûpela wan a Malê bi “Yên herî nû” vedibe; “Ji bo te” bijartina wan bi xwe ye. Hevalo li gorî saeta ciwanan bi xwe, ji wan re di navbera 21:00 û 07:00an de (di bin 16 saliyê de) an di navbera 22:00 û 07:00an de (ji 16 saliyê pê ve) tu agahdariyan naşîne; di dema xewê de an piştî ku sînorê rojane yê ku dêûbavekî daniye tije bibe jî naşîne, û tu caran nûçe û pêşniyaran naşîne. Ciwanên di bin 16 saliyê de nikarin etîketên hestyar lê zêde bikin. Ciwanek dikare dêûbavekî girê bide; ew dêûbav wê demê dema fêrbûnê, wane, XP û rêzeya wî dibîne, dikare sînorekî rojane û dema xewê diyar bike û peyam, name, weşandin, lîstikên serhêl, şopandina kesan û xerckirina Zêrê bigire, lê tu caran peyam, name, şandî, heval an jî bi kê re diaxive nabîne. Ciwan her gav dibîne ka kîjan dêûbav pê ve girêdayî ne.',
  'privacy.children.profiles':
    'Zarokên di bin 13 saliyê de nikarin tomarekê çêkin. Dêûbavek dikare di sepana Hevalo de ji bo zarokekî 6 heta 12 salî profîleke zarokan çêke, û gava wiya dike razîbûna dêûbav tê tomarkirin; paşê em ji bo piştrastkirinê e-nameyekê ji dêûbav re dişînin, bi girêdanekê ji bo jêbirina profîlê. Li welatên ku qanûna wan temenê tomarê 14 salî datîne, wekî Koreya Başûr û Kanadayê, dêûbav li wir dikarin ji bo zarokekî 13 salî jî profîleke zarokan çêkin. Profîla zarokê tenê van tiştan dihewîne: navekî pêşîn an nasnavek, meh û sala jidayikbûnê, wêneyekî ku ji avatarên Hevalo bi xwe hatiye hilbijartin, fêrbûna zarokê (wane, bersiv, XP, rêze, nîşan û baxçeyê wî), zarok her roj çiqas sepanê bi kar tîne ji bo sînorên dêûbav, herêma demê û zimanê telefona zarokê, da ku sînor li gorî saeta wî bixebitin û sepan bi zimanê wî biaxive, telefonên ku zarok bi wan têketî ye, û, heke dêûbav destûrê bide bîrxistinan, nîşaneke agahdariyan. Hevalo tu caran ji zarokekî navnîşana e-nameyê, hejmara telefonê, wêne, tomarkirina dengî an cih naxwaze, û navnîşana înternetê ya ku zarokek bi kar tîne qet tomar nake.',
  'privacy.children.use':
    'Em van daneyan tenê ji bo fêrbûna zarokê û çavdêriya dêûbavan bi kar tînin. Zarok nikare sohbet bike, biweşîne, hevalan zêde bike, nameyan binivîse an di rêzbendiyan de xuya bibe, û serhêl tenê lîstikên bê axaftin dilîze: lîstikên ku kesek ji malbata zarokê mêvandariya wan dike, ku hevalên mêvandar jî dikarin tê de beşdar bibin, û, heke dêûbavek bihêle, lîstikên ku her kesê kodê wan hebe dikare tê de beşdar bibe. Kesên li derveyî malbatê tenê tevgerên zarokê dibînin, qet nav û wêneyê zarokê nabînin, û kes nikare tiştekî jê re binivîse. Tiştekî din derbarê zarokekî de li derveyî malbatê nayê nîşandan, ji bilî bawernameya ku zarok di dawiya rêyekê de werdigire: her kesê ku hejmara wê hebe dikare wê kontrol bike, û ew tenê navê pêşîn ê zarokê û tîpa yekem a paşnavê wî nîşan dide. Li ser profîla zarokê tu tişt nayê kirîn: zarok tenê dikare bixwaze, û dêûbav biryarê dide. Daneyên zarokan tu caran ji bo reklamê nayên bikaranîn, nayên firotin û bi kesî re nayên parvekirin, ji bilî bi wan pargîdaniyan re ku mêvandariya Hevalo dikin, e-nameyên wê ji dêûbav re dişînin û agahdariyên wê digihînin; ew jî dikarin wan tenê ji bo vî karî ji bo me bi kar bînin.',
  'privacy.children.parents':
    'Dêûbavek dikare her dem di sepanê de fêrbûna zarokê xwe bibîne, hemû daneyên zarokê daxe û profîlê jê bibe; jêbirin her tiştê derbarê zarokê de di cih de radike û nahêle ku tiştekî din were berhevkirin. Profîla zarokê ya ku 12 mehan nehatibe bikaranîn tê jêbirin, piştî ku em mehekê berê e-nameyekê ji dêûbav re bişînin; û dêûbavê ku tomara xwe jê dibe, profîlên zarokên xwe jî pê re jê dibe. Piştî ku profîla zarokekî hat jêbirin, tu tiştê ku zarok kiriye nayê hilanîn, ji bilî belgeyekê ku dêûbav razîbûn daye an paşve kişandiye, bêyî nav û dîroka jidayikbûna zarokê, ji bo sê salan. Ji bo pirs an daxwazên li ser daneyên zarokekî, tu dikarî bi navnîşana e-nameyê an hejmara telefonê ya li serê vê rûpelê xwe bigihînî me.',
  'privacy.processors.lead': 'Çend pargîdanî ji bo Hevalo kar dikin û dikarin daneyên kesane tenê li gorî rêwerzên me bi kar bînin:',
  'privacy.processors.hosting': 'pargîdaniya me ya mêvandariyê, ku rajekar û danegeha me li Dewletên Yekbûyî yên Amerîkayê dimeşîne;',
  'privacy.processors.network':
    'pargîdaniyeke torê, ku malperê digihîne, wêne û tomarkirinan hiltîne û kontrola ku tomarbûnên otomatîk dûr dixe dimeşîne, li ser rajekarên li seranserê cîhanê;',
  'privacy.processors.email': 'pargîdaniyeke e-nameyê, ku e-nameyên me dişîne û yên ku ji me re tên distîne, li Dewletên Yekbûyî;',
  'privacy.processors.push': 'xizmetên ku agahdariyan digihînin telefonan, li Dewletên Yekbûyî; agahdariya peyamekê dibêje kê ew nivîsiye û peyvên wê yên pêşîn nîşan dide;',
  'privacy.processors.ai': 'pargîdaniya zekaya çêkirî ya ku xizmeta wê wêneyan kontrol dike, li Dewletên Yekbûyî, û tenê wêne jê re tê şandin.',
  'privacy.processors.transfers':
    'Ev pargîdanî navnîşanên înternetê dibînin da ku rûpel û peyaman bigihînin, û dibe ku wan demeke kurt di têbîniyên xwe de bihêlin. Li cihê ku dane ji Qada Aborî ya Ewropayê derdikevin, ew bi xalên peymanê yên standard ên Komîsyona Ewropayê tên parastin, an jî, heke pargîdanî li gorî wê hatibe pejirandin, bi Çarçoveya Nihêniya Daneyan a di navbera YE û DYA-yê de. Ji me bipirse û em ê navên van pargîdaniyan ji te re bibêjin û kopiyeke tedbîrên parastinê ji te re bişînin.',
  'privacy.processors.own':
    'Dema tu bi Apple an Google têdikevî, ji firoşgehên wan ên sepanan dikirî an li ser telefonên wan agahdariyan distînî, ew bi xwe biryarê didin ka bi daneyan çi dikin; polîtîkayên wan ên nihêniyê derbas dibin.',
  'privacy.processors.authorities':
    'Em daneyên kesane tenê gava qanûna Holendayê an ya Yekîtiya Ewropayê wiya bixwaze didin rayedaran. Daxwazeke ji cihekî din pêşî li gorî wê qanûnê tê kontrolkirin, û heke li gorî wê nebe tê redkirin. Em tu caran daneyên kesane nafiroşin û wan nadin reklamkeran an bazirganên daneyan.',
  'privacy.storage.title': 'Hevalo çi li ser amûra te hiltîne',
  'privacy.storage.body':
    'Hevalo tu cookie danayne û tu amûrên reklamê an şopandinê bi kar nayne. Geroka an telefona te tenê tiştên ku Hevalo hewce dike da ku ji bo te bixebite diparêze: têketina te; piştî ku tu têkevî, nasnameyeke amûrê ya bêserûber, da ku amûra te nas bike û te ji têketinên ji amûrên nû hişyar bike; mîhengên te, wek ziman, xuyang û deng; reşnivîsên ku te hîn neşandine; lêgerînên te yên dawî; û têbîniyên wek kîjan şîretan te berê dîtine. Li ser telefonê, têketin û nasnameya amûrê di embara ewle ya telefonê de tên parastin, û waneyên ku tu daxî li ser telefonê dimînin da ku bê înternetê jî bixebitin. Heke tu nameyan li ser ekrana sereke ya telefona xwe nîşan bidî, ew beş mifteyeke xwe ya taybet diparêze ku tenê dikare nameya ku nîşan dide bixwîne. Tiştek ji van nayê parvekirin, û tu dikarî wan di mîhengên geroka an telefona xwe de paqij bikî. Heke kesek di dema çêkirina tomarê de bibêje ku ew di bin 13 saliyê de ye, gerok an telefon vê yekê 30 rojan bi bîr tîne, da ku çêkirina tomarê ji wî re girtî bimîne; ev nîşe li ser amûrê dimîne.',
  'privacy.processors.title':
    'Kî ji bo me bi daneyan re dixebite',
  'privacy.permissions.title': 'Destûr',
  'privacy.permissions.body':
    'Li ser telefonê, Hevalo tenê gava tu tiştekî tomar dikî mîkrofona te dixwaze, tenê gava tu wêneyekî hildibijêrî wêneyên te, û tenê gava tu kamerayê vedikî da ku wêneyekî an vîdyoyekê bikişînî an koda hevaltiyê skan bikî kameraya te. Piştî waneyekê an ji Mîhengan dipirse ka dikare agahdariyan ji te re bişîne, û heke tu bibêjî na, her tiştê din wekî xwe dixebite. Ew tu caran cihê te an lîsteya têkiliyên te naxwaze.',
  'privacy.payments.title': 'Dayîn',
  'privacy.payments.body':
    'Zêr û Hevalo+ tenê di sepana Hevalo ya li ser telefona te de, ji kesên 18 salî û mezintir re tên firotin, û tu bi firoşgeha sepanan a telefona xwe didî, li gorî merc û rêzikên wê yên nihêniyê. Hevalo agahiyên karta te qet nabîne û tomar nake. Firoşgeha sepanan tenê tiştê ku ji bo dayîna tiştê te kirî lazim e ji me re dibêje: ew çi bû, kengê bû û gelo pereyê wê hat vegerandin an na.',
  'privacy.retention.title':
    'Em heta kengê tomar dikin',
  'privacy.retention.account': 'Tomar, profîl û tiştên ku tu diweşînî: heta ku tu wan an tomara xwe jê bibî. Peyama ku tu paşve dikişînî yekser ji axaftinê winda dibe, lê ji bo tîma me ya ewlehiyê veşartî tê parastin heta ku bi tomara te re, an di axaftineke taybet de bi tomara kesê din re, were jêbirin.',
  'privacy.retention.day':
    'Tiştên ku tu li Roja min parve dikî: 30 roj, piştî roja yekem tenê ji bo te, da ku tu hîn jî karibî ji wan bîranînekê çêkî. Bîranîn û rûyên ku tu ji bo bertekan dihêlî: heta ku tu wan an tomara xwe jê bibî.',
  'privacy.retention.deletion':
    'Jêbirina tomara te bi demeke bêhnvedanê ya 14 rojan dest pê dike; heke tu di wê demê de dîsa têkevî, jêbirin tê betalkirin. Piştî wê, agahiyên te yên kesane, tiştên ku te weşandine û axaftinên te tên jêbirin, ji bo kesên ku tu bi wan re axivîbûyî jî. Dîroka fêrbûna te bêyî nav, navnîşana e-nameyê an tiştekî ku te nivîsiye dimîne, û têbîniyên çavdêriyê heta ku ji bo ewlehiyê hewce bin dimînin. Navê te yê bikarhêner, û navekî te yê berê ku hîn ji bo te dihat parastin, heta 60 rojan tê parastin, bêyî ku bi tiştekî din ve girêdayî be, da ku kes nikaribe wî bigire û xwe wek te nîşan bide.',
  'privacy.retention.security':
    'Têbîniyên têketinê: 90 roj, an salek ji bo tiştekî gumanbar, û navnîşana înternetê ya di wan de 30 roj. Amûrek: 180 roj piştî têketina wê ya dawî. Têbîniyên rojane yên torê: 90 roj. Ev têbîniyên ewlehiyê piştî jêbirina tomarekê jî heta dawiya demên xwe dimînin, da ku fêrxwazên din werin parastin.',
  'privacy.retention.safety':
    'Wêneyekî redkirî: heta şeş mehan. Nameyek an peyamek ku kontroleke ewlehiyê ya xweber nîşan kiribe: heta salekê piştî biryara li ser dosyaya wê, an heta jêbirina tomara te, heke ew zûtir be. Agahiyên ku nahêlin kesekî qedexekirî vegere: heta ku qedexe an rawestandin didome. Wêneyek ku dibe ku destdirêjiya zayendî ya li ser zarokekî nîşan bide: salekê piştî biryara li ser dosyaya wê, û dirêjtir tenê heta ku qanûn an lêkolînek wiya dixwaze, û em vê qeyd dikin. Qeydên karên karmendên me, û yên her cara ku ew nameyekê an peyamekê vedikin: du sal.',
  'privacy.retention.mail':
    'E-nameyên ku tu ji me re dişînî: du sal. Agahdariyên mafê nivîskariyê û bersivên dijber: sê sal piştî ku bi dawî dibin. Navnîşaneke e-nameyê ya ku e-nameyên me jê vegeriyan an xwest ku êdî e-name jê re neyên: tê parastin, da ku em qet dîsa jê re nenivîsin.',
  'privacy.retention.records':
    'Kopiya daneyên te ya ji bo daxistinê: 7 roj piştî ku tê amadekirin. Belgeyên kirînê: heft sal, wek ku qanûna bacê ya Holendayê dixwaze. Têbîniyên teknîkî yên rajekarên me, bêyî navnîşana înternetê ya te: heta 30 rojan. Kopiyên di kopiyên ewlehiyê yên pargîdaniya me ya mêvandariyê de: di nav 7 rojan de bi yên nû tên guhertin. Mêvan: piştî 60 rojan bêyî bikaranînê. Profîlên zarokan: wek ku di bin “Zarok” de hatiye ravekirin. Tomareke ku bi Apple an Google hatiye çêkirin û qet meh û sala jidayikbûnê nade: piştî 7 rojan tê jêbirin.',
  'privacy.control.title':
    'Maf û bijartinên te',
  'privacy.control.body':
    'Di Mîhengan de tu dikarî kopiyeke daneyên xwe daxî, profîl û mîhengên xwe biguherînî û tomara xwe jê bibî; ji bo guhertina navnîşana e-nameyê an meha jidayikbûna xwe, ji me re binivîse. Tenê rêveberê me yê herî payebilind dikare meha jidayikbûnê rast bike, bi sedemekê ku tê qeydkirin, û rastkirineke ku temen dike di bin 13 saliyê de tomarê digire. Her wiha mafê te heye ku bipirsî em çi derbarê te de hildigirin û bi kê re parve dikin, ku ew werin rastkirin an jêbirin, ku bikaranîna wan sînordar bikî, ku îtiraz bikî, ku wan bi xwe re bibî, û ku her razîbûna ku te daye paşve bikişînî. Ji navnîşana e-nameyê ya li serê vê rûpelê re binivîse: em di nav mehekê de bersiv didin.',
  'privacy.control.complain':
    'Heke tu difikirî ku em bi daneyên te bi awayekî xelet tevdigerin, pêşî ji me re bibêje û em ê lê binêrin; em di nav çend rojan de piştrast dikin ku gilîyê te gihîştiye me. Tu dikarî her wiha ji dezgeha parastina daneyan a Holendayê (Autoriteit Persoonsgegevens), an ji dezgeha cihê ku tu lê dijî gilî bikî.',
  'privacy.protect.title': 'Em daneyan çawa diparêzin',
  'privacy.protect.body':
    'Girêdanên bi Hevalo re şîfrekirî ne, şîfreyên tomaran tenê bi şêweyekî heşkirî (hash) yê bihêz tên tomarkirin, û tenê çend kesên ku Hevalo dimeşînin, her yek ji bo karê xwe, dikarin bigihîjin daneyên kesane; vekirina peyameke taybet her car tê tomarkirin. Heke ewlehî were şikandin û daneyên te bikevin xeterê, em, wek ku qanûn dixwaze, ji te û ji dezgeha parastina daneyan re dibêjin.',
  'privacy.changes.title': 'Guhertin',
  'privacy.changes.body':
    'Heke ev polîtîka bi awayekî girîng biguhere, em berî ku guhertin derbas bibe di Hevalo de ji te re dibêjin û dîsa razîbûna te dixwazin. Dîroka li jor nîşan dide ka cara dawî kengê guheriye.',
  'privacy.controller.title': 'Kî berpirsiyar e',
  'privacy.controller.body':
    'Zagrosian, karsaziyeke ku li Holendayê qeydkirî ye, ji daneyên kesane yên ku Hevalo bi kar tîne berpirsiyar e: li gorî GDPR-ê ew “berpirsiyarê daneyan” e. Hevalo yek ji navên wê yên bazirganiyê ye. Ji bo ku tu li ser daneyên xwe bipirsî an mafên xwe bi kar bînî, ji navnîşana e-nameyê ya li jêr re binivîse.',
  'privacy.controller.contacts':
    'Li gorî Qanûna Xizmetên Dîjîtal a Yekîtiya Ewropayê, xala me ya yekane ya têkiliyê ji bo fêrxwazan û her kesê din ê ku Hevalo bi kar tîne {members} e, û ji bo rayedaran, Komîsyona Ewropayê û Koordînatorên Xizmetên Dîjîtal {authorities} e. Di Mercan de zimanên ku em pê bersiv didin hatine nivîsandin.',
  'privacy.visibility.together': 'Gava tu di sepana telefonê de bi hevalan re şandiyekê çêdikî, her kesê ku tê de ye di cih de dibîne tu çi xêz dikî, çi dinivîsî û çi lê zêde dikî, û tu li kîjan rûpelê û li ku derê wê yî. Tiştên ku tu lê zêde dikî em tomar dikin; cihê tiliya te em tenê digihînin yên din. Şandiya ku neqediyaye û 30 rojan kesî dest nedayê, tê jêbirin. Piştî ku tê weşandin, navê te bi yên din re li ser e, û tu dikarî her gavê beşa xwe jê derxî.',
  'privacy.retention.voices': 'Peyama dengî di axaftin an komekê de: 90 roj, û heke tu wê paşve bikişînî, yekser tê jêbirin. Tîma me tenê dema ku kesek ji axaftinê wê ragihîne dikare guhdariya wê bike; ya ku hatiye ragihandin, bi dosyeya xwe re tê parastin.',
  'privacy.auto.videos': 'Vîdyoya li ser Roja min bi heman awayî tê kontrolkirin: deh wêneyên jê diçin wê kontrolê, dengê wê qet naçe. Dibe ku kesek ji tîma me jî lê binêre, berî ku kesên din bibînin an piştî wê. Em jê dibin ku ew li ku û bi kîjan têlefonê hatiye tomarkirin. Te çiqas li vîdyoyekê nêriye, bi qasî ku vîdyo bimîne tê hilanîn, da ku em hilbijêrin kîjan bên nîşandan; tenê tîma me dikare vê bibîne.',
  'terms.summary.title': 'Bi kurtî',
  'terms.summary.kind': 'Dilnerm be. Zordarî, kîn, gef, naveroka zayendî û her tiştê ku xwe êşandinê han dide qedexe ne.',
  'terms.summary.own':
    'Tiştên ku te çêkirine biweşîne. Gotin an wêneyê kesekî din? Tenê heke destûra te hebe, û bibêje yê kê ye.',
  'terms.summary.yours':
    'Tiştê ku tu diweşînî yê te dimîne. Şandiyên civakê yên mezinan ji her kesî re vekirî ne; tiştên ku ciwan dinivîsin tenê ji hevalên wan re tên nîşandan.',
  'terms.summary.rules':
    'Heke tu rêzikan bişikînî, dibe ku em şandiyan rakin an tomara te sînordar bikin. Em sedemê ji te re dibêjin, û heke tu bixwazî, mirovek dîsa lê dinêre.',
  'terms.who.title': 'Kî dikare Hevalo bi kar bîne',
  'terms.who.body':
    'Heke tu 13 salî an mezintir bî, tu dikarî tomarekê çêkî. Ji bo zarokekî 6 heta 12 salî, dêûbavek dikare di sepana Hevalo de profîleke zarokan çêke. Tomarek ji bo kesekî tenê ye, û meh û sala jidayikbûnê ya ku tu didî divê rast be: ew diyar dikin ka Hevalo çi nîşanî te dide û kî dikare xwe bigihîne te. Heke qanûnên sizayên navneteweyî nehêlin ku em Hevalo pêşkêşî te bikin, tu nikarî wê bi kar bînî. Tomareke ku bi Apple an Google hatiye çêkirin tê jêbirin, heke meh û sala jidayikbûnê di nav 7 rojan de neyên dayîn. Heke derkeve ku meha jidayikbûnê şaş e, rêveberê me yê herî payebilind dikare wê rast bike, û tomareke ku derkeve ya kesekî di bin 13 saliyê de ye tê girtin.',
  'terms.summary.zer': 'Zêr tenê di nav Hevalo de tê bikaranîn: nabe pere û nayê veguhastin derveyî Hevalo.',
  'terms.summary.leave': 'Tu dikarî her dem ji Mîhengan tomara xwe jê bibî.',
  'terms.provider.title': 'Kî Hevalo pêşkêş dike',
  'terms.provider.lead': 'Hevalo ji aliyê vê ve tê pêşkêşkirin:',
  'terms.warranty.title': 'Tenê tiştên ku destûra te heye biweşîne',
  'terms.warranty.body':
    'Dema tu tiştekî diweşînî, tu soz didî ku te ew çêkiriye, an destûra te heye ku wî biweşînî: bikaranîna wî azad e, destûra te heye, an qanûn destûrê dide, wek gotineke kurt bi çavkaniya wê. Bê destûra wan wêne, huner, gotinên stranan an wergerên kesên din neweşîne, û wêneyê kesekî tenê biweşîne heke ew pê razî bûbe.',
  'terms.licence.title': 'Tu çi destûrê didî me',
  'terms.licence.body':
    'Ji bo xebitandina Hevalo, divê em tiştê ku tu diweşînî hilînin, kopî bikin (mezinahiyên biçûktir, kopiyên ewlehiyê, kopiyên li ser rajekarên ku wî digihînin) û li cihê ku te weşandiye nîşan bidin. Tenê ev e ya ku tu destûrê didî me: em wî nafiroşin û di reklaman de bi kar naynin. Ev dema ku tu wî jê dibî diqede, ji bilî kopiyên ewlehiyê, ku di nav 7 rojan de bi yên nû tên guhertin, û kopiyên ku qanûn me neçar dike bihêlin.',
  'terms.notices.title': 'Ragihandina naveroka neqanûnî',
  'terms.notices.body':
    'Her kes, bêyî tomar jî, dikare tiştekî li ser Hevalo yê ku dihizire neqanûnî ye ji me re bibêje. Fêrxwaz dikarin wî di sepanê de ragihînin. Kesên din dikarin ji navnîşana “Ji bo fêrxwazan” a di bin “Çawa xwe bigihînî me” de re binivîsin, û bibêjin ew li ku ye, çima neqanûnî ye, nav û navnîşana e-nameyê ya xwe, û ku ew bi niyeta baş bawer dikin ku gotinên wan rast û temam in; ji bo ragihandina materyalên îstismara zayendî ya zarokan nav û navnîşana e-nameyê ne pêwîst in. Ji bo mafê nivîskariyê, rûpela Mafê nivîskariyê bi kar bîne. Em piştrast dikin ku agahdarî gihîştiye me, bi baldarî û bê derengî biryar didin, ji şandêr re dibêjin me çi biryar da û gelo ew xweber bû, û ji yê ku weşandiye re dibêjin çima. Heke em pê bihesin ku jiyan an ewlehiya kesekî di xeterê de ye, em ji polîsan re dibêjin.',
  'terms.notices.link': 'Biçe rûpela Mafê nivîskariyê',
  'terms.regions.title': 'Hevalo li ku derê berdest e',
  'terms.regions.body':
    'Hevalo niha li Keyaniya Yekbûyî, Brazîlê, Îndonezyayê, Viyetnamê û Koreya Bakur ne berdest e. Ji van welatan tu nikarî tomarekê çêkî, û malper li şûna sepanê agahiyekê nîşan dide; ev merc û Polîtîkaya nihêniyê dîsa jî tên xwendin. Heke te berê tomarek çêkiribe, ji navnîşana “Ji bo fêrxwazan” a di bin “Çawa xwe bigihînî me” de re binivîse da ku kopiyeke daneyên xwe bistînî an tomara xwe jê bibî.',
  'terms.moderationHow':
    'Em ji te re dibêjin me çi kir, ew li ser kîjan rêzikê bû, çima, û gelo biryar bi awayekî xweber hat dayîn an na. Tu dikarî di nav şeş mehan de ji Rewşa tomarê nirxandinê bixwazî: kesekî ku biryara yekem nedaye dîsa lê dinêre, û em encamê ji te re dibêjin. Tu dikarî bi heman awayî, an bi nivîsandina ji me re, gilî bikî: li ser biryarekê, li ser ka me çawa bi rapora te re tevgeriya, an li ser kontrolên me yên xweber; mirovek her gilîyî dixwîne û bersiv dide. Tu dikarî biryarekê bibî dadgehê jî.',
  'terms.repeat.title': 'Kopîkirina dubare',
  'terms.repeat.body':
    'Heke di nav diwanzdeh mehan de sê agahdariyên mafê nivîskariyê li dijî şandiyên te werin pejirandin, dibe ku em tomara te bigirin. Rakirineke ku piştî nirxandinê an bersiveke dijber hat betalkirin, nayê hejmartin.',
  'terms.shopArt.title': 'Tiştên firoşgehê',
  'terms.shopArt.body':
    'Paşxane û îkonên firoşgehê wêneyên ji bo profîla te ne, ji aliyê Hevalo ve hatine çêkirin. Dibe ku em tiştekî ji nû ve xêz bikin an ji firoşgehê derxin. Tiştên ku yên te ne, bi wêneyê nû yên te dimînin, û dema em tiştên ku te kirîne biguherînin, em ji te re dibêjin.',
  'terms.contact.title': 'Çawa xwe bigihînî me',
  'terms.contact.lead':
    'Du navnîşanên pêşîn xalên me yên yekane yên têkiliyê ne li gorî Qanûna Xizmetên Dîjîtal a Yekîtiya Ewropayê, ji bo fêrxwazan û ji bo rayedaran. Bi yek ji zimanên li jêr ji me re binivîse. Kesek bersiv dide.',
  'terms.law.title': 'Kîjan qanûn derbas dibe, û tu dikarî serî li ku bidî',
  'terms.law.body':
    'Ev merc di bin qanûna Holendayê de ne. Heke tu li welatekî din dijî, parastina ku qanûna welatê te dide te û nikare ji te were standin jî ji te re dimîne. Heke em li hev nekin, pêşî ji me re binivîse û em ê hewl bidin ku bi hev re çareser bikin. Tu dikarî serî li dadgeha cihê ku tu lê dijî an li dadgeheke Holendayê jî bidî.',
  'terms.stores.title': 'Sepanên ji Apple û Google',
  'terms.stores.body':
    'Heke tu sepana Hevalo ji App Store an Google Play bi kar tînî, mercên wê firoşgehê jî li ser daxistinê derbas dibin. Li ser iPhone an iPadê, lîsansa standard a Apple ya ji bo sepanan li kêleka van mercan derbas dibe. Apple û Google ji Hevalo an piştgiriya wê ne berpirsiyar in.',
  'terms.responsibility.title': 'Em ji çi berpirsiyar in',
  'terms.responsibility.body':
    'Hevalo tiştên ku fêrxwaz diweşînin nîşan dide, lê em berî ku ew xuya bibin her tiştî kontrol nakin, û her fêrxwaz ji tiştên ku diweşîne berpirsiyar e. Dema ku em pê dihesin ku tiştek li dijî qanûnê an van mercan e, em zû tevdigerin. Em dixebitin ku Hevalo baş bixebite, lê em nikarin soz bidin ku ew her tim amade an bê şaşî be. Em ji Hevalo bi qasî ku qanûna cihê tu lê dijî me berpirsiyar dike berpirsiyar in, û tiştek di van mercan de mafên ku qanûn dide te ji te nastîne.',
  'terms.kicker': 'Merc',
  'terms.title': 'Rêzik, bi zimanekî sade.',
  'terms.lead':
    'Ev mercên bikaranîna Hevalo ne: peymana di navbera te û Zagrosian de. Bi çêkirina tomarekê tu wan dipejirînî. Heke tu di bin 18 saliyê de bî, wan bi dêûbavekî re bixwîne.',
  'terms.account.title': 'Tomara te',
  'terms.account.body':
    'Agahiyên têketinê ji xwe re bihêle, û heke tu difikirî ku kesekî din tomara te bi kar tîne, ji me re bibêje; tu ji tiştên ku bi tomara te tên kirin berpirsiyar î. Li ser telefonê tu dikarî Hevalo wek mêvan jî biceribînî: mêvan dikare fêr bibe, lê nikare biweşîne, peyaman bişîne an tiştekî bikire, û piştî 60 rojan bêyî bikaranînê tê girtin.',
  'terms.people.lead': 'Hevalo civakeke fêrbûnê ye. Li vir nabe ku tu:',
  'terms.people.harass': 'kesî tengav bikî, zordariyê lê bikî, gefan lê bixwî an xwe wek wî nîşan bidî, an jî agahiyên taybet ên kesekî parve bikî;',
  'terms.people.hate': 'êrîşî mirovan bikî ji ber ku ew kî ne, wek koka wan a etnîkî, ol, zayend an meyla wan a zayendî;',
  'terms.people.sexual': 'naveroka zayendî an tazîtiyê biweşînî, an her tiştê ku zarokekî bi awayekî zayendî nîşan dide;',
  'terms.people.children': 'bi zarokekî re têkilî deynî da ku zirarê bigihînî wî, wî ji bo destdirêjiyê bixapînî an wî îstîsmar bikî;',
  'terms.people.selfHarm': 'tiştekî biweşînî ku xwekuştin, xwe êşandin an nexweşiyên xwarinê han dide an nîşan dide;',
  'terms.people.terror':
    'pesnê terorê an tundrewiya bi tundûtûjî bidî an piştgiriya wan bikî (axaftina bi aştî li ser dîrok, çand û siyaseta kurdan li vir bi kêfxweşî tê pêşwazîkirin);',
  'terms.people.illegal': 'tundûtûjî, xapandin an spam biweşînî, an tiştekî neqanûnî an tiştekî ku mafê te tune ku parve bikî;',
  'terms.people.cheat': 'hîle bikî, botan bi kar bînî, an hewl bidî ku ji qedexeyekê birevî an ewlehiya Hevalo derbas bikî.',
  'terms.people.abuse':
    'Her tiştê ku destdirêjiya zayendî ya li ser zarokekî nîşan dide, di cih de tê rakirin û ji aliyê karmendên me ve ji rayedaran re tê ragihandin; tomar ji bo her tim tê girtin, û materyal wek delîl bi taybetî tê hilanîn.',
  'terms.people.title': 'Hevalekî baş be',
  'terms.content.title': 'Tiştên ku tu diweşînî',
  'terms.content.body':
    'Tiştên ku tu dinivîsî, tomar dikî û bar dikî yên te dimînin. Şandiyên civakê yên fêrxwazên 18 salî û mezintir dikarin ji aliyê her kesî ve, bêyî tomar jî, werin dîtin; tiştên ku fêrxwazên di bin 18 saliyê de dinivîsin tenê ji wan û hevalên wan re tên nîşandan. Peyam û name tenê diçin ba kesên ku tu ji wan re dişînî.',
  'terms.moderation.title': 'Em Hevalo çawa ewle dihêlin',
  'terms.moderation.body':
    'Fêrxwaz dikarin şandî, şîrove, peyam, name û profîlan di sepanê de ragihînin, û çavdêr tiştên ku tên ragihandin kontrol dikin. Tîma me ya ewlehiyê dikare peyamek an nameyeke ragihandî bixwîne; her car, ev tê tomarkirin. Berî ku kesên din wan bibihîzin, kesek ji tîma me guhdariya her sê tomarkirinên pêşîn ên her kesî dike.',
  'terms.moderation.automatic':
    'Hin kontrol xweber in. Her wêne berî ku kesekî din wî bibîne ji aliyê xizmeteke zekaya çêkirî ve tê kontrolkirin: wêneyê ku ew bi îhtîmaleke mezin an bi teqezî li dijî van mercan dibîne, bêyî ku mirovek lê binêre tê redkirin, û gava ew ne bawer be mirovek biryarê dide. Weşandina pir bilez tomarekê ji bo saetekê bêdeng dike, û spama dubare wî ji bo rojekê radiwestîne. Wêneyê ku sê fêrxwaz di nav rojekê de ragihînin, heta ku mirovek lê binêre tê veşartin. Tomareke nû ya ku bi zelalî bi kesekî qedexekirî re li hev tê, tê redkirin. Nîşanên hîlekirinê an yên tomarên xweber tomarekê nîşan dikin da ku mirovek kontrol bike, û dikarin jê bixwazin ku berî ders an rahênana xwe ya din kontroleke otomatîk a kurt derbas bike; ew bi serê xwe tu carî wê asteng nakin û ceza nakin. Parzûneke peyvan çêran û lîsteyeke kurt a peyvên zayendî di peyam, name, navên koman û peyvên ku di lîstikan de tên nivîsandin de vedişêre, û yê ku wan dubare bi kar bîne tê bêdengkirin. Name nikare hejmara telefonê, navnîşana e-nameyê, girêdanek an navekî medyaya civakî hilgire; di sohbet an komeke ku kesekî di bin 18 saliyê de tê de be, peyameke bi yekê ji van tê rawestandin heta ku çavdêrek lê binêre. Şandî, şîrove û peyam ji bo spamê tên kontrolkirin, û diyariyên mezinekî ji bo çend fêrxwazên di bin 18 saliyê de yên ji derveyî malbata wî, an gelek caran ji bo yekî, ji bo çavdêrekî tên nîşankirin.',
  'terms.moderation.actions':
    'Dema ku tiştek van mercan dişikîne, em dikarin wî rakin an veşêrin, û tomarê hişyar bikin, bêdeng bikin, rawestînin an bigirin; em li gorî ka ew çiqas giran e û berê qewimiye an na, ya ku li hev tê hildibijêrin.',
  'terms.reasons.title': 'Heke em li ser şandî an tomara te biryarekê bidin',
  'terms.currency.title': 'Zêr',
  'terms.currency.body':
    'Zêr diravê Hevalo yê taybet e. Endamên Hevalo+ dema ku fêr dibin wê qezenc dikin, û endamên Hevalo+ yên mezin dikarin diyariyên ku ji wan re hatine dayîn bi Zêr ji Hevalo re bifiroşin. Kesên 18 salî û mezintir dikarin wê di sepana Hevalo de bikirin jî. Zêr tenê di nav Hevalo de tê bikaranîn: nabe pere, bi pere nayê guhertin û nayê veguhastin derveyî Hevalo. Dêûbavekî ku bi tomara ciwanekî ve girêdayî ye dikare kirînan bigire; wê demê ciwan nikare Zêr jî xerc bike.',
  'terms.plus.title': 'Hevalo+',
  'terms.plus.body':
    'Hevalo+ endametiyek e ku ji bo mehekê, şeş mehan an salekê tê firotin. Plana yekem dikare bi hefteyeke belaş dest pê bike, heke firoşgeha sepanan wê pêşkêşî te bike: heke tu berî dawiya hefteyê wê betal nekî, plan piştre dest pê dike û tu pereyê wê didî. Plana malbatê kesê ku wê dikire û heta pênc kesên din ên malbata wî dike endam, profîlên zarokan jî tê de, û tenê kesê ku ew kiriye dikare wê biguherîne an betal bike. Tu dikarî mehek an salek Hevalo+ wek diyarî jî bikirî. Ew di tûrê te yê diyariyan de li bendê dimîne heta ku tu wê bidî hevalekî, û ji bo wî yekser an jî gava plana wî ya heyî bi dawî bibe dest pê dike. Ew nayê dayîn profîleke zarokan, ji kesekî di bin 18 saliyê de re tenê ji aliyê dêûbavê wî ve tê dayîn, û bi Zêr ji Hevalo re nayê firotin. Heke pereyê diyariyeke Hevalo+ were vegerandin, ew ji tûrê te yê diyariyan derdikeve, an jî tiştê ku hevalê te hîn bi kar neaniye tê paşve standin.',
  'terms.purchases.title': 'Kirîna Zêr û Hevalo+',
  'terms.purchases.body':
    'Zêr û Hevalo+ tenê di sepana Hevalo ya li ser telefona te de û tenê ji kesên 18 salî û mezintir re tên firotin, û tu bi firoşgeha sepanan a telefona xwe didî; Hevalo agahiyên karta te qet nabîne. Dêûbavek dikare plana malbatê bikire, ku hemû malbatê, profîlên zarokan jî, digire nav xwe. Li ser profîla zarokê tu tişt nayê kirîn. Hevalo+ bi xwe nû dibe heta ku tu wê di firoşgeha sepanan de betal bikî, û heta dawiya dema ku te pereyê wê daye bi te re dimîne. Heke tu li Holendayê dijî, tu dikarî plana salane ya ku nû bûye her dem, bi mehekê pêşagahdariyê, bi dawî bikî, û em pereyê mehên piştî wê vedigerînin. Kirîneke Zêr a ku dişibe xirabbikaranînê, wek gelek kirînên di nav saetekê de, tê rawestandin heta ku mirovek lê binêre: Zêrên wê gava were pejirandin tên, û heta wê demê tomar nikare diyariyan bide an Zêr bistîne. Vegerandina pereyê kirînên firoşgehê bi rêya firoşgeha sepanan çêdibe, û mafên te yên li gorî qanûnê, tevî mafê vekişînê li cihê ku derbas dibe, wek xwe dimînin. Heke pereyê kirînekê were vegerandin, tiştê ku wê daye te, heta ku nehatibe xerckirin, tê paşve standin.',
  'terms.final.title': 'Tiştên ji firoşgehê',
  'terms.final.body':
    'Tiştên ku tu bi Zêr ji firoşgehê distînî, ji bo xwe an wek diyarî, nayên vegerandin û dîsa nabin Zêr, ji bilî bi rêya xezîneya diyariyan a ku li jor hatiye ravekirin. Ev bandorê li mafên te yên li gorî qanûnê nake.',
  'terms.availability.title': 'Guhertinên di Hevalo de',
  'terms.availability.body':
    'Hevalo hîn mezin dibe, loma em wê baştir dikin, tiştan lê zêde dikin û carinan tiştan jê radikin. Em taybetmendiyan tenê ji bo sedemeke baş diguherînin, wek ewlehî, qanûn, guhertoyeke nû ya sepanê an ku lêçûna xebitandina Hevalo maqûl bimîne, û qet bi lêçûneke zêde ji bo te. Heke guhertinek Hevalo ji bo te bi zelalî xirabtir bike, em herî kêm 30 roj berê ji te re dibêjin; wê demê tu dikarî di nav 30 rojan de peymanê bêpere bi dawî bikî, û em pereyê tiştê ku te daye û bi kar neaniye vedigerînin.',
  'terms.closure.title': 'Heke Hevalo were girtin',
  'terms.closure.body':
    'Heke em rojekê Hevalo bigirin, em herî kêm 60 roj berê ji te re dibêjin, da ku tu karibî daneyên xwe daxî, û em pereyê Zêra ku te kirî û xerc nekiriye û yê dema Hevalo+ ya ku te pere daye û bi kar neaniye vedigerînin.',
  'terms.changes.title': 'Guhertinên di van mercan de',
  'terms.changes.body':
    'Heke ev merc bi awayekî girîng biguherin, em herî kêm 30 roj berî ku guhertin derbas bibe di Hevalo de ji te re dibêjin, ji bilî heke qanûn an ewlehî zûtir bixwaze, û em razîbûna te dixwazin. Heke tu razî nebî, tu dikarî berî wê demê tomara xwe jê bibî. Rastkirinên biçûk, wek gotinên zelaltir, di cih de derbas dibin. Dîroka li jor nîşan dide ka van mercan cara dawî kengê guheriye.',
  'terms.leaving.title': 'Derketin',
  'terms.leaving.body':
    'Tu dikarî her dem ji Mîhengan tomara xwe jê bibî. Em dikarin tomareke ku van mercan bi giranî an dubare dişikîne bigirin, piştî ku sedemê ji te re bibêjin; tu dikarî wek ku li jor hatiye ravekirin nirxandinê bixwazî.',

  // A notice about somebody’s work, and an answer to one.
  'copyright.kicker': 'Mafê nivîskariyê',
  'copyright.title': 'Rêz li karê te tê girtin.',
  'copyright.lead':
    'Hevalo ji bo tiştên ku mirov bi xwe çêdikin e. Heke tiştek li vir bê destûr karê te kopî dike, li jêr ji me re bibêje. Tomar ne pêwîst e. Kesek ji Hevalo li her agahdariyê dinêre.',
  'copyright.optional': 'vebijarkî',
  'copyright.notice.title': 'Agahdariyê bişîne',
  'copyright.notice.lead':
    'Her tiştê ku wek vebijarkî nehatiye nîşankirin dagire. Qanûn van agahiyan dixwaze, da ku em li ser agahdariya te tevbigerin.',
  'copyright.notice.formTitle': 'Agahdariya mafê nivîskariyê',
  'copyright.notice.you': 'Li ser te',
  'copyright.notice.what': 'Çi hat kopîkirin',
  'copyright.notice.statements': 'Daxuyaniyên te',
  'copyright.notice.whatHappens':
    'Em niha e-nameyeke piştrastkirinê, paşê jî biryara xwe ji te re dişînin. Heke em şandiyê rakin, em sedemê, bi navê xwediyê mafê re, ji kesê ku ew weşandiye re dibêjin; heke ew bersiveke dijber bişîne, kopiyek ji te re tê.',
  'copyright.notice.send': 'Agahdariyê bişîne',
  'copyright.notice.sending': 'Tê şandin…',
  'copyright.notice.invalid': 'Divê tu carek din li formê binêrî. Qadan kontrol bike û dîsa bişîne.',
  'copyright.notice.sentTitle': 'Agahdariya te hat şandin.',
  'copyright.notice.sentReference': 'Referansa te:',
  'copyright.notice.sentBody': 'E-nameyeke piştrastkirinê ji {email} re tê şandin. Heke tu li ser vê ji me re binivîsî, referansa xwe jî binivîse.',
  'copyright.notice.another': 'Agahdariyeke din bişîne',
  'copyright.field.name': 'Navê te yê tevahî',
  'copyright.field.email': 'E-name',
  'copyright.field.emailHint': 'Em piştrastkirin û biryara xwe dişînin vê navnîşanê.',
  'copyright.field.address': 'Navnîşana postê',
  'copyright.field.phone': 'Telefon',
  'copyright.field.role': 'Tu',
  'copyright.field.roleOwner': 'Xwediyê mafê yî: kar yê min e',
  'copyright.field.roleAuthorised': 'Destûra te heye ku ji bo xwediyê mafê tevbigerî',
  'copyright.field.rightsHolder': 'Navê xwediyê mafê',
  'copyright.field.work': 'Karê te yê ku hat kopîkirin',
  'copyright.field.workHint': 'Wî rave bike: wêneyek, xêzek, helbestek, gotinên stranekê…',
  'copyright.field.workUrl': 'Karê resen li ku tê dîtin',
  'copyright.field.contentUrl': 'Girêdana şandiyê an profîlê li Hevalo',
  'copyright.field.contentUrlHint': 'Li ser şandiyê Parve bike bitikîne û girêdanê li vir bixe.',
  'copyright.field.explanation': 'Çima ew karê te kopî dike',
  'copyright.field.explanationHint': 'Bibêje çi hat kopîkirin û tu çawa dizanî ku ew yê te ye.',
  'copyright.field.goodFaith':
    'Ez bi dilpakî bawer dikim ku ev bikaranîn ji aliyê xwediyê mafê, nûnerê wî an qanûnê ve nayê destûrkirin.',
  'copyright.field.accurate':
    'Agahiyên di vê agahdariyê de rast in, û di bin sizaya derewê de, ez xwediyê mafê me an jî destûra min heye ku ji bo wî tevbigerim.',
  'copyright.field.signature': 'Îmze',
  'copyright.field.signatureHint': 'Navê xwe yê tevahî binivîse. Ew wek îmzeya te tê hejmartin.',
  'copyright.problem.required': 'Vê dagire.',
  'copyright.problem.role': 'Yekê hilbijêre.',
  'copyright.problem.tooLong': 'Ji {max} tîpan kêmtir bihêle.',
  'copyright.problem.email': 'Ev wek navnîşana e-nameyê xuya nake.',
  'copyright.problem.link': 'Girêdana şandiyekê an profîlekê ya li Hevalo bixe.',
  'copyright.problem.confirm': 'Ji bo şandinê vê nîşan bike.',
  'copyright.how.title': 'Paşê çi dibe',
  'copyright.how.step1': 'Tu e-nameyeke piştrastkirinê bi referansekê distînî.',
  'copyright.how.step2': 'Kesek ji Hevalo li şandiyê û agahdariya te dinêre.',
  'copyright.how.step3':
    'Heke ew karê te kopî dike, em wê radikin û sedemê ji kesê ku ew weşandiye re dibêjin. Heke na, em ji te re dibêjin çima me ew ranekir.',
  'copyright.how.step4': 'Her çi be, em biryarê bi e-nameyê ji te re dişînin.',
  'copyright.counter.title': 'Şandiya te hat rakirin?',
  'copyright.counter.lead':
    'Heke me piştî agahdariyeke mafê nivîskariyê tiştek ji şandiyên te rakir, û te ew çêkiriye an destûra te heye, tu dikarî di nav şeş mehan de bersiveke dijber bişînî.',
  'copyright.counter.how':
    'Kopiyek diçe kesê ku agahdarî şandiye. Heke ew di nav deh rojên kar de ji me re nebêje ku çûye dadgehê, em dikarin şandiya te vegerînin. Tu dikarî ji Rewşa tomarê jî nirxandinê bixwazî.',
  'copyright.repeat.title': 'Kopîkirina dubare',
  'copyright.repeat.body':
    'Heke di nav diwanzdeh mehan de sê agahdariyên mafê nivîskariyê li dijî şandiyên kesekî werin pejirandin, dibe ku em tomara wî bigirin. Rakirineke ku piştî nirxandinê an bersiveke dijber hat betalkirin, nayê hejmartin.',
  'copyright.agent.title': 'Nûnerê DMCA',
  'copyright.agent.lead': 'Ji bo agahdariyên li gorî qanûna DMCA ya DYA, tu dikarî ji nûnerê me re jî binivîsî:',
  'copyright.contact.title': 'Pirsên din',
  'copyright.contact.more': 'Kî Hevalo pêşkêş dike, û rêzikên din, di vê rûpelê de ne:',
  'copyright.counter.where': 'Wê di sepana Hevalo de li Mîheng › Ewlehî › Rewşa tomarê bişîne. Tu dikarî bi e-nameyê jî ji me re binivîsî:',

  // Links that open Hevalo: a place in the app, an invitation to a game, a win somebody shared.
  'open.title': 'Ev di sepana Hevalo de vedibe',
  'open.body': 'Wane, lîstik, heval û axaftin di sepanê de ne.',
  'open.button': 'Hevalo veke',
  'invite.kicker': 'Tu ji bo lîstinê hatî vexwendin',
  'invite.from': '{name} li ser maseyê li benda te ye.',
  'invite.generic': 'Hevalek li ser maseyê li benda te ye.',
  'invite.code': 'Kod: {code}',
  'invite.fallback': 'Di sepanê de Lîstik › Bi kodekê beşdar bibe veke û {code} binivîse.',
  'invite.broken.title': 'Ev vexwendin kêm e',
  'invite.broken.body': 'Beşek ji girêdanê kêm e. Ji hevalê xwe kodê bixwaze û wê di sepanê de li Lîstik › Bi kodekê beşdar bibe binivîse.',
  'win.kicker': 'Kartpostalek ji Hevalo',
  'win.picture': 'Kartpostalek: Hamo û Hevalo li ser girekî, û balindeyek bi nameyekê difire.',

  // What an email opens: a new password, a child’s profile.
  'auth.email': 'E-name',
  'auth.reset.title': 'Şîfreyê ji nû ve saz bike',
  'auth.reset.forgotHelp': 'E-nameya xwe binivîse û em ê girêdaneke ji nû ve sazkirinê bişînin.',
  'auth.reset.sendLink': 'Girêdana ji nû ve sazkirinê bişîne',
  'auth.reset.missingCode': 'Di vê girêdanê de koda ji nû ve sazkirinê kêm e, loma nayê bikaranîn.',
  'auth.reset.invalidLink': 'Ev girêdana ji nû ve sazkirinê ne derbasdar e an qediyaye. Li jêr yeke nû bixwaze.',
  'auth.reset.requestNew': 'Yeke nû bixwaze',
  'auth.reset.choose': 'Şîfreyeke nû hilbijêre',
  'auth.reset.chooseHelp': 'Tiştekî ku te berê bi kar neaniye hilbijêre.',
  'auth.reset.mismatch': 'Ev şîfre li hev nakin.',
  'auth.reset.updated': 'Şîfre hat nûkirin',
  'auth.reset.updatedBody': 'Niha tu dikarî bi şîfreya xwe ya nû têkevî.',
  'auth.reset.submit': 'Şîfreyê nû bike',
  'auth.reset.submitting': 'Tê nûkirin…',
  'auth.newPassword': 'Şîfreya nû',
  'auth.reset.requestNewLink': 'Girêdaneke nû bixwaze',
  'auth.reset.confirmNew': 'Şîfreya nû piştrast bike',
  'auth.reset.linkExpired': 'Girêdan qediya?',
  'auth.forgot.sent': 'Heke tomarek ji bo {email} hebe, girêdana ji nû ve sazkirina şîfreyê di rê de ye.',
  'auth.sending': 'Tê şandin…',
  'auth.passwordHint': 'Bi kêmî 8 tîp, bi tevlihevkirina tîp û hejmaran.',
  'auth.challenge.failed':
    'Kontrola ewlehiyê pêk nehat. Girêdana xwe kontrol bike, an di astengkera naverokê de destûrê bide hevalo.app, paşê dîsa biceribîne.',
  'family.link.removeTitle': 'Vê profîla zarokê jê bibî?',
  'family.link.removeNamed': 'Profîla {name} jê bibî?',
  'family.link.removeBody': 'Ev profîla zarokê ya ku e-nameya te li ser bû, bi hemû hînbûna wê, tavilê jê dibe. Ev nayê vegerandin.',
  'family.link.removeAction': 'Profîlê jê bibe',
  'family.link.keepTitle': 'Vê profîla zarokê bihêlî?',
  'family.link.keepNamed': 'Profîla {name} bihêlî?',
  'family.link.keepBody': 'Profîl û hînbûna wê dimînin, û sala ku ew dikare bêkar bimîne ji îro ve ji nû ve dest pê dike.',
  'family.link.keepAction': 'Profîlê bihêle',
  'family.link.removed': 'Profîl bi hemû tiştên tê de hate jêbirin.',
  'family.link.kept': 'Profîl tê parastin.',
  'family.link.gone': 'Ev profîl berê hatibû jêbirin.',
  'family.link.invalid': 'Ev girêdan êdî naxebite. Hevalo li ser telefona xwe veke û here Mîheng › Malbat.',

  // What went wrong, and a country Hevalo is not offered in.
  'error.offline': 'Niha em nagihîjin Hevalo. Girêdana xwe kontrol bike û dîsa biceribîne.',
  'error.tooManyRetryIn': 'Pir hewldan. Piştî {seconds} çirkeyan dîsa biceribîne.',
  'error.tooManyRetryInMin': 'Pir hewldan. Piştî {minutes} xulekan dîsa biceribîne.',
  'error.tooMany': 'Pir hewldan. Ji kerema xwe hinekî bisekine û dîsa biceribîne.',
  'error.server': 'Li aliyê me çewtiyek çêbû. Ji kerema xwe piştî demekê dîsa biceribîne.',
  'error.generic': 'Vê carê nebû. Ji kerema xwe dîsa biceribîne.',
  'error.crash.body': 'Di vê rûpelê de pirsgirêkeke ne li bendê derket. Tomar û pêşketina te ewle ne.',
  'error.crash.title': 'Çewtiyek çêbû',
  'error.newVersion.body': 'Rûpelê ji nû ve bar bike da ku guhertoya herî nû bistînî. Tomar û pêşketina te ewle ne.',
  'error.newVersion.reload': 'Ji nû ve bar bike',
  'error.newVersion.title': 'Hevalo hat nûkirin',
  'error.code.invalidLink': 'Ev girêdan êdî naxebite. Yekî nû bixwaze û dîsa biceribîne.',
  'error.code.passwordTooShort': 'Ji bo şîfreya xwe bi kêmî {count} tîpan bi kar bîne.',
  'error.code.passwordTooLong': 'Ji bo şîfreya xwe herî zêde {count} tîpan bi kar bîne.',
  'error.code.passwordNeedsLetter': 'Bi kêmî tîpekê li şîfreya xwe zêde bike.',
  'error.code.passwordNeedsNumber': 'Bi kêmî hejmarekê li şîfreya xwe zêde bike.',
  'error.code.passwordBreached': 'Ev şîfre di daneyên dizîn de hatiye dîtin, loma ne ewle ye. Şîfreyeke din hilbijêre.',
  'region.title': 'Hevalo li cihê ku tu lê yî hîn ne berdest e',
  'region.message': 'Ji ber rêzikên ku li vir derbasdar in, em niha nikarin li vir Hevalo pêşkêş bikin, û tomarên nû nayên çêkirin. Em lêborînê dixwazin û hêvî dikin ku di pêşerojê de li vir jî vebin. Tu dîsa jî dikarî Polîtîkaya nihêniyê û Mercên bikaranînê bixwînî.',
  'region.account': 'Tomareke te heye? Ji me re binivîse; em ê kopiyeke daneyên te ji te re bişînin an tomara te jê bibin.',
  'region.legal': 'Rûpelên qanûnî',
};
