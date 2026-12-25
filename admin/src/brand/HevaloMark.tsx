const SOURCES = [96, 192, 288].map((size) => `/brand/hevalo-${size}.webp ${size}w`).join(', ');

/** Hevalo's icon, `size` pixels wide. Hidden from assistive technology, as the name beside it says it. */
export function HevaloMark({ size, className }: { size: number; className?: string }): React.JSX.Element {
  return (
    <span className={className ? `hevalo-mark ${className}` : 'hevalo-mark'} style={{ width: size, height: size }} aria-hidden="true">
      <img src="/brand/hevalo-192.webp" srcSet={SOURCES} sizes={`${size}px`} width={size} height={size} alt="" draggable={false} decoding="async" />
    </span>
  );
}
