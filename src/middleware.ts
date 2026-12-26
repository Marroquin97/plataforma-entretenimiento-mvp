import { NextResponse, type NextRequest } from 'next/server';
export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Vary', new URL(request.url).pathname.startsWith('/api/admin') ? 'Cookie, Authorization' : 'Cookie');
  return response;
}
export const config = { matcher: ['/api/auth/:path*', '/api/games', '/api/game', '/api/faucet', '/api/admin/:path*'] };
