import { ICONS } from './icons';

/** SVG-Icon aus den Material Design Icons (gleiche Namen wie MaterialCommunityIcons in der App). */
export function Icon({ name, size = 24, color = 'currentColor', title, className }: { name: string; size?: number; color?: string; title?: string; className?: string }) {
  const d = ICONS[name] ?? ICONS['information-outline'];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} className={className} style={{ flex: 'none' }}>
      {title ? <title>{title}</title> : null}
      <path d={d} fill={color} />
    </svg>
  );
}
