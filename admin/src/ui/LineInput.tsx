/**
 * A field for one line of text that always shows all of it: where the line is longer than the field, as on a phone, the
 * field grows onto further lines. It still holds a single line, so Enter adds none and a pasted break becomes a space.
 */
import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

/** Whether the browser grows a field with its text by itself (kit.css asks for it). */
const growsAlone = (): boolean => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');

function fit(field: HTMLTextAreaElement): void {
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
}

export function LineInput({ className, onChange, onKeyDown, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'>): React.JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (ref.current && !growsAlone()) fit(ref.current);
  }, [rest.value]);

  // Turning the phone changes how many lines the same text takes.
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field || growsAlone() || typeof ResizeObserver === 'undefined') return;
    let width = field.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (field.offsetWidth === width) return;
      width = field.offsetWidth;
      fit(field);
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={1}
      className={`line-input${className ? ` ${className}` : ''}`}
      onChange={(e) => {
        if (/[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, ' ');
        onChange?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault();
      }}
    />
  );
}
