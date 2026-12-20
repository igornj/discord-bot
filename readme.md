# Uppermoments Discord Bot

A Discord bot that replies to the `-upper` command with a random image from the clan's image base, hosted in [Supabase Storage](https://supabase.com/storage) (public bucket `upperbase`).

![alt text](https://raw.githubusercontent.com/igornj/discord-bot/master/errormesageDIIN.jpg)

## How it works
- Type `-upper` (or `-UPPER`) in the configured channel.
- The bot picks a random image from the Supabase bucket and sends it with a random emoji and a random "Rolê N°" number.
- If the image base is unreachable, it falls back to the error image above.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in:
   - `TOKEN` — Discord bot token
   - `CHANNEL_ID` — channel where the command is allowed (use a TEST server channel during development)
   - `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` — Supabase project credentials
3. Migrate the local images to Supabase (one-off, idempotent): `npm run migrate:storage`
4. Start the bot: `npm start` (or `npm run dev` with nodemon)

## Stack
- Node.js >= 18, plain JavaScript (CommonJS)
- discord.js v14 (intents: Guilds, GuildMessages, MessageContent)
- @supabase/supabase-js v2

## Layout
```
app.js                     # thin entry point
src/
  config.js                # env loading & validation
  index.js                 # client setup, intents, login
  commands/upper.js        # -upper command handler
  storage/supabase.js      # Supabase list + public URL abstraction
  utils/random.js          # randomID, emoji picker
scripts/
  migrate-to-supabase.js   # one-off local → Supabase migration
```