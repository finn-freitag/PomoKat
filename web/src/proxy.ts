import { NextResponse, type NextRequest } from 'next/server';

/**
 * Gibt den angefragten Pfad an Server-Komponenten weiter (für die
 * Weiterleitung nach dem Login zurück zur ursprünglichen Seite).
 */
export function proxy(req: NextRequest) {
  const h = new Headers(req.headers);
  h.set('x-pk-path', req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers: h } });
}

export const config = {
  matcher: ['/app/:path*', '/admin/:path*'],
};
