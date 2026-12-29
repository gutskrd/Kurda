/**
 * What is bought and given, registered in two steps at their places in `buildApp`: cosmetics, purchases from the app
 * stores with their fraud checks, and the economy's monitoring; then the shop, gifts, bundles and art, with the games'
 * invites, the social rail and tournaments, which need the chats set up before them.
 */
import type { FastifyInstance } from 'fastify';
import type { AchievementsService } from '../achievements/service.js';
import { appUpdateOfRequest, registerAppVersionRoutes } from '../appversion/routes.js';
import type { AppVersionService } from '../appversion/service.js';
import { ArtOverrideService } from '../art/overrides.js';
import { registerArtRoutes } from '../art/routes.js';
import type { BadgeService } from '../badges/service.js';
import { ChatService } from '../chat/service.js';
import type { AppConfig } from '../config/env.js';
import { registerCosmeticsRoutes } from '../cosmetics/routes.js';
import { CosmeticsService } from '../cosmetics/service.js';
import type { EarnService } from '../earn/service.js';
import { registerEconomyRoutes } from '../economy/routes.js';
import { EconomyService } from '../economy/service.js';
import { createEmailProvider } from '../email/provider.js';
import { EmailService } from '../email/service.js';
import { registerFraudRoutes } from '../fraud/routes.js';
import { FraudService } from '../fraud/service.js';
import type { FriendService } from '../friends/service.js';
import { registerGiftRoutes } from '../gifts/routes.js';
import { confirmSecretFrom } from '../gifts/safety.js';
import { GiftService } from '../gifts/service.js';
import type { GroupService } from '../groups/service.js';
import { PlusReminders } from '../iap/reminders.js';
import { registerIapRoutes } from '../iap/routes.js';
import { IapService } from '../iap/service.js';
import { assertProductionVerifier, createReceiptVerifier, purchasesOff } from '../iap/verifier.js';
import { sendEmailJob } from '../jobs/email.js';
import { makePushSendJob } from '../jobs/push-jobs.js';
import { registerLogoDaysRoutes } from '../logodays/routes.js';
import { registerMaintenanceRoutes } from '../maintenance/routes.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import type { MaintenanceService } from '../maintenance/service.js';
import type { InboxService } from '../notifications/inbox-service.js';
import { progressNotices } from '../notifications/progress-notices.js';
import type { PlayEvents } from '../play/events.js';
import { registerPlayRoutes } from '../play/routes.js';
import type { PushService } from '../push/service.js';
import { registerShopAdminRoutes } from '../shop/admin-routes.js';
import { registerBundleRoutes } from '../shop/bundle-routes.js';
import type { BundleService } from '../shop/bundles.js';
import { RefreshedNotices } from '../shop/refreshed.js';
import { registerShopRoutes } from '../shop/routes.js';
import type { ShopService } from '../shop/service.js';
import { registerSocialRailRoutes } from '../social/rail-routes.js';
import { registerTournamentRoutes } from '../tournament/routes.js';
import { TournamentService } from '../tournament/service.js';
import { registerVaultRoutes } from '../vault/routes.js';
import type { WalletService } from '../wallet/service.js';
import type { XpService } from '../xp/service.js';
import type { LiveSocial } from './community.js';

/**
 * Profile cosmetics, payment fraud review, purchases from the app stores with their billing reminders, and the economy's
 * daily faucet and sink stats.
 */
export function registerPurchases(
  app: FastifyInstance,
  config: AppConfig,
  deps: { wallet: WalletService; inbox: InboxService; push: PushService; publicUrl: (key: string) => string | null },
): { economy: EconomyService; subscriptions: IapService | null; plusReminders: PlusReminders } {
  // The shop is registered with gifts, below the chats a gift is posted in. Profile cosmetics: equipping (access checked
  // on the server) and favourites.
  registerCosmeticsRoutes(app, new CosmeticsService(app.db));
  // Payment fraud: suspicious purchases are held for admin review.
  const fraudService = new FraudService(app.db, deps.wallet);
  registerFraudRoutes(app, fraudService);
  // a stub verifier in production stops the boot here (iap/verifier.ts)
  const receiptVerifier = assertProductionVerifier(config, createReceiptVerifier(config));
  if (config.NODE_ENV === 'production' && purchasesOff(config)) {
    app.log.warn(
      'IAP is switched off (IAP_PURCHASES_OFF=true): purchases are REFUSED with 503 IAP_UNAVAILABLE ' +
        'and the apps hide buying. Set the store credentials, then turn the flag off.',
    );
    if (config.IAP_ALLOW_STUB === 'true') {
      app.log.warn('IAP_ALLOW_STUB is the old name for IAP_PURCHASES_OFF and is read as it: rename it in the dashboard.');
    }
  } else if (config.NODE_ENV === 'production') {
    // Which stores sell, for the deploy log: each opens once its own credentials are set.
    app.log.info({ apple: receiptVerifier.sells?.('apple') !== false, google: receiptVerifier.sells?.('google') !== false }, 'IAP store purchases open');
  }
  const iap = new IapService(app.db, deps.wallet, receiptVerifier, config, fraudService, deps.publicUrl, app.log);
  registerIapRoutes(app, iap, config, receiptVerifier);

  // Economy monitoring: the ledger rolled into daily faucet and sink stats.
  const economy = new EconomyService(app.db);
  registerEconomyRoutes(app, economy);
  // Reminders before a free week ends or a yearly plan renews (jobs/sweeps.ts). Email goes through the job queue when
  // there is one, else straight to the provider, so a reminder of a charge never waits on a queue that is not there.
  let directEmail: EmailService | null = null;
  const plusReminders = new PlusReminders(app.db, {
    inbox: deps.inbox,
    mail: async (email, key) => {
      if (app.jobs) {
        await app.jobs.enqueue(sendEmailJob, email, { idempotencyKey: key });
        return;
      }
      directEmail ??= new EmailService(app.db, createEmailProvider(config, app.log));
      await directEmail.send(email.to, email.template, email.vars, email.locale ?? 'en', { idempotencyKey: key });
    },
    // Without a queue nothing can wait for the morning, so a push due at night is left to the email and the notice.
    push: async (userId, notification, delayMs, key) => {
      if (app.jobs) {
        await app.jobs.enqueue(makePushSendJob(deps.push), { userId, notification, recorded: true }, { delayMs, idempotencyKey: key });
        return;
      }
      if (delayMs === 0) await deps.push.deliver(userId, notification);
    },
    log: app.log,
  });
  // subscriptions at their end are asked about again (jobs/sweeps.ts), when the stores can be asked
  return { economy, subscriptions: receiptVerifier.refreshSubscription ? iap : null, plusReminders };
}

