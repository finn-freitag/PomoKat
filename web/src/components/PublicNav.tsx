'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { Icon } from './Icon';

export type PublicNavItem = {
  href: string;
  label: string;
};

export function PublicNav({
  items,
  allowSignup,
  loginLabel,
  signupLabel,
}: {
  items: PublicNavItem[];
  allowSignup: boolean;
  loginLabel: string;
  signupLabel: string;
}) {
  const pathname = usePathname();
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const open = openedPath === pathname;
  const close = () => setOpenedPath(null);
  const menuId = useId();
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenedPath(null);
    };
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenedPath(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open]);

  return (
    <nav ref={navRef} className={`pub-nav${open ? ' is-open' : ''}`} aria-label="Hauptnavigation">
      <button
        type="button"
        className="btn secondary compact pub-nav-toggle"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenedPath((p) => (p === pathname ? null : pathname))}
      >
        <Icon name={open ? 'close' : 'menu'} size={20} />
        <span>Menü</span>
      </button>

      <div id={menuId} className="pub-nav-panel">
        <ul className="pub-nav-list">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? 'page' : undefined} onClick={close}>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="pub-nav-actions">
          <Link href="/login" className="btn secondary compact" onClick={close}>
            {loginLabel}
          </Link>
          {allowSignup ? (
            <Link href="/signup" className="btn compact" onClick={close}>
              {signupLabel}
            </Link>
          ) : null}
        </div>
      </div>
    </nav>
  );
}
