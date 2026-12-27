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
    leaguePromotion: { title: 'Bir lig yükseldin', body: 'Geçen hafta seni bir lig yukarı taşıdı. Buradan manzara daha güzel.' },
    leagueTrophy: { title: 'Bir Pêla haftası', body: 'Geçen hafta Okyanûs grubunda ilk üçe girdin. Balıklar bile alkışlıyor.' },
    badgeOne: { title: 'Yeni bir rozet', body: 'Bugün {badge} rozetini kazandın. Sana çok yakıştı.' },
    badgeSecret: { title: 'Yeni bir rozet', body: 'Bugün gizli bir rozet buldun. Onu nasıl buldun?' },
    badgeMany: { title: 'Yeni rozetler', body: 'Bugün {count} rozet kazandın. Daha büyük bir raf gerekebilir.' },
    messageGroupSticker: { title: '{group}', body: '{name} bir çıkartma gönderdi' },
    messageDirectSticker: { title: '{name}', body: 'Sana bir çıkartma gönderdi' },
    messageGroupGift: { title: '{group}', body: '{name} bir hediye gönderdi 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} herkesi oyuna davet ediyor 🎮' },
    messageDirectGift: { title: '{name}', body: 'Sana bir hediye gönderdi 🎁' },
    messageDirectGame: { title: '{name}', body: 'Seni oyuna davet ediyor 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} bir mesaj gönderdi' },
    messageDirectHidden: { title: '{name}', body: 'Sana bir mesaj gönderdi' },
    gardenWatered: { title: 'Bahçende yardım', body: '{name} uğradı ve bahçeni suladı. Bitkilerin teşekkür ediyor.' },
    gardenWord: { title: 'Bahçene bir ziyaret', body: '{name} bahçene uğradı ve sana güzel bir söz bıraktı. Çiçekler çoktan okudu.' },
    togetherAsked: { title: 'Birlikte öğrenin', body: '{name} bu hafta birlikte öğrenmeyi önerdi. Kelimeler birlikte daha hafif.' },
    togetherBuilt: { title: 'Birlikte yaptınız', body: 'Çemberinizin yaptığı şey tamamlandı, üstelik kimse parmağına vurmadı. Bahçende yerini bekliyor.' },
    togetherCheered: { title: 'Sana bir tebrik', body: '{name} ilerlemeni kutladı. Buradan bile duyduk.' },
    mentionedPost: { title: 'Senden bahsedildi', body: '{name} bir gönderide senden bahsetti.' },
    mentionedComment: { title: 'Senden bahsedildi', body: '{name} bir yorumda senden bahsetti.' },
    mentionedBio: { title: 'Senden bahsedildi', body: '{name} profilinde senden bahsetti.' },
    usernameTicket: { title: 'Ücretsiz bir kullanıcı adı değişikliği', body: 'Hevalo ekibinden sana bir hediye. İstediğin zaman kullan.' },
    plusTrialEnds: {
      title: 'Ücretsiz haftan {date} tarihinde bitiyor',
      body: 'Hevalo+ ile devam mı? Hiçbir şey yapmana gerek yok. Devam etmeyeceksen o tarihten önce telefonunun uygulama mağazasından iptal et, ödeme yapmazsın.',
    },
  },
  banReason: 'Sebep: “{reason}”',
  askBack: 'Geri dönmeyi isteyebilirsin.',
};