/**
 * The shop and gifts (a gift bought in the shop or from a chat arrives as a chat message either way, so it needs both
 * chats), bundles and art; taking Hevalo offline and the oldest app version allowed; the gift vault; inviting friends
 * to any online game; the social rail; and tournaments.
 */
export function registerShopAndPlay(
  app: FastifyInstance,
  config: AppConfig,
  deps: LiveSocial & {
    wallet: WalletService;
    shop: ShopService;
    bundles: BundleService;
    friends: FriendService;
    groups: GroupService;
    inbox: InboxService;
    push: PushService;
    xp: XpService;
    badges: BadgeService;
    earn: EarnService;
    achievements: AchievementsService;
    playEvents: PlayEvents;
    maintenance: MaintenanceService;
    appVersions: AppVersionService;
    adminTotp: AdminTotpService;
    publicUrl: (key: string) => string | null;
  },
): void {
  const { shop, friends, groupChat, realtime, inbox, moderation, messagePushes } = deps;
  const gifts = new GiftService(
    app.db,
    {
      wallet: deps.wallet,
      shop,
      friends,
      groupChat,
      realtime: {
        notifyUser: (uid, ev) => realtime.notifyUser(uid, ev),
        publish: (r, ev) => realtime.publish(r, ev),
      },
      inbox,
      notices: progressNotices({ inbox, push: deps.push, jobs: app.jobs }),
      moderation,
      badges: deps.badges,
      log: app.log,
      messagePushes,
      // big gifts' confirmations, signed apart from the access tokens the same secret signs
      confirmSecret: confirmSecretFrom(config.JWT_SECRET),
    },
    deps.publicUrl,
  );
  registerShopRoutes(app, shop, {
    gifts,
    // Owners of items whose art was replaced get the one-time notice and keep the item.
    refreshed: new RefreshedNotices(app.db),
  });
  // the admin's art uploads, partial edits, and delete-or-retire
  registerShopAdminRoutes(app, shop, config);
  // themed sets sold for less than their parts, gifts for the bag included
  registerBundleRoutes(app, deps.bundles);
  // Pictures put in place of the built-in art: badges, emblems, frames, default avatars, event banners.
  registerArtRoutes(app, new ArtOverrideService(app.db, deps.publicUrl));
  // taking Hevalo offline for a while, and the status the apps ask while it is
  const { appVersions } = deps;
  registerMaintenanceRoutes(app, deps.maintenance, deps.adminTotp, (header) => appUpdateOfRequest(appVersions, header));
  // the oldest phone app version allowed and the newest in the stores
  registerAppVersionRoutes(app, appVersions, deps.adminTotp);
  registerLogoDaysRoutes(app);
  registerGiftRoutes(app, gifts);
  // the gift vault: a Hevalo+ member who is a known adult sells gifts given to them back to Hevalo for Zêr
  registerVaultRoutes(app);

  // Inviting friends to any online game, game cards in chats, and playing again: one join rule and invite flow for all.
  registerPlayRoutes(app, {
    events: deps.playEvents,
    xp: deps.xp,
    friends,
    groups: deps.groups,
    inbox,
    // An invite's card is not pushed as a message: the invite pushes itself, and not when it is held from the friend.
    chat: new ChatService(app.db, friends, { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) }, moderation),
    groupChat,
    stories: deps.storyGames,
    multiplayer: deps.multiplayer,
    pushes: messagePushes,
  });

  // The social rail's single read, so a poll cannot leave the badge and list disagreeing.
  registerSocialRailRoutes(app, { friends, groups: deps.groups, groupChat, inbox });

  // Tournaments: admin brackets with admin-entered results, shown by no client until there is a game to play.
  registerTournamentRoutes(app, new TournamentService(app.db, deps.wallet, deps.earn, deps.achievements, app.log));
}
