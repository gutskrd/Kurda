/**
 * Notes the staff keep in the console, about the work or about one account. A team note is read by everyone who may use
 * notes; a private one only by whoever wrote it, the owner included among those who cannot. Members never see either.
 */
export const STAFF_NOTE_KINDS = ['team', 'private'] as const;
export type StaffNoteKind = (typeof STAFF_NOTE_KINDS)[number];

export const STAFF_NOTE_MAX = 4_000;
/** The most notes one person keeps; past it an old one has to go first. */
export const STAFF_NOTES_PER_PERSON = 500;
/** Notes answered at a time. */
export const STAFF_NOTES_PAGE = 50;

export interface StaffNotePerson {
  id: string;
  username: string;
}

export interface StaffNote {
  id: string;
  kind: StaffNoteKind;
  body: string;
  pinned: boolean;
  /** Who wrote it; null once their account is gone. */
  author: StaffNotePerson | null;
  /** The account it is about, if it is about one. */
  person: StaffNotePerson | null;
  createdAt: string;
  /** When its words last changed; null while they are as first written. */
  editedAt: string | null;
  /** Its words and who may read it are the writer's to change. */
  mine: boolean;
  /** Pinning and deleting: the writer's, and the owner's for the team's notes. */
  mayManage: boolean;
}

export interface StaffNotes {
  notes: StaffNote[];
  /** More follow these. */
  more: boolean;
}
