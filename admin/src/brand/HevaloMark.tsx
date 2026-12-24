const SOURCES = [96, 192, 288].map((size) => `/brand/hevalo-${size}.webp ${size}w`).join(', ');

/**
 * Hevalo's icon. The picture has no pupils, so they are drawn over it, still, where the drawing had them. `size` is its
 * width in pixels. Hidden from assistive technology, as the name beside it says it.
 */
export function HevaloMark({ size, className }: { size: number; className?: string }): React.JSX.Element {
  return (
    <span className={className ? `hevalo-mark ${className}` : 'hevalo-mark'} style={{ width: size, height: size }} aria-hidden="true">
      <img src="/brand/hevalo-192.webp" srcSet={SOURCES} sizes={`${size}px`} width={size} height={size} alt="" draggable={false} decoding="async" />
      <span className="hevalo-eye is-left">
        <span className="hevalo-pupil" />
      </span>
      <span className="hevalo-eye is-right">
        <span className="hevalo-pupil" />
      </span>
    </span>
  );
}
