/**
 * Running Hevalo: live events and their quests, changes that wait for a second admin, the staff tools (user admin, the
 * audit trail, the security log, message access), feedback, email and the support inbox, dashboards and experiments.
 */
import type { FastifyInstance } from 'fastify';
import { Counter, type Registry } from 'prom-client';
import { registerAuditLog } from '../admin/audit-routes.js';
import { AuditService } from '../admin/audit-service.js';
import { registerConfigRoutes } from '../admin/config-routes.js';
import { ConfigService } from '../admin/config-service.js';
import type { AdminAccess } from '../admin/owner-access.js';
import { registerNoteRoutes } from '../admin/notes-routes.js';
import { StaffNoteService } from '../admin/notes.js';
import { registerTeamRoutes } from '../admin/team-routes.js';
import { TeamService } from '../admin/team.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import { registerUserAdminRoutes } from '../admin/user-admin-routes.js';
import { AccountDetails, registerAccountDetailsRoutes } from '../admin/account-details.js';
import { UsernameTickets, registerUsernameTicketRoutes } from '../admin/username-tickets.js';
import { UserAdminService } from '../admin/user-admin-service.js';
import { registerDashboardRoutes } from '../analytics/dashboard-routes.js';
import { DashboardService } from '../analytics/dashboard-service.js';
import { AnalyticsService } from '../analytics/service.js';
import type { AppConfig } from '../config/env.js';
import { registerEarnRoutes } from '../earn/routes.js';
import type { EarnService } from '../earn/service.js';
import { registerEmailAdminRoutes } from '../email/admin-routes.js';
import { createEmailProvider } from '../email/provider.js';
import { registerResendWebhookRoutes } from '../email/resend-webhook.js';
import { EmailService } from '../email/service.js';
import { ResendMailReader, SupportInbox } from '../email/support-inbox.js';
import { registerEmailWebhookRoutes } from '../email/webhook-routes.js';
import { registerQuestRoutes } from '../events/quest-routes.js';
import { DbQuestMetrics, QuestService } from '../events/quest-service.js';
import { registerEventRoutes } from '../events/routes.js';
import { EventService } from '../events/service.js';
import { registerExperimentRoutes } from '../experiments/routes.js';
import { ExperimentService } from '../experiments/service.js';
import { registerFeedbackRoutes } from '../feedback/routes.js';
import { FeedbackService } from '../feedback/service.js';
import { registerMessageAccessRoutes } from '../message-access/routes.js';
import type { ModerationKit } from '../moderation/wire.js';
import { registerSecurityLogRoutes } from '../security/routes.js';
import { SecurityLogReader } from '../security/search.js';
import { BundleService } from '../shop/bundles.js';
import type { ShopService } from '../shop/service.js';
import { progressNotices } from '../notifications/progress-notices.js';
import type { InboxService } from '../notifications/inbox-service.js';
import type { PushService } from '../push/service.js';
import type { WalletService } from '../wallet/service.js';

