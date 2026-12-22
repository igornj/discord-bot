'use strict';

/**
 * Vercel serverless function: keep-alive ping (plan step 5).
 *
 * Supabase FREE projects pause after ~1 week without activity. A Vercel
 * cron job (see vercel.json) hits this endpoint regularly; the authenticated
 * Storage list() call counts as activity and keeps the project awake.
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET` on cron requests when
 * CRON_SECRET is set in the project env — we verify it so random visitors
 * can't ping (or enumerate) the bucket for free.
 */

const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.authorization;
    if (auth !== `Bearer ${secret}`) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
  }

  try {
    const client = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    // One authenticated Storage call = project activity (keeps it awake).
    const { data, error } = await client.storage.from('upperbase').list('', { limit: 1 });
    if (error) throw new Error(error.message);

    console.log(`[keepalive] Supabase alive — bucket reachable, first page: ${data?.length ?? 0} item(s).`);
    res.status(200).json({ ok: true, timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('[keepalive] Supabase ping failed:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
};
