import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in French, addressing the reader as tu, in the words the apps' notification list uses for the same
 * news, with a non-breaking space before a colon and inside the guillemets.
 */
export const fr: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Tu n’es plus dans un groupe', body: 'Tu ne fais plus partie de {group}. Un admin peut t’ajouter à nouveau.' },
    groupBannedDay: { title: 'Accès à un groupe retiré', body: 'Tu n’as plus accès à {group} pendant un jour.' },
    groupBannedWeek: { title: 'Accès à un groupe retiré', body: 'Tu n’as plus accès à {group} pendant une semaine.' },
    groupBannedForGood: { title: 'Accès à un groupe retiré', body: 'Tu n’as plus accès à {group}, définitivement.' },
    groupRequestOne: { title: 'Demandes de retour', body: 'Quelqu’un a demandé à revenir dans {group}.' },
    groupRequestMany: { title: 'Demandes de retour', body: '{count} personnes ont demandé à revenir dans {group}.' },
    groupBack: { title: 'Demande acceptée', body: 'Tu es de retour dans {group}.' },
    groupAddAgain: { title: 'Demande acceptée', body: 'Un admin peut t’ajouter à {group} à nouveau.' },
    groupDeclinedWait: {
      title: 'Demande refusée',
      body: 'Ta demande pour revenir dans {group} n’a pas été acceptée. Tu pourras redemander le {date}.',
    },
    groupDeclinedClosed: {
      title: 'Demande refusée',
      body: 'Ta demande pour revenir dans {group} n’a pas été acceptée. Les admins n’acceptent plus de demandes de ta part pour ce groupe.',
    },
    familyJoined: { title: 'Quelqu’un a rejoint ta famille', body: '{name} a rejoint ta famille sur Hevalo.' },
    familyAdded: {
      title: 'Une famille t’accueille',
      body: '{owner} te fait entrer dans sa famille sur Hevalo. Ta famille voit tes XP de la semaine. Tu peux la quitter dans Réglages › Famille.',
    },
    familyEnded: { title: 'Ta famille a pris fin', body: '{owner} a mis fin à la famille sur Hevalo.' },
    familyRemoved: { title: 'Tu ne fais plus partie d’une famille', body: '{owner} a modifié sa famille sur Hevalo.' },
    familyLeft: { title: 'Quelqu’un a quitté ta famille', body: '{name} a quitté ta famille sur Hevalo.' },
    familyAsked: {
      title: '{child} t’a demandé quelque chose',
      body: '{child} aimerait quelque chose de payant. Tu peux répondre dans Réglages › Famille.',
    },
    familyThirteen: {
      title: '{child} a 13 ans maintenant',
      body: '{child} peut maintenant avoir son propre compte, toujours relié à toi par le contrôle parental. Tu peux le créer dans Réglages › Famille.',
    },
    familyPinLockedHour: {
      title: 'Ton code PIN de famille est bloqué',
      body:
        'Quelqu’un a saisi plusieurs fois un mauvais code PIN de famille sur un téléphone passé sur le profil de ton enfant : ' +
        'il est bloqué pendant une heure. ' +
        'Tu peux en choisir un nouveau dans Réglages › Famille.',
    },
    familyPinLockedHours: {
      title: 'Ton code PIN de famille est bloqué',
      body:
        'Quelqu’un a saisi plusieurs fois un mauvais code PIN de famille sur un téléphone passé sur le profil de ton enfant : ' +
        'il est bloqué pendant {hours} heures. ' +
        'Tu peux en choisir un nouveau dans Réglages › Famille.',
    },
    parentalConnected: {
      title: 'Contrôle parental associé',
      body: '{teen} t’a associé comme parent. Tu peux maintenant voir son apprentissage et fixer ses limites.',
    },
    parentalParentAdded: {
      title: 'Un autre parent est associé',
      body: '{parent} suit maintenant aussi {teen} et peut rendre les réglages plus stricts, mais pas plus souples.',
    },
    parentalEndedByTeen: { title: 'Contrôle parental arrêté', body: '{teen} t’a dissocié.' },
    parentalEndedLeft: { title: 'Contrôle parental arrêté', body: 'Le suivi par {parent} a pris fin, comme tu l’avais demandé.' },
    parentalEndedByParent: { title: 'Contrôle parental arrêté', body: '{parent} a arrêté de suivre ton compte.' },
    parentalEndedAccount: { title: 'Contrôle parental arrêté', body: 'Le contrôle parental avec {parent} est terminé.' },
    parentalEndedAgeTeen: { title: 'Contrôle parental arrêté', body: 'Tu as 18 ans maintenant : le contrôle parental est terminé.' },
    parentalEndedAgeParent: { title: 'Contrôle parental arrêté', body: 'Le contrôle parental est terminé : {teen} a maintenant 18 ans.' },
    parentalLeaveAsked: { title: 'Demande d’arrêt du suivi', body: '{teen} a demandé l’arrêt du suivi. Il prend fin le {date}.' },
    parentalLeaveKept: { title: 'Le lien est gardé', body: '{teen} a choisi de garder le lien.' },
    parentalBirthTeen: {
      title: 'Ton mois de naissance a été corrigé',
      body: '{parent} a corrigé ton mois de naissance en {month}. Si c’est faux, écris-nous.',
    },
    parentalBirthParent: { title: 'Mois de naissance corrigé', body: '{parent} a corrigé le mois de naissance de {teen} en {month}.' },
    parentalChangedTeen: {
      title: 'Ton contrôle parental a changé',
      body: '{parent} a modifié tes réglages. Ouvre le contrôle parental pour voir ce qui est réglé maintenant.',
    },
    parentalChangedParent: {
      title: 'Contrôle parental modifié',
      body: '{parent} a modifié les réglages de {teen}. Ouvre le contrôle parental pour voir ce qui est réglé maintenant.',
    },
    parentalZone: { title: 'Fuseau horaire modifié', body: 'Le fuseau horaire de {teen} est passé à {zone}.' },
    leaguePromotion: { title: 'Tu montes ! 🏔️', body: 'Belle vue d’ici.' },
    leagueTrophy: { title: 'Dans les trois premiers ! 🏆', body: 'Même les poissons applaudissent.' },
    badgeOne: { title: 'Nouveau badge : {badge}', body: 'Il te va bien.' },
    badgeSecret: { title: 'Un badge secret ! 🤫', body: 'Comment tu as fait ?' },
    badgeMany: { title: '{count} nouveaux badges', body: 'Il te faut une étagère plus grande.' },
    messageGroupVoice: { title: '{group}', body: '{name} a envoyé un message vocal' },
    messageDirectVoice: { title: '{name}', body: 'T’a envoyé un message vocal' },
    messageGroupSticker: { title: '{group}', body: '{name} a envoyé un autocollant' },
    messageDirectSticker: { title: '{name}', body: 'T’a envoyé un autocollant' },
    messageGroupPost: { title: '{group}', body: '{name} a partagé une publication' },
    messageDirectPost: { title: '{name}', body: 'A partagé une publication avec toi' },
    messageGroupGift: { title: '{group}', body: '{name} a envoyé un cadeau 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} : {game}. Qui joue ? 🎮' },
    messageDirectGift: { title: '{name}', body: 'T’a envoyé un cadeau 🎁' },
    messageDirectGame: { title: '{name}', body: '{game}. Tu joues ? 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} a envoyé un message' },
    messageDirectHidden: { title: '{name}', body: 'T’a envoyé un message' },
    gardenWatered: { title: '{name} a arrosé ton jardin 💧', body: 'Tes plantes disent merci.' },
    gardenWord: { title: '{name} est passé par ton jardin', body: 'Avec un petit mot gentil.' },
    togetherAsked: { title: '{name} veut apprendre avec toi', body: 'À deux, c’est plus drôle.' },
    togetherBuilt: { title: 'Vous l’avez construit ! 🔨', body: 'Et tous les pouces vont bien.' },
    togetherCheered: { title: '{name} t’applaudit 👏', body: 'Je l’ai entendu d’ici.' },
    jointAsked: { title: '{name} veut dessiner avec toi ✏️', body: 'Une feuille, plein de mains. Gare aux coudes !' },
    jointJoined: { title: '{name} a dit oui ! ✏️', body: 'La feuille est prête. Viens dessiner !' },
    jointDeclined: { title: '{name} ne peut pas cette fois', body: 'Plus de place sur la feuille pour toi !' },
    jointPosted: { title: 'Votre publication est en ligne 🎉', body: 'Celle-là mérite le frigo.' },
    mentionedPost: { title: '{name} parle de toi', body: 'Dans une publication. Tu viens voir ?' },
    mentionedComment: { title: '{name} parle de toi', body: 'Dans un commentaire. Tu viens voir ?' },
    mentionedBio: { title: '{name} parle de toi', body: 'Sur son profil. Tu viens voir ?' },
    usernameTicket: { title: 'Un cadeau de Hevalo 🎁', body: 'Un changement de nom gratuit.' },
    detailsCorrected: { title: 'Tes informations ont été corrigées', body: 'L’équipe Hevalo a mis ton compte à jour.' },
    emailMoving: { title: 'Ton compte est transféré', body: 'Vers un autre e-mail. Pas toi ? Arrête tout.' },
    followed: { title: '{name} te suit 👋', body: 'Suis en retour et vous êtes amis.' },
    friendsNow: { title: '{name} et toi êtes amis 🎉', body: 'Dis-lui silav !' },
    followRequest: { title: '{name} veut te suivre 👋', body: 'Tu es d’accord ?' },
    letIn: { title: '{name} a accepté ta demande 🎉', body: 'Viens voir ses publications.' },
    sharedPhoto: { title: '{name} a publié une photo 📷', body: 'Viens voir.' },
    sharedPoll: { title: '{name} pose une question 🤔', body: 'Tu en dis quoi ?' },
    sharedVoice: { title: '{name} a enregistré quelque chose 🎧', body: 'Appuie sur lecture.' },
    sharedWords: { title: '{name} a écrit quelque chose ✍️', body: 'Viens le lire.' },
    sharedDay: { title: '{name} partage sa journée', body: 'Jette un œil 👀' },
    commented: { title: '{name} sous ta publication 💬', body: 'Viens le lire.' },
    answered: { title: '{name} t’a répondu 💬', body: 'Viens le lire.' },
    reactedPost: { title: '{name} a réagi {emoji}', body: 'À ta publication.' },
    reactedDay: { title: '{name} a réagi {emoji}', body: 'À ta journée.' },
    postGift: { title: '{name} offre un cadeau à ta publication 🎁', body: 'Viens le voir.' },
    postGiftUnnamed: { title: 'Un cadeau sous ta publication 🎁', body: 'Viens le voir.' },
    plusTrialEnds: {
      title: 'Ta semaine gratuite se termine le {date}',
      body: 'Tu restes avec Hevalo+ ? Tu n’as rien à faire. Sinon, résilie avant dans la boutique d’applications de ton téléphone et tu ne paieras rien.',
    },
  },
  games: { stories: 'Histoires' },
  banReason: 'Raison : « {reason} »',
  askBack: 'Tu peux demander à revenir.',
};
