import { NextResponse, type NextRequest } from 'next/server';

/**
 * - /api/v1: CORS für die App (Anmeldung per Bearer-Token, keine Cookies –
 *   daher ist ein offener Origin unkritisch). Nötig für die Web-Variante der App.
 * - /app, /admin: angefragten Pfad an Server-Komponenten weitergeben
 *   (Rücksprung nach dem Login).
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/v1/')) {
    if (req.method === 'OPTIONS') return new NextResponse(null, { status: 204, headers: CORS });
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
    return res;
  }
  const h = new Headers(req.headers);
  h.set('x-pk-path', req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers: h } });
}

export const config = {
  matcher: ['/app/:path*', '/admin/:path*', '/api/v1/:path*'],
};
