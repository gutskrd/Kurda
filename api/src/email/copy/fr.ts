import type { EmailLanguage } from '../templates.js';

/**
 * Hevalo's emails in French: tu, as the app speaks, and vous to someone who sent a copyright notice, as the copyright
 * page does. A no-break space comes before : ? ! and inside « », as French sets them.
 */
export const fr: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Confirme ton adresse e-mail',
      text: 'Bienvenue sur Hevalo ! Le pigeon veut juste savoir s’il est à la bonne fenêtre.\n\nConfirme ton adresse e-mail pour terminer la création de ton compte : {link}\n\nCe lien est valable 24 heures. Si tu n’as pas créé de compte Hevalo, tu peux ignorer cet e-mail.\n\nL’équipe Hevalo',
      button: 'Confirmer mon adresse e-mail',
    },
    'verify-email-code': {
      subject: 'Ton code de vérification Hevalo',
      text: 'Bienvenue sur Hevalo ! Le pigeon t’a apporté ton code.\n\nPour terminer la création de ton compte, saisis ce code :\n\n{code}\n\nCe code est valable 15 minutes.\n\nSi tu n’as pas demandé ce code, tu peux ignorer cet e-mail.\n\nL’équipe Hevalo',
    },
    'password-reset': {
      subject: 'Réinitialise ton mot de passe',
      text: 'Bonjour {username},\n\nQuelqu’un a demandé à réinitialiser le mot de passe de ton compte Hevalo. Si c’était toi, choisis un nouveau mot de passe avec ce lien :\n\n{link}\n\nCe lien est valable une heure, et une seule fois.\n\nSi tu n’as rien demandé, tu peux ignorer cet e-mail : ton mot de passe reste le même.\n\nSi tu reçois ces e-mails à répétition sans les avoir demandés, écris-nous : nous t’aiderons à protéger ton compte.\n\nL’équipe Hevalo',
      button: 'Choisir un nouveau mot de passe',
    },
    'password-changed': {
      subject: 'Ton mot de passe a été modifié',
      text: 'Bonjour {username},\n\nLe mot de passe de ton compte Hevalo vient d’être modifié.\n\nSi c’était toi, tu n’as rien d’autre à faire.\n\nSinon, réinitialise ton mot de passe tout de suite (choisis « Mot de passe oublié ? » sur l’écran de connexion) et contacte l’assistance.\n\nL’équipe Hevalo',
    },
    'username-changed': {
      subject: 'Ton nom d’utilisateur a été modifié',
      text: 'Bonjour {username},\n\nLe nom d’utilisateur de ton compte Hevalo vient de passer de {previous} à {username} ({time}).\n\nSi c’était toi, tu n’as rien d’autre à faire. Ton ancien nom d’utilisateur reste réservé pour toi pendant {holdDays} jours, pour que personne d’autre ne puisse le prendre.\n\nSinon, change ton mot de passe tout de suite (Réglages › Mot de passe) et contacte l’assistance.\n\nL’équipe Hevalo',
    },
    'details-corrected': {
      subject: 'Nous avons corrigé les informations de ton compte',
      text: 'Bonjour {username},\n\nL’équipe Hevalo a corrigé ton compte. Voici ce qu’il indique maintenant :\n\nNom : {name}\nNom d’utilisateur : {username}\n\nTon mot de passe et tout ce que tu as fait restent les mêmes.\n\nSi quelque chose ne va pas, écris-nous.\n\nL’équipe Hevalo',
    },
    'email-move': {
      subject: 'Termine le transfert de ton compte Hevalo',
      text: 'Bonjour {username},\n\nL’équipe Hevalo transfère ton compte vers cette adresse e-mail. Pour terminer, choisis un nouveau mot de passe :\n\n{link}\n\nCe lien est valable trois jours, et une seule fois. Ensuite, tu te connectes avec cette adresse et le nouveau mot de passe. Cela te déconnecte de tous tes appareils.\n\nSi tu n’as rien demandé, tu peux ignorer cet e-mail : rien ne changera.\n\nL’équipe Hevalo',
      button: 'Choisir un nouveau mot de passe',
    },
    'email-moving': {
      subject: 'Ton compte Hevalo passe à une autre adresse e-mail',
      text: 'Bonjour {username},\n\nL’équipe Hevalo transfère ton compte vers l’adresse {address}. Le transfert se fait dès que le lien envoyé là-bas est utilisé.\n\nSi tu l’as demandé, tu n’as rien d’autre à faire.\n\nSinon, réinitialise ton mot de passe tout de suite (choisis « Mot de passe oublié ? » sur l’écran de connexion). Cela arrête le transfert.\n\nL’équipe Hevalo',
    },
    'oauth-no-password': {
      subject: 'Choisis un mot de passe pour ton compte',
      text: 'Bonjour {username},\n\nQuelqu’un a demandé à réinitialiser le mot de passe de ton compte Hevalo. Ton compte n’a pas encore de mot de passe, car tu te connectes avec un autre service.\n\nSi tu veux aussi pouvoir te connecter avec ton adresse e-mail et un mot de passe, choisis-en un ici : {link}\n\nCe lien est valable une heure. Si tu n’as rien demandé, tu peux ignorer cet e-mail : rien ne changera.\n\nL’équipe Hevalo',
      button: 'Choisir un mot de passe',
    },
    'deletion-notice': {
      subject: 'Ton compte va être supprimé',
      text: 'Bonjour {username},\n\nTu nous as demandé de supprimer ton compte Hevalo. Il sera supprimé définitivement dans {graceDays} jours, avec tout son contenu.\n\nSi tu changes d’avis, reconnecte-toi d’ici là : la suppression sera annulée, et ton compte comme ta progression resteront intacts.\n\nSi tu n’as pas fait cette demande, connecte-toi maintenant et change ton mot de passe.\n\nL’équipe Hevalo',
    },
    'moderation-urgent': {
      subject: 'Un nouveau signalement urgent à examiner',
      text: 'Un nouveau signalement urgent sur Hevalo doit être examiné dès que possible.\n\nOuvre-le ici : {link}\n\nLa modération Hevalo',
      button: 'Ouvrir le signalement',
    },
    'copyright-received': {
      subject: 'Nous avons bien reçu votre notification de droit d’auteur ({reference})',
      text: 'Merci. Nous avons bien reçu votre notification de droit d’auteur concernant {link}.\n\nVotre référence est {reference}. Une personne de Hevalo va l’examiner et vous communiquera notre décision par e-mail.\n\nSi vous souhaitez ajouter quelque chose, écrivez à {contact} en indiquant votre référence.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Votre notification de droit d’auteur : contenu retiré ({reference})',
      text: 'Nous avons examiné votre notification de droit d’auteur {reference} et avons retiré le contenu signalé, ou en avons bloqué l’accès.\n\nLa personne qui l’a publié en a été informée, avec la raison. Si elle envoie une contre-notification, nous vous en transmettrons une copie.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Votre notification de droit d’auteur : notre décision ({reference})',
      text: 'Nous avons examiné votre notification de droit d’auteur {reference}, l’avons jugée fondée et avons pris des mesures contre le compte concerné.\n\nVotre notification ne désignait pas une publication précise que nous aurions pu retirer : rien n’a donc été retiré à la suite de celle-ci. Si le contenu se trouve encore sur Hevalo, écrivez à {contact} en indiquant le lien exact et votre référence.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Votre notification de droit d’auteur : notre décision ({reference})',
      text: 'Nous avons examiné votre notification de droit d’auteur {reference} et n’avons pas retiré le contenu. La notification ne nous a pas permis de confirmer qu’il porte atteinte à vos droits.\n\nSi vous pouvez nous en dire plus, écrivez à {contact} en indiquant votre référence.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Une contre-notification à votre notification de droit d’auteur ({reference})',
      text: 'La personne qui a publié le contenu signalé dans {reference} a envoyé une contre-notification. Elle affirme qu’il a été retiré par erreur ou à la suite d’une mauvaise identification. Sa contre-notification, telle qu’elle l’a envoyée :\n\nNom : {name}\nAdresse : {address}\nTéléphone : {phone}\nE-mail : {email}\n\nDéclaration :\n{statement}\n\nElle déclare sous peine de parjure croire de bonne foi que le contenu a été retiré par erreur ou à la suite d’une mauvaise identification, accepte la compétence des tribunaux désignés par 17 U.S.C. §512(g)(3)(D) et accepte de recevoir de votre part la signification des actes de procédure. Signé : {signature}\n\nSi vous ne nous indiquez pas à {contact}, avant le {restoreDate}, que vous avez engagé une action en justice pour faire cesser la violation, nous pourrons remettre le contenu en ligne.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Nouvelle connexion à ton compte Hevalo',
      text: 'Bonjour {username},\n\nNous avons remarqué une nouvelle connexion à ton compte Hevalo, depuis un appareil sur lequel il n’avait encore jamais été utilisé ({time}).\n\nSi c’était toi, tu n’as rien à faire.\n\nSinon, réinitialise ton mot de passe tout de suite (choisis « Mot de passe oublié ? » sur l’écran de connexion). Cela te déconnecte de tous tes appareils.\n\nL’équipe Hevalo',
    },
    'session-ended': {
      subject: 'Pour protéger ton compte, nous avons déconnecté un de tes appareils',
      text: 'Bonjour {username},\n\nLa connexion Hevalo d’un de tes appareils a été utilisée depuis un autre appareil ({time}). Cela peut vouloir dire que quelqu’un l’a copiée : nous avons donc déconnecté cet appareil pour protéger ton compte.\n\nSi c’était toi, reconnecte-toi simplement.\n\nSinon, réinitialise ton mot de passe tout de suite (choisis « Mot de passe oublié ? » sur l’écran de connexion). Cela te déconnecte de tous tes appareils.\n\nL’équipe Hevalo',
    },
    'sign-in-attempts': {
      subject: 'Nombreuses tentatives de connexion échouées sur ton compte Hevalo',
      text: 'Bonjour {username},\n\nQuelqu’un a essayé plusieurs mots de passe erronés sur ton compte Hevalo. Nous avons donc suspendu pour un moment les connexions depuis de nouveaux appareils ({time}). Les appareils que tu utilises déjà ne sont pas concernés.\n\nSi c’était toi, patiente un peu ou réinitialise ton mot de passe (choisis « Mot de passe oublié ? » sur l’écran de connexion).\n\nSinon, ton mot de passe n’a pas été modifié, mais il est conseillé d’en choisir un nouveau, que tu n’utilises nulle part ailleurs.\n\nL’équipe Hevalo',
    },
    'security-alert': {
      subject: 'Alerte de sécurité Hevalo : {headline}',
      text: 'Quelque chose sur Hevalo demande ton attention :\n\n{list}\n\nOuvre le journal de sécurité pour voir ce qui s’est passé, et marque-le comme examiné : {link}\n\nSi c’était toi, tu n’as rien d’autre à faire. Sinon, change ton mot de passe tout de suite.\n\nLa sécurité Hevalo',
      button: 'Ouvrir le journal de sécurité',
    },
    'account-suspended': {
      subject: 'Ton compte Hevalo est suspendu',
      text: 'Bonjour {username},\n\nTon compte Hevalo est suspendu jusqu’au {until}. {statement}\n\nLa règle : {rule}.\n\n{content}\n\n{review}\n\nTu penses que nous nous sommes trompés ? Dans les six mois, tu peux demander qu’une personne réexamine la décision. Connecte-toi pour en lire la raison et demander un réexamen : {link}\n\nTu peux aussi porter cette décision devant un tribunal, ou la soumettre à un organisme certifié de règlement extrajudiciaire des litiges.\n\nDepuis cette page, tu peux aussi demander une copie de tes données ou la suppression de ton compte.\n\nL’équipe Hevalo',
      button: 'Se connecter à Hevalo',
    },
    'account-closed': {
      subject: 'Ton compte Hevalo a été fermé',
      text: 'Bonjour {username},\n\nTon compte Hevalo a été fermé, et tu ne peux plus l’utiliser. {statement}\n\nLa règle : {rule}.\n\n{content}\n\n{review}\n\nTu penses que nous nous sommes trompés ? Dans les six mois, tu peux demander qu’une personne réexamine la décision. Connecte-toi pour en lire la raison et demander un réexamen : {link}\n\nTu peux aussi porter cette décision devant un tribunal, ou la soumettre à un organisme certifié de règlement extrajudiciaire des litiges.\n\nDepuis cette page, tu peux aussi demander une copie de tes données ou la suppression de ton compte.\n\nL’équipe Hevalo',
      button: 'Se connecter à Hevalo',
    },
    'parental-ended': {
      subject: 'Le contrôle parental de {teen} a pris fin',
      text: 'Bonjour {username},\n\n{teen} a retiré ton compte de son contrôle parental sur Hevalo ({time}). Tu ne peux plus voir son temps d’apprentissage ni sa progression, ni modifier ses réglages.\n\nSi vous souhaitez être de nouveau liés, parlez-en d’abord ensemble. Tu peux créer un nouveau code dans Réglages › Contrôle parental, que {teen} pourra saisir sur son propre compte.\n\nL’équipe Hevalo',
    },
    'parental-parent-added': {
      subject: 'Un autre parent a été lié à {teen}',
      text: 'Bonjour {username},\n\nLe compte {parent} a été lié à celui de {teen} en tant que parent sur Hevalo ({time}). Il permet désormais de voir le temps d’apprentissage et la progression de {teen}, et de rendre les réglages plus stricts, mais pas plus souples.\n\nSi tu ne sais pas de qui il s’agit, parles-en avec {teen} et contacte l’assistance. {teen} peut aussi demander à mettre fin au suivi d’un parent dans Réglages › Contrôle parental.\n\nL’équipe Hevalo',
    },
    'parental-leave-requested': {
      subject: '{teen} a demandé à arrêter le suivi',
      text: 'Bonjour {username},\n\n{teen} a demandé sur Hevalo à mettre fin à ton suivi ({time}). Le suivi prendra fin le {endsOn}, sauf si tu laisses {teen} partir avant. D’ici là, tout reste comme tu l’as réglé.\n\nLe mieux est d’en parler ensemble. Si tu veux laisser {teen} partir dès maintenant, ouvre Réglages › Contrôle parental › {teen}.\n\nL’équipe Hevalo',
    },
    'family-child-added': {
      subject: 'Tu as créé un profil enfant pour {child}',
      text: 'Bonjour {username},\n\nTu as créé un profil enfant pour {child} sur Hevalo ({time}). En tant que parent, tu as accepté que Hevalo conserve ce dont son apprentissage a besoin : prénom ou surnom, mois et année de naissance, avatar, apprentissage et temps passé dans l’app, fuseau horaire et langue de son téléphone, ainsi que les téléphones sur lesquels le profil est connecté. Ces données servent uniquement à son apprentissage et à tes contrôles : elles ne sont jamais utilisées pour la publicité ni vendues. Hors de ta famille, les autres ne voient que deux choses : ses coups dans les jeux, où il apparaît comme « Joueur » suivi d’un numéro, et, sur un certificat qu’il obtient, son prénom et l’initiale de son nom de famille. Seuls les services qui hébergent Hevalo, envoient ses e-mails et livrent ses notifications les traitent.\n\nTu peux à tout moment voir son apprentissage, télécharger ses données et supprimer le profil dans Réglages › Famille. Comment Hevalo prend soin des données des enfants : {privacy}\n\nSi tu n’as pas créé ce profil, ou si tu veux le supprimer maintenant, ouvre ce lien : {link}\n\nIl t’indique de quel profil il s’agit et ne le supprime qu’une fois que tu as confirmé sur place. Le lien est valable 7 jours. Passé ce délai, supprime le profil dans l’app.\n\nL’équipe Hevalo',
      button: 'Voir le profil et le supprimer',
    },
    'family-child-unused': {
      subject: 'Le profil de {child} sera bientôt supprimé',
      text: 'Bonjour {username},\n\nPersonne n’a utilisé le profil enfant de {child} sur Hevalo depuis onze mois. Un profil enfant inutilisé est supprimé au bout d’un an, avec tout son contenu : celui-ci le sera donc dans un mois environ.\n\nPour le garder, ouvre ce lien : {link}\n\nLe lien est valable 45 jours. Si tu préfères qu’il disparaisse dès maintenant, supprime-le dans Réglages › Famille.\n\nL’équipe Hevalo',
      button: 'Garder le profil',
    },
    'plus-trial-ends': {
      subject: 'Ta semaine gratuite de Hevalo+ se termine le {date}',
      text: 'Bonjour {username},\n\nTa semaine gratuite de Hevalo+ se termine le {date}. Si tu continues, ta formule commence ce jour-là, avec son premier paiement.\n\nPour arrêter, résilie avant cette date dans la boutique d’applications de ton téléphone : {link}\n\nDans tous les cas, toutes les leçons restent gratuites.\n\nL’équipe Hevalo',
      button: 'Gérer ton abonnement',
    },
    'plus-renews': {
      subject: 'Ton Hevalo+ annuel se renouvelle le {date}',
      text: 'Bonjour {username},\n\nTon Hevalo+ annuel se renouvelle le {date}, avec le paiement de l’année à venir. Si tu restes, tu n’as rien à faire.\n\nPour changer de formule ou résilier, ouvre la boutique d’applications de ton téléphone avant cette date : {link}\n\nMerci de faire vivre Hevalo.\n\nL’équipe Hevalo',
      button: 'Gérer ton abonnement',
    },
    'plus-renews-half': {
      subject: 'Ton Hevalo+ semestriel se renouvelle le {date}',
      text: 'Bonjour {username},\n\nTon Hevalo+ semestriel se renouvelle le {date}, avec le paiement des six mois à venir. Si tu restes, tu n’as rien à faire.\n\nPour changer de formule ou résilier, ouvre la boutique d’applications de ton téléphone avant cette date : {link}\n\nMerci de faire vivre Hevalo.\n\nL’équipe Hevalo',
      button: 'Gérer ton abonnement',
    },
    'plus-anniversary': {
      subject: 'Ton Hevalo+ mensuel : prochain renouvellement le {date}',
      text: 'Bonjour {username},\n\nUn petit rappel une fois par an, pour qu’aucun prélèvement ne te surprenne : ton Hevalo+ se renouvelle chaque mois, la prochaine fois le {date}, avec le paiement de ce mois-là. Si tu restes, tu n’as rien à faire.\n\nPour changer de formule ou résilier, ouvre la boutique d’applications de ton téléphone : {link}\n\nMerci de faire vivre Hevalo.\n\nL’équipe Hevalo',
      button: 'Gérer ton abonnement',
    },
  },
  help: 'Besoin d’aide ? Il suffit d’écrire à {email}.',
  fallback: 'Si le bouton ne fonctionne pas, copie ce lien :',
};
