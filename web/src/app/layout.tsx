import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { env } from '@/lib/env';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(env.baseUrl),
    title: { default: `${env.instanceName} – Streuobstbäume dokumentieren`, template: `%s · ${env.instanceName}` },
    description: 'PomoKat: Open-Source-Software für Pomologinnen und Pomologen, Streuobstvereine und Kommunen. Offline-App und selbst hostbare Cloud.',
    applicationName: 'PomoKat',
  };
}

export const viewport: Viewport = { themeColor: '#2F5D1E', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
