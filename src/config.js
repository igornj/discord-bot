'use strict';

require('dotenv').config();

const REQUIRED_VARS = [
  'DISCORD_TOKEN',
  'CHANNEL_ID',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
];

/**
 * Loads and validates the environment. Fails fast with a clear message
 * listing every missing variable, so the bot never starts half-configured.
 * All IDs come from env — nothing is hardcoded.
 */
function loadConfig() {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill in the values.'
    );
  }

  return {
    discordToken: process.env.DISCORD_TOKEN,
    channelId: process.env.CHANNEL_ID,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    webAppUrl: process.env.WEB_APP || '',
  };
}

module.exports = { loadConfig };