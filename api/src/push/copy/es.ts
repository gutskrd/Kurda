import type { PushLanguage } from '../texts.js';

/** Hevalo's pushes in Spanish, addressing the reader as tú, in the words the apps' notification list uses for the same news. */
export const es: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Te expulsaron de un grupo', body: 'Te expulsaron de {group}. Un administrador puede volver a añadirte.' },
    groupBannedDay: { title: 'Te vetaron en un grupo', body: 'Te vetaron en {group} durante un día.' },
    groupBannedWeek: { title: 'Te vetaron en un grupo', body: 'Te vetaron en {group} durante una semana.' },
    groupBannedForGood: { title: 'Te vetaron en un grupo', body: 'Te vetaron en {group} para siempre.' },
    groupRequestOne: { title: 'Solicitudes para volver', body: 'Alguien pidió volver a {group}.' },
    groupRequestMany: { title: 'Solicitudes para volver', body: '{count} personas pidieron volver a {group}.' },
    groupBack: { title: 'Solicitud aceptada', body: 'Has vuelto a {group}.' },
    groupAddAgain: { title: 'Solicitud aceptada', body: 'Un administrador puede volver a añadirte a {group}.' },
    groupDeclinedWait: {
      title: 'Solicitud no aceptada',
      body: 'Tu solicitud para volver a {group} no fue aceptada. Podrás volver a pedirlo el {date}.',
    },
    groupDeclinedClosed: {
      title: 'Solicitud no aceptada',
      body: 'Tu solicitud para volver a {group} no fue aceptada. Los administradores no aceptan más solicitudes tuyas para este grupo.',
    },
    familyJoined: { title: 'Alguien se unió a tu familia', body: '{name} se unió a tu familia en Hevalo.' },
    familyAdded: {
      title: 'Te añadieron a una familia',
      body: '{owner} te añadió a su familia en Hevalo. Tu familia ve tu XP de esta semana. Puedes salir en Ajustes › Familia.',
    },
    familyEnded: { title: 'Tu familia se cerró', body: '{owner} cerró la familia en Hevalo.' },
    familyRemoved: { title: 'Ya no estás en una familia', body: '{owner} te sacó de su familia en Hevalo.' },
    familyLeft: { title: 'Alguien salió de tu familia', body: '{name} salió de tu familia en Hevalo.' },
    familyAsked: { title: '{child} te pidió algo', body: '{child} quiere algo de pago. Puedes responder en Ajustes › Familia.' },
    familyThirteen: {
      title: '{child} ya tiene 13 años',
      body: '{child} ya puede tener su propia cuenta, vinculada a ti con el control parental. Puedes crearla en Ajustes › Familia.',
    },
    familyPinLockedHour: {
      title: 'Tu PIN familiar está bloqueado',
      body:
        'Alguien escribió mal el PIN familiar muchas veces en un móvil con el perfil de tu hijo o hija, así que está bloqueado durante una hora. ' +
        'Puedes elegir un PIN nuevo en Ajustes › Familia.',
    },
    familyPinLockedHours: {
      title: 'Tu PIN familiar está bloqueado',
      body:
        'Alguien escribió mal el PIN familiar muchas veces en un móvil con el perfil de tu hijo o hija, así que está bloqueado durante {hours} horas. ' +
        'Puedes elegir un PIN nuevo en Ajustes › Familia.',
    },
    parentalConnected: {
      title: 'Control parental conectado',
      body: '{teen} te ha conectado como su madre o padre. Ahora puedes ver su aprendizaje y ponerle límites.',
    },
    parentalParentAdded: {
      title: 'Se ha conectado otro padre o madre',
      body: '{parent} ahora también acompaña a {teen} y puede hacer los ajustes más estrictos, pero no más flexibles.',
    },
    parentalEndedByTeen: { title: 'Control parental finalizado', body: '{teen} te ha desconectado.' },
    parentalEndedLeft: { title: 'Control parental finalizado', body: 'La supervisión de {parent} ha terminado, como pediste.' },
    parentalEndedByParent: { title: 'Control parental finalizado', body: '{parent} ha dejado de supervisar tu cuenta.' },
    parentalEndedAccount: { title: 'Control parental finalizado', body: 'El control parental con {parent} ha terminado.' },
    parentalEndedAgeTeen: { title: 'Control parental finalizado', body: 'Ya tienes 18 años, así que el control parental ha terminado.' },
    parentalEndedAgeParent: { title: 'Control parental finalizado', body: 'El control parental ha terminado porque {teen} ya tiene 18 años.' },
    parentalLeaveAsked: { title: 'Piden dejar la supervisión', body: '{teen} ha pedido dejar la supervisión. Termina el {date}.' },
    parentalLeaveKept: { title: 'Seguís conectados', body: '{teen} ha decidido mantener la conexión.' },
    parentalBirthTeen: {
      title: 'Se corrigió tu mes de nacimiento',
      body: '{parent} ha corregido tu mes de nacimiento a {month}. Si no es correcto, escríbenos.',
    },
    parentalBirthParent: { title: 'Mes de nacimiento corregido', body: '{parent} ha corregido el mes de nacimiento de {teen} a {month}.' },
    parentalChangedTeen: {
      title: 'Tu control parental ha cambiado',
      body: '{parent} ha cambiado tus ajustes. Abre el control parental para ver lo que está fijado ahora.',
    },
    parentalChangedParent: {
      title: 'Control parental cambiado',
      body: '{parent} ha cambiado los ajustes de {teen}. Abre el control parental para ver lo que está fijado ahora.',
    },
    parentalZone: { title: 'Zona horaria cambiada', body: 'La zona horaria de {teen} ha cambiado a {zone}.' },
    leaguePromotion: { title: 'Has subido de liga', body: 'La semana pasada subiste de liga. Desde aquí arriba hay mejores vistas.' },
    leagueTrophy: { title: 'Una semana Pêla', body: 'La semana pasada quedaste entre los tres primeros de tu grupo Okyanûs. Hasta los peces aplauden.' },
    badgeOne: { title: 'Una insignia nueva', body: 'Hoy has conseguido {badge}. Te queda muy bien.' },
    badgeSecret: { title: 'Una insignia nueva', body: 'Hoy has encontrado una insignia secreta. ¿Cómo la has encontrado?' },
    badgeMany: { title: 'Insignias nuevas', body: 'Hoy has conseguido {count} insignias. Quizá necesites un estante más grande.' },
    messageGroupSticker: { title: '{group}', body: '{name} ha enviado una pegatina' },
    messageDirectSticker: { title: '{name}', body: 'Te ha enviado una pegatina' },
    messageGroupGift: { title: '{group}', body: '{name} ha enviado un regalo 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} invita a todos a jugar 🎮' },
    messageDirectGift: { title: '{name}', body: 'Te ha enviado un regalo 🎁' },
    messageDirectGame: { title: '{name}', body: 'Te invita a jugar 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} ha enviado un mensaje' },
    messageDirectHidden: { title: '{name}', body: 'Te ha enviado un mensaje' },
    gardenWatered: { title: 'Ayuda en tu jardín', body: '{name} pasó por tu jardín y lo regó. Tus plantas dan las gracias.' },
    gardenWord: { title: 'Una visita a tu jardín', body: '{name} pasó por tu jardín y te dejó unas palabras bonitas. Las flores ya las han leído.' },
    togetherAsked: { title: 'Aprender juntos', body: '{name} te invita a aprender juntos esta semana. Entre varios, las palabras pesan menos.' },
    togetherBuilt: { title: 'Construido entre todos', body: 'Lo que estaba construyendo vuestro círculo está terminado, y todos los pulgares siguen enteros. Espera en tu jardín.' },
    togetherCheered: { title: 'Te han felicitado', body: '{name} ha celebrado tu progreso. Se ha oído hasta aquí.' },
    mentionedPost: { title: 'Te han mencionado', body: '{name} te ha mencionado en una publicación.' },
    mentionedComment: { title: 'Te han mencionado', body: '{name} te ha mencionado en un comentario.' },
    mentionedBio: { title: 'Te han mencionado', body: '{name} te ha mencionado en su perfil.' },
    usernameTicket: { title: 'Un cambio gratis de nombre de usuario', body: 'Te lo regala el equipo de Hevalo. Úsalo cuando quieras.' },
    plusTrialEnds: {
      title: 'Tu semana gratis termina el {date}',
      body: '¿Te quedas con Hevalo+? No tienes que hacer nada. Si no, cancela antes en la tienda de aplicaciones de tu móvil y no pagarás.',
    },
  },
  banReason: 'Motivo: «{reason}»',
  askBack: 'Puedes pedir volver.',
};
