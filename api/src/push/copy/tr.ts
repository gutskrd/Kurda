import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in Turkish, addressing the reader as sen. No suffix is added to a filled-in name: a group is "{group}
 * grubu" and a person is followed by için or a comma. Kurdish names stay as Kurdish writes them.
 */
export const tr: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Bir gruptan çıkarıldın', body: '{group} grubundan çıkarıldın. Bir yönetici seni yeniden ekleyebilir.' },
    groupBannedDay: { title: 'Bir gruptan yasaklandın', body: '{group} grubundan bir günlüğüne yasaklandın.' },
    groupBannedWeek: { title: 'Bir gruptan yasaklandın', body: '{group} grubundan bir haftalığına yasaklandın.' },
    groupBannedForGood: { title: 'Bir gruptan yasaklandın', body: '{group} grubundan süresiz olarak yasaklandın.' },
    groupRequestOne: { title: 'Geri dönme istekleri', body: 'Biri {group} grubuna geri dönmek istedi.' },
    groupRequestMany: { title: 'Geri dönme istekleri', body: '{count} kişi {group} grubuna geri dönmek istedi.' },
    groupBack: { title: 'İstek kabul edildi', body: '{group} grubuna geri döndün.' },
    groupAddAgain: { title: 'İstek kabul edildi', body: 'Bir yönetici seni {group} grubuna yeniden ekleyebilir.' },
    groupDeclinedWait: {
      title: 'İstek kabul edilmedi',
      body: '{group} grubuna geri dönme isteğin kabul edilmedi. {date} tarihinde yeniden isteyebilirsin.',
    },
    groupDeclinedClosed: {
      title: 'İstek kabul edilmedi',
      body: '{group} grubuna geri dönme isteğin kabul edilmedi. Yöneticiler bu grup için senden istek kabul etmiyor.',
    },
    familyJoined: { title: 'Ailene biri katıldı', body: '{name}, Hevalo’da ailene katıldı.' },
    familyAdded: {
      title: 'Bir aileye eklendin',
      body: '{owner} seni Hevalo’da ailesine ekledi. Ailen bu haftaki XP’ni görür. Ayarlar › Aile bölümünden ayrılabilirsin.',
    },
    familyEnded: { title: 'Ailen sonlandırıldı', body: '{owner}, Hevalo’daki aileyi sonlandırdı.' },
    familyRemoved: { title: 'Bir aileden çıkarıldın', body: '{owner} seni Hevalo’da ailesinden çıkardı.' },
    familyLeft: { title: 'Biri ailenden ayrıldı', body: '{name}, Hevalo’da ailenden ayrıldı.' },
    familyAsked: {
      title: '{child} senden bir şey istedi',
      body: '{child} satın alınan bir şey istiyor. Ayarlar › Aile bölümünden yanıt verebilirsin.',
    },
    familyThirteen: {
      title: '{child} artık 13 yaşında',
      body: '{child} artık ebeveyn denetimleriyle sana bağlı kalan kendi hesabına sahip olabilir. Ayarlar › Aile bölümünden kurabilirsin.',
    },
    familyPinLockedHour: {
      title: 'Aile PIN’in kilitlendi',
      body:
        'Çocuğunun profiline geçirilmiş bir telefonda aile PIN’i birçok kez yanlış girildi, bu yüzden bir saatliğine kilitlendi. ' +
        'Ayarlar › Aile bölümünden yeni bir PIN seçebilirsin.',
    },
    familyPinLockedHours: {
      title: 'Aile PIN’in kilitlendi',
      body:
        'Çocuğunun profiline geçirilmiş bir telefonda aile PIN’i birçok kez yanlış girildi, bu yüzden {hours} saatliğine kilitlendi. ' +
        'Ayarlar › Aile bölümünden yeni bir PIN seçebilirsin.',
    },
    parentalConnected: {
      title: 'Ebeveyn denetimleri bağlandı',
      body: '{teen} seni ebeveyni olarak bağladı. Artık öğrenmesini görebilir ve sınırlarını ayarlayabilirsin.',
    },
    parentalParentAdded: {
      title: 'Başka bir ebeveyn bağlandı',
      body: '{parent}, {teen} hesabına ebeveyn olarak bağlandı. Ayarları daha sıkı yapabilir ama gevşetemez.',
    },
    parentalEndedByTeen: { title: 'Ebeveyn denetimleri sona erdi', body: '{teen} seninle bağlantısını kaldırdı.' },
    parentalEndedLeft: { title: 'Ebeveyn denetimleri sona erdi', body: '{parent} tarafından yapılan denetim, istediğin gibi sona erdi.' },
    parentalEndedByParent: { title: 'Ebeveyn denetimleri sona erdi', body: '{parent} hesabını takip etmeyi bıraktı.' },
    parentalEndedAccount: { title: 'Ebeveyn denetimleri sona erdi', body: '{parent} ile ebeveyn denetimleri sona erdi.' },
    parentalEndedAgeTeen: { title: 'Ebeveyn denetimleri sona erdi', body: 'Artık 18 yaşındasın, bu yüzden ebeveyn denetimleri sona erdi.' },
    parentalEndedAgeParent: { title: 'Ebeveyn denetimleri sona erdi', body: '{teen} artık 18 yaşında, ebeveyn denetimleri sona erdi.' },
    parentalLeaveAsked: { title: 'Denetimin bitmesi istendi', body: '{teen} denetimin bitmesini istedi. Denetim {date} tarihinde sona erecek.' },
    parentalLeaveKept: { title: 'Bağlantı sürüyor', body: '{teen} bağlı kalmayı seçti.' },
    parentalBirthTeen: { title: 'Doğum ayın düzeltildi', body: '{parent} doğum ayını {month} olarak düzeltti. Yanlışsa bize yaz.' },
    parentalBirthParent: { title: 'Doğum ayı düzeltildi', body: '{parent}, {teen} için doğum ayını {month} olarak düzeltti.' },
    parentalChangedTeen: {
      title: 'Ebeveyn denetimlerin değişti',
      body: '{parent} ayarlarını değiştirdi. Şu an nelerin ayarlı olduğunu görmek için Ebeveyn denetimlerini aç.',
    },
    parentalChangedParent: {
      title: 'Ebeveyn denetimleri değişti',
      body: '{parent}, {teen} için ayarları değiştirdi. Şu an nelerin ayarlı olduğunu görmek için Ebeveyn denetimlerini aç.',
    },
    parentalZone: { title: 'Saat dilimi değişti', body: '{teen} adlı kişinin saat dilimi {zone} oldu.' },
    leaguePromotion: { title: 'Yükseldin! 🏔️', body: 'Buradan manzara güzel.' },
    leagueTrophy: { title: 'İlk üçtesin! 🏆', body: 'Balıklar bile alkışlıyor.' },
    badgeOne: { title: 'Yeni rozet: {badge}', body: 'Sana yakıştı.' },
    badgeSecret: { title: 'Gizli bir rozet! 🤫', body: 'Bunu nasıl yaptın?' },
    badgeMany: { title: '{count} yeni rozet', body: 'Sana daha büyük bir raf lazım.' },
    messageGroupSticker: { title: '{group}', body: '{name} bir çıkartma gönderdi' },
    messageDirectSticker: { title: '{name}', body: 'Sana bir çıkartma gönderdi' },
    messageGroupPost: { title: '{group}', body: '{name} bir gönderi paylaştı' },
    messageDirectPost: { title: '{name}', body: 'Seninle bir gönderi paylaştı' },
    messageGroupGift: { title: '{group}', body: '{name} bir hediye gönderdi 🎁' },
    messageGroupGame: { title: '{group}', body: '{name}: {game}. Kim oynuyor? 🎮' },
    messageDirectGift: { title: '{name}', body: 'Sana bir hediye gönderdi 🎁' },
    messageDirectGame: { title: '{name}', body: '{game}. Var mısın? 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} bir mesaj gönderdi' },
    messageDirectHidden: { title: '{name}', body: 'Sana bir mesaj gönderdi' },
    gardenWatered: { title: '{name} bahçeni suladı 💧', body: 'Bitkilerin teşekkür ediyor.' },
    gardenWord: { title: '{name} bahçene uğradı', body: 'Güzel bir söz de bıraktı.' },
    togetherAsked: { title: '{name} seninle öğrenmek istiyor', body: 'Birlikte daha eğlenceli.' },
    togetherBuilt: { title: 'Onu siz yaptınız! 🔨', body: 'Üstelik bütün parmaklar sağlam.' },
    togetherCheered: { title: '{name} seni alkışlıyor 👏', body: 'Buradan duydum.' },
    jointAsked: { title: '{name} seninle çizmek istiyor ✏️', body: 'Bir kâğıt, bir sürü el. Dirseklere dikkat!' },
    jointPosted: { title: 'Ortak gönderiniz yayında 🎉', body: 'Bunun yeri buzdolabının üstü.' },
    mentionedPost: { title: '{name} senden bahsetti', body: 'Bir gönderide. Merak ettin mi?' },
    mentionedComment: { title: '{name} senden bahsetti', body: 'Bir yorumda. Merak ettin mi?' },
    mentionedBio: { title: '{name} senden bahsetti', body: 'Profilinde. Merak ettin mi?' },
    usernameTicket: { title: 'Hevalo’dan hediye 🎁', body: 'Kullanıcı adını bir kez ücretsiz değiştir.' },
    followed: { title: '{name} seni takip ediyor 👋', body: 'Sen de takip et, arkadaş olun.' },
    friendsNow: { title: '{name} ile arkadaş oldunuz 🎉', body: 'Bir silav de!' },
    followRequest: { title: '{name} seni takip etmek istiyor 👋', body: 'Kabul ediyor musun?' },
    letIn: { title: '{name} isteğini kabul etti 🎉', body: 'Gel, paylaşımlarına bak.' },
    sharedPhoto: { title: '{name} fotoğraf paylaştı 📷', body: 'Gel de gör.' },
    sharedPoll: { title: '{name} bir şey soruyor 🤔', body: 'Sen ne dersin?' },
    sharedVoice: { title: '{name} ses kaydetti 🎧', body: 'Oynat, dinle.' },
    sharedWords: { title: '{name} bir şey yazdı ✍️', body: 'Gel de oku.' },
    sharedDay: { title: '{name} gününü paylaştı', body: 'Bir göz at 👀' },
    commented: { title: '{name} gönderine yorum yaptı 💬', body: 'Gel de oku.' },
    answered: { title: '{name} sana cevap verdi 💬', body: 'Gel de oku.' },
    reactedPost: { title: '{name} tepki verdi {emoji}', body: 'Gönderine.' },
    reactedDay: { title: '{name} tepki verdi {emoji}', body: 'Gününe.' },
    postGift: { title: '{name} gönderine hediye verdi 🎁', body: 'Gel de gör.' },
    postGiftUnnamed: { title: 'Gönderine bir hediye 🎁', body: 'Gel de gör.' },
    plusTrialEnds: {
      title: 'Ücretsiz haftan {date} tarihinde bitiyor',
      body: 'Hevalo+ ile devam mı? Hiçbir şey yapmana gerek yok. Devam etmeyeceksen o tarihten önce telefonunun uygulama mağazasından iptal et, ödeme yapmazsın.',
    },
  },
  games: { stories: 'Hikâyeler' },
  banReason: 'Sebep: “{reason}”',
  askBack: 'Geri dönmeyi isteyebilirsin.',
};
