/**
 * Ends for staff records and evidence that had none. A moderation case can carry a legal hold, which keeps its evidence
 * past the year the evidence sweep otherwise allows (moderation/queue-service.ts `pruneEvidence`). The staff audit trail
 * and the Access log stay append-only, but a row older than two years may now be deleted, which the records retention
 * job does (gdpr/retention.ts); anything younger is still refused, and no row can ever be changed.
 */

const AUDIT_BEFORE = `BEGIN
       RAISE EXCEPTION 'admin_audit_log is append-only and cannot be modified or deleted';
     END;`;

const AUDIT_AFTER = `BEGIN
       IF TG_OP = 'DELETE' AND OLD.created_at < now() - interval '2 years' THEN
         RETURN OLD;
       END IF;
       RAISE EXCEPTION 'admin_audit_log is append-only and cannot be modified or deleted';
     END;`;

const ACCESS_BEFORE = `BEGIN
       RAISE EXCEPTION 'message_access_log is append-only and cannot be modified or deleted';
     END;`;

const ACCESS_AFTER = `BEGIN
       IF TG_OP = 'DELETE' AND OLD.at < now() - interval '2 years' THEN
         RETURN OLD;
       END IF;
       RAISE EXCEPTION 'message_access_log is append-only and cannot be modified or deleted';
     END;`;

const options = { returns: 'trigger', language: 'plpgsql', replace: true };

export const up = (pgm) => {
  pgm.addColumn('moderation_cases', { legal_hold: { type: 'boolean', notNull: true, default: false } });
  pgm.createFunction('admin_audit_log_immutable', [], options, AUDIT_AFTER);
  pgm.createFunction('message_access_log_immutable', [], options, ACCESS_AFTER);
};

export const down = (pgm) => {
  pgm.createFunction('message_access_log_immutable', [], options, ACCESS_BEFORE);
  pgm.createFunction('admin_audit_log_immutable', [], options, AUDIT_BEFORE);
  pgm.dropColumn('moderation_cases', 'legal_hold');
};
