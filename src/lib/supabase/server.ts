// Server components read through the service-role client. Every dashboard route is behind
// the password middleware, and the database itself denies the public (anon) key entirely.
import { connection } from 'next/server';
import { adminClient } from './admin';

export async function createClient() {
  // Opt the calling page into per-request rendering: financial data must never be
  // prerendered into static HTML at build time.
  await connection();
  return adminClient();
}
