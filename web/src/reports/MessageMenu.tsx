import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { MESSAGE_REACTIONS, myReaction, toggledReaction, type MessageReaction, type MessageReactionCount } from '@kurda/shared';
import { Button } from '../components/Button';
import { COPIED_MS } from '../components/CopyButton';
import { CopyIcon, FlagIcon, MoreIcon, ReactIcon, UndoIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { keepInView } from './keepInView';
import { openAboveWhenCut } from './MessageMenuPlace';

/**
 * The ⋯ with Report beside someone else's chat message: shown on hover or focus on a computer, always faint on a
 * touch screen, where a long press opens it too. A menu rather than a bare flag, so it does not read as an accusation.
 */
export function MessageMenu({
  label,
  onReport,
  openSignal = 0,
}: {
  /** Names the message for screen readers, such as "More about Rojda's message". */
  label: string;
  onReport: () => void;
  /** Bumped by a long press on the message to open the menu. */
  openSignal?: number;
}): React.JSX.Element {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);

  // The ⋯ can sit at a phone screen's edge, so the open menu is nudged back inside.
  useLayoutEffect(() => {
    if (open && listRef.current) keepInView(listRef.current);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <span className={`msg-menu${open ? ' is-open' : ''}`} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="msg-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreIcon size={18} />
      </button>
      {open && (
        <span className="msg-menu-list" role="menu" ref={listRef}>
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            className="user-menu-item"
            onClick={() => {
              // Focus the ⋯ first, so the report sheet returns focus there; this menu item will be gone.
              buttonRef.current?.focus();
              setOpen(false);
              onReport();
            }}
          >
            <FlagIcon size={16} /> {t('moderation.report')}
          </button>
        </span>
      )}
    </span>
  );
}

/** How long a touch hold on a message takes to open its options. */
const LONG_PRESS_MS = 450;

/** What the open options show: the menu, or the step that confirms unsending. */
type Panel = 'menu' | 'unsend';

/**
 * Arrow keys through a menu's items, as a menu is expected to answer: up and down through all of them, left and right
 * along the reaction row (mirrored on a page read from the right), Home and End to either end.
 */
function moveFocus(e: ReactKeyboardEvent<HTMLElement>): void {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (items.length === 0) return;
  const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
  const step: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
  let next: number;
  if (e.key in step) next = (at + step[e.key]! + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else return;
  e.preventDefault();
  items[next]!.focus();
}

/**
 * A chat message with its options, opened by a touch hold (the bubble sinks slightly), a right click (unless text is
 * selected, leaving the browser's menu), the smiley beside it under a mouse, or a visually hidden button for the
 * keyboard and screen readers. The options: a row of reactions, Copy for text, Unsend for the reader's own words (after
 * a confirming step), and Report for someone else's. With none of them the message is drawn as it is.
 */
export function MessageLine({
  children,
  label,
  onReport,
  copyText,
  mine = false,
  reactions,
  onReact,
  onUnsend,
}: {
  children: ReactNode;
  /** Names the message's options for screen readers, such as "More about Rojda's message". */
  label: string;
  /** Reports someone else's message. */
  onReport?: () => void;
  /** The text to copy; null or absent for a card without text. */
  copyText?: string | null;
  /** The reader's own message, on the far side, so the options open from there. */
  mine?: boolean;
  /** The message's reactions, so the row shows which is the reader's. */
  reactions?: readonly MessageReactionCount[];
  /** Puts the reader's reaction on, swaps it, or takes it off (null); absent where the reader cannot react. */
  onReact?: (emoji: MessageReaction | null) => void;
  /** Unsends the reader's own message, once they have confirmed. */
  onUnsend?: () => void;
}): React.JSX.Element {
  const t = useT();
  const [panel, setPanel] = useState<Panel | null>(null);
  const open = panel !== null;
  const [pressing, setPressing] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const confirmId = useId();
  /** The current press is a finger, not a mouse. */
  const touching = useRef(false);
  /** A hold just opened the options, so the click that ends it is not a tap on the message. */
  const justHeld = useRef(false);

  const cancel = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setPressing(false);
  };
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  useLayoutEffect(() => {
    if (!panel || !listRef.current) return;
    keepInView(listRef.current);
    openAboveWhenCut(listRef.current);
  }, [panel]);

  useEffect(() => {
    if (!panel) return;
    // the reader's own reaction when there is one, so the row opens where they left it; otherwise the first choice
    const list = listRef.current;
    (list?.querySelector<HTMLElement>('[aria-checked="true"]') ?? list?.querySelector<HTMLElement>('[role^="menuitem"], button'))?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      // Escape steps back from the confirming step to the menu, and closes the menu itself
      setPanel((p) => (p === 'unsend' ? 'menu' : null));
      if (panel === 'menu') buttonRef.current?.focus();
    };
    const onDown = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setPanel(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [panel]);

  // "Copied" shows briefly at the message, then goes.
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [copied]);

  const words = copyText?.trim() ? copyText : null;
  if (!words && !onReport && !onReact && !onUnsend) return <>{children}</>;
  const current = myReaction(reactions);

  /** Closes the options with focus on the hidden button, since the item pressed is about to go. */
  const close = (): void => {
    buttonRef.current?.focus();
    setPanel(null);
  };
  const copy = (): void => {
    close();
    void navigator.clipboard?.writeText(words ?? '').then(
      () => setCopied(true),
      () => undefined,
    );
  };
  const react = (emoji: MessageReaction): void => {
    close();
    onReact?.(toggledReaction(reactions, emoji));
  };
  const report = (): void => {
    // the report sheet returns focus to the hidden button
    close();
    onReport?.();
  };
  const unsend = (): void => {
    close();
    onUnsend?.();
  };
  const hasSelection = (): boolean => {
    const selection = window.getSelection?.();
    return !!selection && !selection.isCollapsed && !!wrapRef.current?.contains(selection.anchorNode);
  };

  return (
    <div
      ref={wrapRef}
      className={`bubble-line${mine ? ' mine' : ''}${pressing ? ' is-pressing' : ''}${open ? ' is-open' : ''}`}
      onPointerDown={(e) => {
        // A new press clears whatever the last hold left behind.
        justHeld.current = false;
        touching.current = e.pointerType === 'touch';
        if (!touching.current) return;
        cancel();
        setPressing(true);
        timer.current = window.setTimeout(() => {
          timer.current = null;
          setPressing(false);
          justHeld.current = true;
          setPanel('menu');
        }, LONG_PRESS_MS);
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerMove={(e) => {
        // A moving finger is scrolling the thread, not holding a message.
        if (touching.current && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) cancel();
      }}
      onClickCapture={(e) => {
        if (!justHeld.current) return;
        justHeld.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onContextMenu={(e) => {
        // Android's long press arrives as a context menu, as does a mouse's right click.
        if (!touching.current && hasSelection()) return;
        e.preventDefault();
        cancel();
        setPanel('menu');
      }}
    >
      {children}
      <button
        ref={buttonRef}
        type="button"
        className="bubble-options-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setPanel((p) => (p ? null : 'menu'))}
      >
        {t('chat.messageOptions')}
      </button>
      {/* under a mouse, a smiley beside the bubble opens the same options; the hidden button above serves the keyboard */}
      <button
        type="button"
        className="bubble-hover-btn"
        tabIndex={-1}
        aria-hidden="true"
        title={onReact ? t('chat.reactions.pick') : t('chat.messageOptions')}
        onClick={() => setPanel((p) => (p ? null : 'menu'))}
      >
        {onReact ? <ReactIcon size={18} /> : <MoreIcon size={18} />}
      </button>
      {panel === 'menu' && (
        <div className="bubble-menu" role="menu" ref={listRef} aria-label={label} onKeyDown={moveFocus}>
          {onReact ? (
            <div className="bubble-reactions" role="group" aria-label={t('chat.reactions.pick')}>
              {MESSAGE_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  role="menuitemradio"
                  aria-checked={current === emoji}
                  className={`bubble-reaction${current === emoji ? ' is-mine' : ''}`}
                  onClick={() => react(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
          {words ? (
            <button type="button" role="menuitem" className="user-menu-item bubble-menu-item" onClick={copy}>
              <CopyIcon size={16} /> {t('chat.copy')}
            </button>
          ) : null}
          {onUnsend ? (
            <button type="button" role="menuitem" className="user-menu-item bubble-menu-item is-danger" onClick={() => setPanel('unsend')}>
              <UndoIcon size={16} /> {t('chat.unsend')}
            </button>
          ) : null}
          {onReport ? (
            <button type="button" role="menuitem" className="user-menu-item bubble-menu-item" onClick={report}>
              <FlagIcon size={16} /> {t('moderation.report')}
            </button>
          ) : null}
        </div>
      )}
      {panel === 'unsend' && (
        <div className="bubble-menu bubble-confirm" role="alertdialog" ref={listRef} aria-labelledby={`${confirmId}-title`} aria-describedby={`${confirmId}-body`}>
          <strong id={`${confirmId}-title`}>{t('chat.unsendTitle')}</strong>
          <p id={`${confirmId}-body`} className="user-menu-note">
            {t('chat.unsendBody')}
          </p>
          <span className="user-menu-actions">
            <Button variant="secondary" size="sm" onClick={() => setPanel('menu')}>
              {t('common.cancel')}
            </Button>
            <button type="button" className="btn btn-sm user-menu-danger" onClick={unsend}>
              {t('chat.unsend')}
            </button>
          </span>
        </div>
      )}
      <span className="bubble-copied" role="status" aria-live="polite">
        {copied ? t('chat.copied') : ''}
      </span>
    </div>
  );
}
