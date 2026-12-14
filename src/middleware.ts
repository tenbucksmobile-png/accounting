import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'tenbucks-auth';

// Computes HMAC-SHA256(SITE_PASSWORD, COOKIE_SECRET) using Web Crypto (Edge compatible)
async function expectedToken(): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(process.env.COOKIE_SECRET ?? ''),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC', key, enc.encode(process.env.SITE_PASSWORD ?? ''),
  );
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow the login page, auth API and the Supabase keep-alive ping through
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth') || pathname === '/api/keepalive') {
    return NextResponse.next();
  }

  // Fail closed: with no secrets configured the expected token would be a
  // publicly computable HMAC of empty strings, so never accept any cookie.
  if (!process.env.SITE_PASSWORD || !process.env.COOKIE_SECRET) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const cookie = request.cookies.get(COOKIE_NAME);
  if (!cookie?.value) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const token = await expectedToken();
  if (cookie.value !== token) {
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.delete(COOKIE_NAME);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
