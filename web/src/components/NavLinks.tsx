'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Icon } from './Icon';

export function NavLinks({ items }: { items: { href: string; label: string; icon: string; exact?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Hauptnavigation">
      {items.map((i) => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + '/');
        return (
          <Link key={i.href} href={i.href} aria-current={active ? 'page' : undefined}>
            <Icon name={i.icon} size={20} />
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
