/**
 * A member's recording, listened to where it is decided. Nothing is fetched before the first press, which writes the
 * fetch to the audit log; its length and its bars come with the case, so a long or a silent one is seen before it is
 * heard. Faster, five seconds back and a tap on the bars make a second listen cheap.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { clockTime, Icon } from '../ui';

/** How fast it can play, each press the next: speech stays easy to follow at twice its speed. */
const SPEEDS = [1, 1.5, 2] as const;
const BACK_SECONDS = 5;

export interface RecordingSource {
  src: string | null;
  busy: boolean;
  error: string | null;
  show: () => Promise<boolean | void>;
  failed: () => void;
}

export function Recording({
  source,
  sound,
  label,
  onPlayed,
}: {
  source: RecordingSource;
  sound?: { seconds: number; bars: string } | null;
  /** Whose it is: "Recording by @baran". */
  label: string;
  /** It started to sound. */
  onPlayed?: () => void;
}): React.JSX.Element {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [measured, setMeasured] = useState<number | null>(null);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const wanted = useRef(false);
  const length = measured ?? sound?.seconds ?? 0;

  const start = useCallback((): void => {
    const a = audio.current;
    if (!a) return;
    // A browser may refuse sound that comes a while after the press; the button is then simply there again.
    void a.play()?.catch(() => setPlaying(false));
  }, []);
  // The first press fetches it; it plays as soon as it is here.
  useEffect(() => {
    if (!source.src || !wanted.current) return;
    wanted.current = false;
    start();
  }, [source.src, start]);
  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed;
  }, [speed, source.src]);

  function toggle(): void {
    if (playing) return audio.current?.pause();
    if (source.src) return start();
    wanted.current = true;
    void source.show();
  }

  function seek(to: number): void {
    const a = audio.current;
    if (!a || !source.src) return;
    a.currentTime = Math.max(0, Math.min(length, to));
    setAt(a.currentTime);
  }

  const bars = sound?.bars || '4'.repeat(40);
  const share = length > 0 ? at / length : 0;
  return (
    <div className="recording" role="group" aria-label={label}>
      <button type="button" className="recording-play" onClick={toggle} disabled={source.busy} aria-busy={source.busy || undefined} aria-label={playing ? 'Pause' : 'Listen'}>
        {source.busy ? <span className="spinner" aria-hidden="true" /> : <Icon name={playing ? 'pause' : 'play'} size={22} />}
      </button>
      <div className="recording-body">
        <div
          className="recording-bars"
          role="slider"
          tabIndex={source.src ? 0 : -1}
          aria-label="Where it is"
          aria-valuemin={0}
          aria-valuemax={Math.round(length)}
          aria-valuenow={Math.round(at)}
          aria-valuetext={`${clockTime(Math.floor(at))} of ${clockTime(length)}`}
          aria-disabled={!source.src || undefined}
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            seek(((e.clientX - box.left) / box.width) * length);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            seek(at + (e.key === 'ArrowRight' ? BACK_SECONDS : -BACK_SECONDS));
          }}
        >
          {[...bars].map((b, i) => (
            <span key={i} className={i / bars.length < share ? 'is-heard' : undefined} style={{ height: `${14 + (Number(b) / 9) * 86}%` }} />
          ))}
        </div>
        <div className="recording-foot">
          <span className="recording-time">
            {clockTime(Math.floor(at))} / {length > 0 ? clockTime(length) : '–:––'}
          </span>
          <button type="button" className="ghost" onClick={() => seek(at - BACK_SECONDS)} disabled={!source.src} aria-label="Five seconds back">
            −5 s
          </button>
          <button type="button" className="ghost" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)} aria-label={`Speed: ${speed} times`}>
            {speed}×
          </button>
        </div>
        {source.error && (
          <span className="field-error" role="alert">
            {source.error}
          </span>
        )}
      </div>
      <audio
        ref={audio}
        src={source.src ?? undefined}
        preload="auto"
        onPlay={() => {
          setPlaying(true);
          onPlayed?.();
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setMeasured(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)}
        onError={() => source.src && source.failed()}
      />
    </div>
  );
}
