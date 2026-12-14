// Daily ping so the free-tier Supabase project never sits idle long enough to be paused
// (it pauses after ~7 days without activity). Called by the Vercel cron in vercel.json.
// Returns only ok/error — never data. If CRON_SECRET is set (Vercel sends it as a Bearer
// token on cron calls), any other caller is refused.
import { adminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { error } = await adminClient().from('entities').select('id').limit(1);
  if (error) {
    console.error('[keepalive] Supabase query failed:', error.message);
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
