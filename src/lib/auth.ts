// Session check shared by server actions (defence in depth on top of middleware).
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const COOKIE_NAME = 'tenbucks-auth';

export function expectedToken(): string | null {
  const password = process.env.SITE_PASSWORD;
  const secret = process.env.COOKIE_SECRET;
  if (!password || !secret) return null; // fail closed
  return crypto.createHmac('sha256', secret).update(password).digest('hex');
}

export async function assertAuthed(): Promise<void> {
  const expected = expectedToken();
  const actual = (await cookies()).get(COOKIE_NAME)?.value ?? '';
  const ok = expected !== null
    && actual.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  if (!ok) throw new Error('Not signed in');
}
