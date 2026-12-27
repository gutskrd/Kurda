import type { PushLanguage } from '../texts.js';

/**
 * Hevalo's pushes in French, addressing the reader as tu, in the words the apps' notification list uses for the same
 * news, with a non-breaking space before a colon and inside the guillemets.
 */
export const fr: PushLanguage = {
  lines: {
    groupRemoved: { title: 'Retiré d’un groupe', body: 'Tu as été retiré de {group}. Un admin peut t’ajouter à nouveau.' },
    groupBannedDay: { title: 'Banni d’un groupe', body: 'Tu as été banni de {group} pour un jour.' },
    groupBannedWeek: { title: 'Banni d’un groupe', body: 'Tu as été banni de {group} pour une semaine.' },
    groupBannedForGood: { title: 'Banni d’un groupe', body: 'Tu as été banni de {group} définitivement.' },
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
      title: 'Tu as été ajouté à une famille',
      body: '{owner} t’a ajouté à sa famille sur Hevalo. Ta famille voit tes XP de la semaine. Tu peux la quitter dans Réglages › Famille.',
    },
    familyEnded: { title: 'Ta famille a pris fin', body: '{owner} a mis fin à la famille sur Hevalo.' },
    familyRemoved: { title: 'Tu ne fais plus partie d’une famille', body: '{owner} t’a retiré de sa famille sur Hevalo.' },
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
    leaguePromotion: { title: 'Tu es monté d’une ligue', body: 'La semaine dernière t’a fait monter d’une ligue. D’ici, la vue est plus belle.' },
    leagueTrophy: { title: 'Une semaine Pêla', body: 'Tu as fini dans les trois premiers de ton groupe Okyanûs la semaine dernière. Même les poissons applaudissent.' },
    badgeOne: { title: 'Un nouveau badge', body: 'Tu as obtenu {badge} aujourd’hui. Il te va bien.' },
    badgeSecret: { title: 'Un nouveau badge', body: 'Tu as trouvé un badge secret aujourd’hui. Comment as-tu fait ?' },
    badgeMany: { title: 'Nouveaux badges', body: 'Tu as obtenu {count} badges aujourd’hui. Il te faudra peut-être une plus grande étagère.' },
    messageGroupSticker: { title: '{group}', body: '{name} a envoyé un autocollant' },
    messageDirectSticker: { title: '{name}', body: 'T’a envoyé un autocollant' },
    messageGroupGift: { title: '{group}', body: '{name} a envoyé un cadeau 🎁' },
    messageGroupGame: { title: '{group}', body: '{name} invite tout le monde à jouer 🎮' },
    messageDirectGift: { title: '{name}', body: 'T’a envoyé un cadeau 🎁' },
    messageDirectGame: { title: '{name}', body: 'T’invite à jouer 🎮' },
    messageGroupHidden: { title: '{group}', body: '{name} a envoyé un message' },
    messageDirectHidden: { title: '{name}', body: 'T’a envoyé un message' },
    gardenWatered: { title: 'Un coup de main au jardin', body: '{name} a arrosé ton jardin. Tes plantes disent merci.' },
    gardenWord: { title: 'Une visite dans ton jardin', body: '{name} a laissé un petit mot gentil dans ton jardin. Les fleurs l’ont déjà lu.' },
    togetherAsked: { title: 'Apprendre ensemble', body: '{name} te propose d’apprendre ensemble cette semaine. À plusieurs, les mots sont plus légers.' },
    togetherBuilt: { title: 'Construit ensemble', body: 'Ce que votre cercle construisait est terminé, et tous les pouces sont intacts. Il ne manque plus que dans ton jardin.' },
    togetherCheered: { title: 'Bravo à toi', body: '{name} salue tes progrès. On l’a entendu jusqu’ici.' },
    mentionedPost: { title: 'On parle de toi', body: '{name} parle de toi dans une publication.' },
    mentionedComment: { title: 'On parle de toi', body: '{name} parle de toi dans un commentaire.' },
    mentionedBio: { title: 'On parle de toi', body: '{name} parle de toi sur son profil.' },
    usernameTicket: { title: 'Un changement gratuit de nom d’utilisateur', body: 'L’équipe Hevalo te l’offre. Utilise-le quand tu veux.' },
    plusTrialEnds: {
      title: 'Ta semaine gratuite se termine le {date}',
      body: 'Tu restes avec Hevalo+ ? Tu n’as rien à faire. Sinon, résilie avant dans la boutique d’applications de ton téléphone et tu ne paieras rien.',
    },
  },
  banReason: 'Raison : « {reason} »',
  askBack: 'Tu peux demander à revenir.',
};
