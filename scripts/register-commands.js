'use strict';

/**
 * Registers the /upper SLASH COMMAND with Discord (step 5 of the plan).
 *
 * Runs LOCALLY only — the bot token never leaves this machine / Vercel env.
 * Scope: a single TEST guild (GUILD_ID) so it propagates instantly. For the
 * production swap, re-run with the production GUILD_ID (or switch to a
 * global registration — see note at the bottom).
 *
 * Usage:
 *   1. Fill GUILD_ID in .env (right-click server -> Copy Server ID)
 *   2. npm run register:commands
 *
 * The script also prints DISCORD_APPLICATION_ID and DISCORD_PUBLIC_KEY —
 * paste both into .env AND into the Vercel project env vars.
 */

require('dotenv').config();

const API = 'https://discord.com/api/v10';

const COMMAND = {
  name: 'upper',
  description: 'Receba uma imagem aleatoria da base de rolês do clã',
};

function getMissingEnv() {
  return ['DISCORD_TOKEN', 'GUILD_ID'].filter((key) => !process.env[key]);
}

async function discordFetch(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Discord API ${method} ${path} failed: HTTP ${res.status} ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function main() {
  const missing = getMissingEnv();
  if (missing.length > 0) {
    console.error(`Missing env vars: ${missing.join(', ')}. Fill in .env first.`);
    process.exit(1);
  }

  const token = process.env.DISCORD_TOKEN;
  const guildId = process.env.GUILD_ID;

  // 1. Application info — gives us the application ID + public key we need
  //    for the Vercel interaction endpoint (signature verification).
  const app = await discordFetch('/applications/@me', { token });
  console.log('=== Add these to .env AND Vercel env vars ===');
  console.log(`DISCORD_APPLICATION_ID=${app.id}`);
  console.log(`DISCORD_PUBLIC_KEY=${app.public_key}`);
  console.log('=============================================\n');

  // 2. Register /upper on the test guild (guild scope = instant propagation).
  await discordFetch(`/applications/${app.id}/guilds/${guildId}/commands`, {
    token,
    method: 'PUT',
    body: [COMMAND],
  });

  console.log(`✔ /upper registered on guild ${guildId}.`);
  console.log(
    'Production swap: re-run with the PRODUCTION GUILD_ID, or switch the\n' +
      'endpoint to PUT /applications/{app.id}/commands (global, ~1h propagation).'
  );
}

main().catch((err) => {
  console.error('Registration failed:', err.message);
  process.exit(1);
});
