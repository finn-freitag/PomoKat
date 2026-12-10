export function PhoneFrame({
  src,
  alt,
  caption,
  title,
  priority = false,
  size = 'md',
}: {
  src: string;
  alt: string;
  title?: string;
  caption?: string;
  /** Nur für das oberste Hero-Bild (LCP) aktivieren – nie mit lazy-loading kombinieren. */
  priority?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <figure className={`phone-figure phone-${size}`}>
      <div className="phone-frame">
        <div className="phone-screen">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={640}
            height={1421}
            fetchPriority={priority ? 'high' : undefined}
            loading={priority ? undefined : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
          />
        </div>
      </div>
      {title || caption ? (
        <figcaption className="phone-caption">
          {title ? <strong>{title}</strong> : null}
          {caption ? <span className="muted small">{caption}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