export function registerOperations(
  app: FastifyInstance,
  config: AppConfig,
  deps: {
    wallet: WalletService;
    shop: ShopService;
    earn: EarnService;
    moderationKit: ModerationKit;
    adminTotp: AdminTotpService;
    adminAccess: AdminAccess;
    metricsRegistry: Registry;
    publicUrl: (key: string) => string | null;
    inbox: InboxService;
    push: PushService;
  },
): { bundles: BundleService; dashboards: DashboardService } {
  const { wallet, earn, moderationKit, adminTotp } = deps;
  // Config-driven events: data-defined windows with a boundary-cached list.
  const events = new EventService(app.db, app.cache);
  registerEventRoutes(app, events);
  // Shop and event config with dual-admin approval, and the earn rules and an admin's own Hevalo+, which pay Zêr, and a
  // bundle's price of 500 or more, through the same Approvals.
  const userAdmin = new UserAdminService(app.db, wallet, moderationKit);
  const bundles = new BundleService(app.db, wallet, deps.publicUrl);
  const audit = new AuditService(app.db);
  const approvals = new ConfigService(app.db, {
    shop: deps.shop,
    events,
    earn,
    plus: async (adminId, change, approvedBy) =>
      (await userAdmin.grantPlus(adminId, change.userId, change.days, change.reason, undefined, new Date(), approvedBy)).ok,
    bundles: {
      priceProblem: (id, price) => bundles.priceProblem(id, price),
      setPrice: async (id, price, adminId) => void (await bundles.editBundle(audit, adminId, 'approvals', id, { price }, { approved: true })),
    },
  });
  registerConfigRoutes(app, approvals);
  registerEarnRoutes(app, earn, approvals);
  // Event quests and reward claims: progress from the ledgers over the event window, claims paying Zêr with a 72-hour
  // grace period.
  registerQuestRoutes(app, new QuestService(app.db, events, wallet, new DbQuestMetrics(app.db)));
  // Admin user management: search, detail, moderation and ledger adjustments, sharing the moderation services so the
  // second-approval count matches.
  registerUserAdminRoutes(app, userAdmin, adminTotp, approvals);
  // the owner's Team page: who is on the staff and what each person may see and do
  registerTeamRoutes(app, new TeamService(app.db, deps.adminAccess), adminTotp);
  // what the staff write down, for the team or for themselves
  registerNoteRoutes(app, new StaffNoteService(app.db));
  // a free username change for one person, their details corrected for them, and the news of either
  const personNews = progressNotices({ inbox: deps.inbox, push: deps.push, jobs: app.jobs });
  registerUsernameTicketRoutes(app, new UsernameTickets(app.db, personNews));
  registerAccountDetailsRoutes(app, new AccountDetails(app.db, { notices: personNews, jobs: app.jobs, appBaseUrl: config.APP_BASE_URL, log: app.log }), adminTotp);
  // Immutable audit trail logging every admin change and search.
  registerAuditLog(app, audit);
  // the security log: sign-ins, lockouts, attacks and staff access, for superadmins
  registerSecurityLogRoutes(app, new SecurityLogReader(app.db, config.JWT_SECRET, app.securityLog), adminTotp);
  // safety reviews of one account's letters and chats, and the Access log, which only superadmins read
  registerMessageAccessRoutes(app, moderationKit.access, adminTotp);
  // Behavioural event tracking: schema-validated, deduplicated, day-partitioned.
  const droppedEvents = new Counter({
    name: 'analytics_events_dropped_total',
    help: 'Analytics events rejected on ingest, by reason',
    labelNames: ['reason'],
    registers: [deps.metricsRegistry],
  });
  // Only experiment exposures are stored now; no app sends events of its own.
  const analytics = new AnalyticsService(app.db, { onDropped: (reason) => droppedEvents.inc({ reason }) });
  // The one-time rating box, Send feedback, the store prompt's limits, and the admin's feedback inbox.
  registerFeedbackRoutes(app, new FeedbackService(app.db, { secret: config.JWT_SECRET }));
  // Transactional email: the bounce and complaint webhook feeds suppression; sends run in the worker's job.
  const emailProvider = createEmailProvider(config, app.log);
  const emailService = new EmailService(app.db, emailProvider);
  registerEmailWebhookRoutes(app, emailService, config.EMAIL_WEBHOOK_SECRET);
  // The support inbox: mail to the support address arrives by the provider's webhook and is read and answered in the
  // admin panel.
  const supportInbox = new SupportInbox(app.db, {
    reader: config.RESEND_INBOX_API_KEY ? new ResendMailReader(config.RESEND_INBOX_API_KEY) : null,
    provider: emailProvider,
    from: config.SUPPORT_EMAIL_FROM,
    ...(config.ZAGROSIAN_EMAIL_FROM ? { zagrosianFrom: config.ZAGROSIAN_EMAIL_FROM } : {}),
  });
  registerResendWebhookRoutes(app, { secret: config.RESEND_WEBHOOK_SECRET, email: emailService, inbox: supportInbox });
  registerEmailAdminRoutes(app, { config, provider: emailProvider, inbox: supportInbox });

  // Core dashboards: daily-refreshed DAU, retention and funnel rollups, refreshed by the queue's job or by a sweep.
  const dashboards = new DashboardService(app.db);
  registerDashboardRoutes(app, dashboards);

  // A/B experiments: deterministic bucketing and exposure logging.
  registerExperimentRoutes(app, new ExperimentService(app.db, analytics));
  return { bundles, dashboards };
}
