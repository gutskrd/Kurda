/** What this login may do, from GET /admin/session: read once by the 2FA gate and shared, so every check agrees. */
import { createContext, useContext, type ReactNode } from 'react';
import type { VoicePermission } from '@kurda/shared';
import { holds, mayUseVoice, type SessionAccess } from './navigation';

export interface AdminSession extends SessionAccess {
  /** The RBAC roles (superadmin, content_editor, moderator, support). */
  roles: string[];
  /** The voices this account records; none from an API older than the people page. */
  voices?: string[];
  needsEnrollment: boolean;
  needsVerification: boolean;
  /** How this account proves its second step: a passkey once it has one, else the authenticator's code. */
  verifyWith?: 'passkey' | 'code';
  /** Unused recovery codes; 0 for an account that has none yet. */
  recoveryCodesLeft?: number;
}

const SessionContext = createContext<AdminSession | null>(null);

export function SessionProvider({ value, children }: { value: AdminSession; children: ReactNode }): React.JSX.Element {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** The session; outside the gate (a test of one page) it is an empty one, which can open nothing gated. */
export function useSession(): AdminSession {
  return useContext(SessionContext) ?? {
      roles: [],
      staffRoles: [],
      permissions: [],
      owner: false,
      voiceAccess: {},
      voices: [],
      needsEnrollment: false,
      needsVerification: false,
      verifyWith: 'code',
      recoveryCodesLeft: 0,
    };
}

/** The API answer, with what an older API leaves out filled in from what it does say. */
export function sessionFrom(raw: Partial<AdminSession> & { roles: string[] }): AdminSession {
  return {
    roles: raw.roles,
    needsEnrollment: !!raw.needsEnrollment,
    needsVerification: !!raw.needsVerification,
    verifyWith: raw.verifyWith === 'passkey' ? 'passkey' : 'code',
    recoveryCodesLeft: typeof raw.recoveryCodesLeft === 'number' ? raw.recoveryCodesLeft : 0,
    permissions: raw.permissions ?? [],
    owner: !!raw.owner,
    voiceAccess: raw.voiceAccess ?? {},
    staffRoles: raw.staffRoles ?? raw.roles,
    voices: raw.voices ?? [],
  };
}

/**
 * Whether the recorder may offer recording and removing a take, for one voice when the page knows it. Outside the gate
 * (a page tested alone) both show; in the console the session decides, and the server checks every take again.
 */
export function useVoiceRights(voice?: string): { record: boolean; remove: boolean } {
  const session = useContext(SessionContext);
  if (!session) return { record: true, remove: true };
  const may = (p: VoicePermission): boolean => (voice === undefined ? holds(session, p) : mayUseVoice(session, p, voice));
  return { record: may('audio.record'), remove: may('audio.remove') };
}
