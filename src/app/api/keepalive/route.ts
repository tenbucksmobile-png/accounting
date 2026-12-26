// Vercel cron target, four times a day (see vercel.json). Reads real tables so the free-tier
// Supabase project registers activity and isn't paused between month-ends; one query a day
// still drew a low-activity warning. Deliberately needs no secret: a mismatched CRON_SECRET
// would make every run fail unnoticed. Returns only ok / not ok — never data.
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const TABLES = ['entities', 'accounts', 'journal_entries'] as const;

export async function GET() {
  const db = adminClient();
  const results = await Promise.all(TABLES.map(t => db.from(t).select('id').limit(1)));
  const failed = results.filter(r => r.error);
  if (failed.length > 0) {
    console.error('[keepalive] Supabase query failed:', failed.map(r => r.error?.message));
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
