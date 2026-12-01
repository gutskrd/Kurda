/**
 * One recording without a character on the Characters page: what it says, a player to hear whose voice it is, who
 * recorded it, why a character is suggested, the choice, and Save. The suggestion only fills the choice; nothing is
 * saved until the editor saves this row or every chosen one.
 */
import { CHARACTER_NAMES, type SpeakerId, type SpeakerSuggestion, type UnvoicedRecording } from '@kurda/shared';
import { scriptOf } from '../lessonAudio';
import { Button, Time } from '../ui';
import { SpeakerPicker } from '../ui/SpeakerPicker';
import { KIND_NAMES } from '../voiceBatch';

/** Why this character is suggested, in a line; or how to settle it where none is. */
export function suggestionLine(s: SpeakerSuggestion | null, by: string | null): string {
  if (!s) return by ? `No suggestion: @${by} has not said enough recordings as one character. Listen and choose.` : 'No suggestion. Listen and choose.';
  const name = CHARACTER_NAMES[s.speaker];
  return s.why === 'linked'
    ? `Suggested: ${name}, the voice @${by} records`
    : `Suggested: ${name}, as ${s.same} of @${by}’s ${s.of} other recordings are`;
}

export function UnvoicedRow({
  recording: r,
  choice,
  onChoose,
  onSave,
  saving,
  disabled,
}: {
  recording: UnvoicedRecording;
  choice: SpeakerId | null;
  onChoose: (speaker: SpeakerId) => void;
  onSave: () => void;
  saving: boolean;
  disabled: boolean;
}): React.JSX.Element {
  const script = scriptOf(r.text);
  return (
    <li className="vc-row">
      <div className="vc-row-what">
        <strong lang={script.lang} dir={script.dir}>
          {r.text}
        </strong>
        <span className="subtle">{KIND_NAMES[r.kind]}</span>
      </div>
      <audio className="vc-row-play" controls preload="none" src={r.url} aria-label={`Listen to “${r.text}”`} />
      <p className="vc-row-who subtle">
        {r.recordedBy ? (
          <>
            Recorded by @{r.recordedBy} · <Time value={r.recordedAt} mode="date" />
          </>
        ) : (
          'Who recorded it was not kept'
        )}
      </p>
      <p className={`vc-row-hint${r.suggestion ? '' : ' subtle'}`}>{suggestionLine(r.suggestion, r.recordedBy)}</p>
      <div className="vc-row-choose">
        <SpeakerPicker label="Who says it" value={choice} onChange={(s) => s && onChoose(s)} none={false} disabled={disabled} />
        <Button onClick={onSave} disabled={disabled || saving || choice === null} aria-label={`Save “${r.text}”`}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </li>
  );
}
