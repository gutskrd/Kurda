import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in Turkish, addressing the reader as sen. A name never takes a suffix, whose vowels would depend on the name. */
export const tr: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'E-posta adresini doğrula',
      text: 'Hevalo’ya hoş geldin! Güvercin sadece doğru pencereye geldiğinden emin olmak istiyor.\n\nHesabını kurmayı tamamlamak için e-posta adresini doğrula: {link}\n\nBağlantı 24 saat geçerlidir. Hevalo hesabı oluşturmadıysan bu e-postayı yok sayabilirsin.\n\nHevalo Ekibi',
      button: 'E-posta adresimi doğrula',
    },
    'verify-email-code': {
      subject: 'Hevalo doğrulama kodun',
      text: 'Hevalo’ya hoş geldin! Güvercin kodunu getirdi.\n\nHesabını kurmayı tamamlamak için bu kodu gir:\n\n{code}\n\nKod 15 dakika geçerlidir.\n\nBu kodu sen istemediysen bu e-postayı yok sayabilirsin.\n\nHevalo Ekibi',
    },
    'password-reset': {
      subject: 'Parolanı sıfırla',
      text: 'Merhaba {username},\n\nBiri Hevalo hesabının parolasını sıfırlamak istedi. Bu sendiysen, bu bağlantıyla yeni bir parola belirle:\n\n{link}\n\nBağlantı bir saat geçerlidir ve yalnızca bir kez kullanılabilir.\n\nBunu sen istemediysen bu e-postayı yok sayabilirsin: Parolan olduğu gibi kalır.\n\nBu e-postalar sen istemeden gelmeye devam ederse bize yaz; hesabını korumana yardımcı olalım.\n\nHevalo Ekibi',
      button: 'Yeni parola belirle',
    },
    'password-changed': {
      subject: 'Parolan değiştirildi',
      text: 'Merhaba {username},\n\nHevalo hesabının parolası az önce değiştirildi.\n\nBu sendiysen başka bir şey yapmana gerek yok.\n\nSen değilsen parolanı hemen sıfırla (giriş ekranında “Parolanı mı unuttun?” seçeneğini kullan) ve destek ekibiyle iletişime geç.\n\nHevalo Ekibi',
    },
    'username-changed': {
      subject: 'Kullanıcı adın değiştirildi',
      text: 'Merhaba {username},\n\nHevalo hesabının kullanıcı adı az önce {previous} yerine {username} olarak değiştirildi ({time}).\n\nBu sendiysen başka bir şey yapmana gerek yok. Eski kullanıcı adın {holdDays} gün boyunca senin için ayrılır, böylece başka kimse onu alamaz.\n\nSen değilsen parolanı hemen değiştir (Ayarlar › Parola) ve destek ekibiyle iletişime geç.\n\nHevalo Ekibi',
    },
    'details-corrected': {
      subject: 'Hesap bilgilerini düzelttik',
      text: 'Merhaba {username},\n\nHevalo ekibi hesabını düzeltti. Şimdi şöyle görünüyor:\n\nAd: {name}\nKullanıcı adı: {username}\n\nParolan ve yaptığın her şey olduğu gibi kalır.\n\nYanlış bir şey varsa bize yaz.\n\nHevalo Ekibi',
    },
    'email-move': {
      subject: 'Hevalo hesabının taşınmasını tamamla',
      text: 'Merhaba {username},\n\nHevalo ekibi hesabını bu e-posta adresine taşıyor. Tamamlamak için yeni bir parola belirle:\n\n{link}\n\nBağlantı üç gün geçerlidir ve yalnızca bir kez kullanılabilir. Sonra bu adresle ve yeni parolanla giriş yaparsın. Tüm cihazlarda oturumun kapanır.\n\nBunu sen istemediysen bu e-postayı yok sayabilirsin: Hiçbir şey değişmez.\n\nHevalo Ekibi',
      button: 'Yeni parola belirle',
    },
    'email-moving': {
      subject: 'Hevalo hesabın başka bir e-posta adresine taşınıyor',
      text: 'Merhaba {username},\n\nHevalo ekibi hesabını {address} adresine taşıyor. Oraya gönderdiğimiz bağlantı kullanıldığında hesap taşınır.\n\nBunu sen istediysen başka bir şey yapmana gerek yok.\n\nİstemediysen parolanı hemen sıfırla (giriş ekranında “Parolanı mı unuttun?” seçeneğini kullan). Böylece taşıma durur.\n\nHevalo Ekibi',
    },
    'oauth-no-password': {
      subject: 'Hesabın için bir parola belirle',
      text: 'Merhaba {username},\n\nBiri Hevalo hesabının parolasını sıfırlamak istedi. Başka bir hizmetle giriş yaptığın için hesabının henüz bir parolası yok.\n\nE-posta adresin ve bir parolayla da giriş yapmak istersen buradan bir parola belirle: {link}\n\nBağlantı bir saat geçerlidir. Bunu sen istemediysen bu e-postayı yok sayabilirsin: Hiçbir şey değişmez.\n\nHevalo Ekibi',
      button: 'Parola belirle',
    },
    'deletion-notice': {
      subject: 'Hesabın silinecek',
      text: 'Merhaba {username},\n\nHevalo hesabını silmemizi istedin. Hesabın {graceDays} gün sonra, içindeki her şeyle birlikte kalıcı olarak silinecek.\n\nFikrini değiştirirsen bu süre dolmadan yeniden giriş yap: Silme işlemi iptal edilir, hesabın ve ilerlemen olduğu gibi kalır.\n\nBunu sen istemediysen hemen giriş yap ve parolanı değiştir.\n\nHevalo Ekibi',
    },
    'moderation-urgent': {
      subject: 'Yeni bir acil şikâyet incelenmeyi bekliyor',
      text: 'Hevalo’da en kısa sürede incelenmesi gereken yeni bir acil şikâyet var.\n\nBuradan aç: {link}\n\nHevalo Moderasyon',
      button: 'Şikâyeti aç',
    },
    'copyright-received': {
      subject: 'Telif hakkı bildirimini aldık ({reference})',
      text: 'Teşekkürler. {link} ile ilgili telif hakkı bildirimini aldık.\n\nReferans numaran: {reference}. Hevalo’dan bir kişi bildirimini inceleyecek ve kararımızı sana e-postayla iletecek.\n\nEklemek istediğin bir şey olursa {contact} adresine yaz ve referans numaranı belirt.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Telif hakkı bildirimin: İçeriği kaldırdık ({reference})',
      text: '{reference} numaralı telif hakkı bildirimini inceledik ve bildirdiğin içeriği kaldırdık ya da erişime kapattık.\n\nİçeriği paylaşan kişiye nedeni bildirildi. Bu kişi karşı bildirim gönderirse bir kopyasını sana ileteceğiz.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Telif hakkı bildirimin: Kararımız ({reference})',
      text: '{reference} numaralı telif hakkı bildirimini inceledik, haklı bulduk ve ilgili hesap hakkında işlem yaptık.\n\nBildirimin, kaldırabileceğimiz tek bir gönderiyi göstermiyordu; bu yüzden bildirimin nedeniyle hiçbir şey kaldırılmadı. İçerik hâlâ Hevalo’daysa tam bağlantısıyla birlikte {contact} adresine yaz ve referans numaranı belirt.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Telif hakkı bildirimin: Kararımız ({reference})',
      text: '{reference} numaralı telif hakkı bildirimini inceledik ve içeriği kaldırmadık. Bildirime dayanarak içeriğin haklarını ihlal ettiğini doğrulayamadık.\n\nBize daha fazla bilgi verebilirsen {contact} adresine yaz ve referans numaranı belirt.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Telif hakkı bildirimine karşı bildirim ({reference})',
      text: '{reference} numaralı bildirimde belirttiğin içeriği paylaşan kişi bir karşı bildirim gönderdi. İçeriğin yanlışlıkla ya da yanlış tanımlandığı için kaldırıldığını söylüyor. Karşı bildirim, gönderildiği haliyle:\n\nAd: {name}\nAdres: {address}\nTelefon: {phone}\nE-posta: {email}\n\nAçıklama:\n{statement}\n\nBu kişi, yalan beyanın cezai sonuçlarını bilerek, içeriğin yanlışlıkla ya da yanlış tanımlandığı için kaldırıldığına iyi niyetle inandığını beyan ediyor; 17 U.S.C. §512(g)(3)(D) uyarınca belirtilen mahkemelerin yetkisini kabul ediyor ve senden gelecek tebligatı kabul edeceğini bildiriyor. İmza: {signature}\n\n{restoreDate} tarihinden önce {contact} adresine yazıp ihlali durdurmak için dava açtığını bildirmezsen içeriği yeniden yayına alabiliriz.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Hevalo hesabında yeni oturum açıldı',
      text: 'Merhaba {username},\n\nHevalo hesabında, daha önce hiç kullanılmadığı bir cihazdan yeni bir oturum açıldığını fark ettik ({time}).\n\nBu sendiysen bir şey yapmana gerek yok.\n\nSen değilsen parolanı hemen sıfırla (giriş ekranında “Parolanı mı unuttun?” seçeneğini kullan). Böylece tüm cihazlarda oturumun kapanır.\n\nHevalo Ekibi',
    },
    'session-ended': {
      subject: 'Hesabını korumak için cihazlarından birinde oturumu kapattık',
      text: 'Merhaba {username},\n\nCihazlarından birindeki Hevalo oturumun başka bir cihazda kullanıldı ({time}). Bu, birinin onu kopyaladığı anlamına gelebilir; bu yüzden hesabını korumak için o cihazdaki oturumu kapattık.\n\nBu sendiysen yeniden giriş yapman yeterli.\n\nSen değilsen parolanı hemen sıfırla (giriş ekranında “Parolanı mı unuttun?” seçeneğini kullan). Böylece tüm cihazlarda oturumun kapanır.\n\nHevalo Ekibi',
    },
    'sign-in-attempts': {
      subject: 'Hevalo hesabında çok sayıda başarısız giriş denemesi',
      text: 'Merhaba {username},\n\nBiri Hevalo hesabın için birkaç kez yanlış parola denedi. Bu yüzden yeni cihazlardan girişi bir süreliğine durdurduk ({time}). Zaten kullandığın cihazlar bundan etkilenmez.\n\nBu sendiysen biraz bekle ya da parolanı sıfırla (giriş ekranında “Parolanı mı unuttun?” seçeneğini kullan).\n\nSen değilsen parolan değiştirilmedi, ama başka hiçbir yerde kullanmadığın yeni bir parola seçmen iyi olur.\n\nHevalo Ekibi',
    },
    'security-alert': {
      subject: 'Hevalo güvenlik uyarısı: {headline}',
      text: 'Hevalo’da dikkatini gerektiren bir şey var:\n\n{list}\n\nNe olduğunu görmek ve incelendi olarak işaretlemek için güvenlik kaydını aç: {link}\n\nBu sendiysen başka bir şey yapmana gerek yok. Değilse parolanı hemen değiştir.\n\nHevalo Güvenlik',
      button: 'Güvenlik kaydını aç',
    },
    'account-suspended': {
      subject: 'Hevalo hesabın askıya alındı',
      text: 'Merhaba {username},\n\nHevalo hesabın {until} tarihine kadar askıya alındı. {statement}\n\nKural: {rule}.\n\n{content}\n\n{review}\n\nBir hata yaptığımızı mı düşünüyorsun? Altı ay içinde bir kişinin kararı yeniden incelemesini isteyebilirsin. Nedenini okumak ve inceleme istemek için giriş yap: {link}\n\nBu kararı mahkemeye ya da sertifikalı bir mahkeme dışı uyuşmazlık çözüm kuruluşuna da taşıyabilirsin.\n\nOradan verilerinin bir kopyasını ya da hesabının silinmesini de isteyebilirsin.\n\nHevalo Ekibi',
      button: 'Hevalo’ya giriş yap',
    },
    'account-closed': {
      subject: 'Hevalo hesabın kapatıldı',
      text: 'Merhaba {username},\n\nHevalo hesabın kapatıldı ve artık onu kullanamazsın. {statement}\n\nKural: {rule}.\n\n{content}\n\n{review}\n\nBir hata yaptığımızı mı düşünüyorsun? Altı ay içinde bir kişinin kararı yeniden incelemesini isteyebilirsin. Nedenini okumak ve inceleme istemek için giriş yap: {link}\n\nBu kararı mahkemeye ya da sertifikalı bir mahkeme dışı uyuşmazlık çözüm kuruluşuna da taşıyabilirsin.\n\nOradan verilerinin bir kopyasını ya da hesabının silinmesini de isteyebilirsin.\n\nHevalo Ekibi',
      button: 'Hevalo’ya giriş yap',
    },
    'parental-ended': {
      subject: '{teen} için ebeveyn denetimi sona erdi',
      text: 'Merhaba {username},\n\n{teen}, Hevalo’da senin hesabını ebeveyn denetiminden çıkardı ({time}). Artık öğrenme süresini ve ilerlemesini göremezsin, ayarlarını da değiştiremezsin.\n\nYeniden bağlanmak istiyorsanız önce birlikte konuşun. Ayarlar › Ebeveyn denetimi bölümünden yeni bir kod oluşturabilirsin; {teen} bu kodu kendi hesabına girebilir.\n\nHevalo Ekibi',
    },
    'parental-parent-added': {
      subject: '{teen} hesabına başka bir ebeveyn bağlandı',
      text: 'Merhaba {username},\n\n{parent}, Hevalo’da {teen} hesabına ebeveyn olarak bağlandı ({time}). Artık {teen} hesabının öğrenme süresini ve ilerlemesini görebilir, ayarları daha sıkı yapabilir ama gevşetemez.\n\nBu kişiyi tanımıyorsan {teen} ile konuş ve destek ekibiyle iletişime geç. {teen} de Ayarlar › Ebeveyn denetimi bölümünden bir ebeveynin denetimini bitirmeyi isteyebilir.\n\nHevalo Ekibi',
    },
    'parental-leave-requested': {
      subject: '{teen} denetimin bitmesini istedi',
      text: 'Merhaba {username},\n\n{teen}, Hevalo’da artık senin denetiminde olmak istemediğini bildirdi ({time}). Daha önce bırakmazsan denetim {endsOn} tarihinde sona erecek. O zamana kadar her şey senin ayarladığın gibi kalır.\n\nAtılacak en iyi adım, önce onunla konuşmak. Hemen bırakmak istersen Ayarlar › Ebeveyn denetimi › {teen} bölümünü aç.\n\nHevalo Ekibi',
    },
    'family-child-added': {
      subject: '{child} için bir çocuk profili oluşturdun',
      text: 'Merhaba {username},\n\nHevalo’da {child} için bir çocuk profili oluşturdun ({time}). Ebeveyni olarak, Hevalo’nun öğrenmesi için gerekenleri saklamasını kabul ettin: adı ya da takma adı, doğum ayı ve yılı, avatarı, öğrendikleri ve uygulamada geçirdiği süre, telefonunun saat dilimi ve dili, ayrıca profilin açık olduğu telefonlar. Bunlar yalnızca öğrenmesi ve senin denetimlerin için kullanılır: Asla reklam için kullanılmaz ve asla satılmaz. Ailen dışındakiler onu oyunlarda yalnızca “2. oyuncu” gibi bir numarayla ve hamleleriyle görür; kazandığı bir sertifikada da adını ve soyadının ilk harfini görür. Bunları yalnızca Hevalo’yu barındıran, e-postalarını gönderen ve bildirimlerini ileten hizmetler işler.\n\nAyarlar › Aile bölümünden istediğin zaman öğrendiklerini görebilir, verilerini indirebilir ve profili silebilirsin. Hevalo çocukların verilerini nasıl korur: {privacy}\n\nBu profili sen oluşturmadıysan ya da hemen silmek istiyorsan bu bağlantıyı aç: {link}\n\nBağlantı hangi profil olduğunu gösterir ve profili yalnızca orada onayladığında siler. Bağlantı 7 gün geçerlidir. Bu süreden sonra profili uygulamadan sil.\n\nHevalo Ekibi',
      button: 'Profili gör ve sil',
    },
    'family-child-unused': {
      subject: '{child} adlı çocuğun profili yakında silinecek',
      text: 'Merhaba {username},\n\n{child} adlı çocuğun Hevalo’daki profili on bir aydır kullanılmıyor. Kullanılmayan bir çocuk profili, içindeki her şeyle birlikte bir yıl sonra silinir; bu profil de yaklaşık bir ay içinde silinecek.\n\nProfili saklamak için bu bağlantıyı aç: {link}\n\nBağlantı 45 gün geçerlidir. Profilin hemen silinmesini istersen Ayarlar › Aile bölümünden sil.\n\nHevalo Ekibi',
      button: 'Profili sakla',
    },
    'plus-trial-ends': {
      subject: 'Hevalo+ ücretsiz haftan {date} tarihinde bitiyor',
      text: 'Merhaba {username},\n\nHevalo+ ücretsiz haftan {date} tarihinde bitiyor. Devam edersen planın o gün ilk ödemesiyle birlikte başlar.\n\nDevam etmek istemezsen bu tarihten önce telefonunun uygulama mağazasından iptal et: {link}\n\nHer durumda tüm dersler ücretsiz kalır.\n\nHevalo Ekibi',
      button: 'Aboneliğini yönet',
    },
    'plus-renews': {
      subject: 'Yıllık Hevalo+ aboneliğin {date} tarihinde yenileniyor',
      text: 'Merhaba {username},\n\nYıllık Hevalo+ aboneliğin {date} tarihinde, gelecek yılın ödemesiyle birlikte yenileniyor. Devam edeceksen yapman gereken bir şey yok.\n\nPlanını değiştirmek ya da iptal etmek için bu tarihten önce telefonunun uygulama mağazasını aç: {link}\n\nHevalo’nun yoluna devam etmesine destek olduğun için teşekkürler.\n\nHevalo Ekibi',
      button: 'Aboneliğini yönet',
    },
    'plus-renews-half': {
      subject: 'Altı aylık Hevalo+ aboneliğin {date} tarihinde yenileniyor',
      text: 'Merhaba {username},\n\nAltı aylık Hevalo+ aboneliğin {date} tarihinde, önümüzdeki altı ayın ödemesiyle birlikte yenileniyor. Devam edeceksen yapman gereken bir şey yok.\n\nPlanını değiştirmek ya da iptal etmek için bu tarihten önce telefonunun uygulama mağazasını aç: {link}\n\nHevalo’nun yoluna devam etmesine destek olduğun için teşekkürler.\n\nHevalo Ekibi',
      button: 'Aboneliğini yönet',
    },
    'plus-anniversary': {
      subject: 'Aylık Hevalo+ aboneliğin bir sonraki kez {date} tarihinde yenileniyor',
      text: 'Merhaba {username},\n\nHiçbir ödeme seni şaşırtmasın diye yılda bir kez hatırlatıyoruz: Hevalo+ aboneliğin her ay yenileniyor, bir sonraki kez {date} tarihinde, o ayın ödemesiyle birlikte. Devam edeceksen yapman gereken bir şey yok.\n\nPlanını değiştirmek ya da iptal etmek için telefonunun uygulama mağazasını aç: {link}\n\nHevalo’nun yoluna devam etmesine destek olduğun için teşekkürler.\n\nHevalo Ekibi',
      button: 'Aboneliğini yönet',
    },
  },
  help: 'Yardıma mı ihtiyacın var? {email} adresine yaz.',
  fallback: 'Düğme çalışmazsa bu bağlantıyı kopyala:',
};
