'use strict';

/**
 * Vercel serverless function: Discord interaction endpoint (plan step 5).
 *
 * Handles POST /api/interactions — Discord sends every /upper interaction
 * here. No gateway, no persistent connection, so discord.js is NOT used at
 * runtime (it can't run on serverless). Everything is raw REST calls:
 *
 *   1. Verify X-Signature-Ed25519 + X-Signature-Timestamp (node:crypto,
 *      Ed25519 — same algorithm crypto.subtle uses; supported since Node 12).
 *   2. Answer the PING handshake (type 1).
 *   3. Channel guard: reject anything outside CHANNEL_ID (ephemeral reply).
 *   4. Defer (type 5) so we have 15 minutes instead of Discord's 3-second
 *      limit, then list the bucket, pick a random image, download it and
 *      send it via the webhook follow-up endpoint (messages@original).
 *
 * Env vars (set in Vercel project settings):
 *   DISCORD_TOKEN, DISCORD_PUBLIC_KEY, DISCORD_APPLICATION_ID,
 *   CHANNEL_ID, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WEB_APP (optional)
 *
 * NOTE on the raw body: Vercel's Node runtime may pre-parse JSON into
 * req.body. Discord signs the EXACT raw bytes. If req.body is a string we
 * use it directly; otherwise we JSON.stringify the parsed object — Discord
 * sends compact JSON with stable key order, so the round-trip is
 * byte-identical and signature verification still works.
 */

const crypto = require('crypto');
const { createStorage } = require('../src/storage/supabase');
const { randomID, pickEmoji } = require('../src/utils/random');

const API = 'https://discord.com/api/v10';

// Response types (Discord Interactions API)
const PONG = 1;
const CHANNEL_MESSAGE_WITH_SOURCE = 4;
const DEFER_CHANNEL_MESSAGE_WITH_SOURCE = 5;

// Response type for the error fallback (image base unreachable etc.)
const ERROR_TEXT =
  'Esse rolê ainda não aconteceu meu caro, digite o comando "/upper" novamente';

// Error image lives in the Supabase bucket (serverless can't read local
// files at runtime — uploaded once via `npm run upload:error-image`).
const ERROR_IMAGE_NAME = 'errormesageDIIN.jpg';

let storage = null;
function getStorage() {
  if (!storage) {
    storage = createStorage({
      supabaseUrl: process.env.SUPABASE_URL,
      supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    });
  }
  return storage;
}

/** Ed25519 signature check over `timestamp + rawBody` (Discord's scheme). */
function verifySignature(rawBody, timestamp, signature, publicKeyHex) {
  try {
    // Wrap the raw 32-byte key in an SPKI DER envelope for node:crypto.
    const derPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const publicKey = crypto.createPublicKey({
      key: Buffer.concat([derPrefix, Buffer.from(publicKeyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    const data = Buffer.concat([Buffer.from(String(timestamp)), Buffer.from(rawBody)]);
    return crypto.verify(null, data, publicKey, Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

async function discordPost(path, body, { asForm = false } = {}) {
  const url = `${API}${path}`;
  const headers = { Authorization: `Bot ${process.env.DISCORD_TOKEN}` };

  let payload;
  if (asForm) {
    payload = body; // FormData — fetch sets the multipart boundary itself
  } else {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(url, { method: 'POST', headers, body: payload });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord POST ${path} failed: HTTP ${res.status} ${text}`);
  }
}

/** Best-effort reply when anything in the happy path fails. */
async function sendErrorFallback(interactionToken) {
  try {
    const url = getStorage().getPublicUrl(ERROR_IMAGE_NAME);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const form = new FormData();
    form.set('payload_json', JSON.stringify({ content: ERROR_TEXT }));
    form.set(
      'files[0]',
      new Blob([await res.arrayBuffer()], { type: 'image/jpeg' }),
      ERROR_IMAGE_NAME
    );
    await discordPost(
      `/webhooks/${process.env.DISCORD_APPLICATION_ID}/${interactionToken}`,
      form,
      { asForm: true }
    );
  } catch (err) {
    console.error('Error fallback failed, sending text only:', err.message);
    // Last resort: plain text follow-up (no attachment).
    await discordPost(
      `/webhooks/${process.env.DISCORD_APPLICATION_ID}/${interactionToken}`,
      { content: ERROR_TEXT }
    ).catch((e) => console.error('Text-only fallback failed too:', e.message));
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // --- Raw body (see header comment) -------------------------------------
  const rawBody =
    typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '');

  // --- 1. Signature verification -----------------------------------------
  const timestamp = req.headers['x-signature-timestamp'];
  const signature = req.headers['x-signature-ed25519'];
  const publicKey = process.env.DISCORD_PUBLIC_KEY;

  if (!timestamp || !signature || !publicKey) {
    res.status(401).json({ error: 'Missing signature headers or config' });
    return;
  }
  if (!verifySignature(rawBody, timestamp, signature, publicKey)) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  // Replay protection: Discord timestamps must be within 5 seconds.
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 5) {
    res.status(401).json({ error: 'Timestamp too old' });
    return;
  }

  const body = typeof req.body === 'object' && req.body !== null ? req.body : JSON.parse(rawBody);

  // --- 2. PING handshake ---------------------------------------------------
  if (body.type === 1) {
    res.status(200).json({ type: PONG });
    return;
  }

  if (body.type !== 2 || body.data?.name !== 'upper') {
    res.status(200).json({ type: PONG }); // ignore anything else
    return;
  }

  const { id: interactionId, token: interactionToken, channel_id: channelId } = body;

  // --- 3. Channel guard (same rule as the old -upper command) -------------
  if (!process.env.CHANNEL_ID || channelId !== process.env.CHANNEL_ID) {
    res.status(200).json({
      type: CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Esse comando só funciona no canal do clã, meu caro.',
        flags: 64, // EPHEMERAL — only the command sender sees this
      },
    });
    return;
  }

  // --- 4. Defer, then do the work -----------------------------------------
  try {
    await discordPost(`/interactions/${interactionId}/${interactionToken}/callback`, {
      type: DEFER_CHANNEL_MESSAGE_WITH_SOURCE,
    });
  } catch (err) {
    console.error('Defer failed:', err.message);
    res.status(500).json({ error: 'Failed to defer interaction' });
    return;
  }

  try {
    const files = await getStorage().getFileNames();
    if (files.length === 0) {
      throw new Error('Image base is empty — no files in the Supabase bucket.');
    }

    const fileName = files[randomID(0, files.length - 1)];
    const imgRes = await fetch(getStorage().getPublicUrl(fileName));
    if (!imgRes.ok) throw new Error(`Failed to download image ${fileName}: HTTP ${imgRes.status}`);

    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const form = new FormData();
    form.set(
      'payload_json',
      JSON.stringify({
        content: `***Rolê N° ${randomID(1, 999)} ${pickEmoji()}***`,
      })
    );
    form.set('files[0]', new Blob([await imgRes.arrayBuffer()], { type: contentType }), fileName);

    await discordPost(
      `/webhooks/${process.env.DISCORD_APPLICATION_ID}/${interactionToken}`,
      form,
      { asForm: true }
    );

    if (process.env.WEB_APP) {
      await discordPost(
        `/webhooks/${process.env.DISCORD_APPLICATION_ID}/${interactionToken}`,
        {
          content: `📢 **Para mandar mais rolês do clan acesse:** ${process.env.WEB_APP}`,
        }
      );
    }

    res.status(204).end();
  } catch (err) {
    console.error('Error handling /upper:', err);
    await sendErrorFallback(interactionToken);
    res.status(204).end();
  }
};
