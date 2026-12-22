# Uppermoments Discord Bot

Discord bot that replies to the **`/upper`** slash command with a random image from the clan's image base, hosted in [Supabase Storage](https://supabase.com/storage) (public bucket `upperbase`).

![alt text](https://raw.githubusercontent.com/igornj/discord-bot/master/errormesageDIIN.jpg)

## How it works

The bot runs **entirely on Vercel serverless** — no persistent gateway connection, no VM:

1. Discord sends every `/upper` interaction to `POST /api/interactions`.
2. The endpoint verifies the Ed25519 signature, answers the PING handshake, and rejects commands outside `CHANNEL_ID` (ephemeral reply).
3. It defers the interaction, picks a random image from the Supabase bucket, downloads it and sends it back via the interaction webhook — with a random emoji and a random "Rolê N°" number.
4. On failure it falls back to the error image above (stored in the bucket — serverless can't read local files).

A **daily cron** (`api/keepalive.js`, 09:00 UTC via `vercel.json`) makes one authenticated Supabase call so the free-tier project never pauses.

## Stack

- Node.js >= 18, plain JavaScript (CommonJS, no build step)
- Vercel serverless functions (`api/`)
- Discord Interactions API (raw REST — discord.js is not used at runtime)
- @supabase/supabase-js v2

## Layout

```
api/
  interactions.js          # POST /api/interactions — the /upper handler
  keepalive.js             # cron endpoint — keeps Supabase awake
src/
  config.js                # env loading & validation (local runs)
  index.js                 # legacy gateway bot entry point (not used on Vercel)
  commands/upper.js        # legacy -upper message handler
  storage/supabase.js      # Supabase list + public URL abstraction
  utils/random.js          # randomID, emoji picker
scripts/
  register-commands.js     # one-time: registers /upper + prints app IDs
  upload-error-image.js    # uploads the error image to the bucket
  migrate-to-supabase.js   # one-off local → Supabase image migration
```

## Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** (and locally in `.env`, which is never committed):

| Variable | Description |
|---|---|
| `DISCORD_TOKEN` | Bot token |
| `DISCORD_PUBLIC_KEY` | Printed by `npm run register:commands` |
| `DISCORD_APPLICATION_ID` | Printed by `npm run register:commands` |
| `CHANNEL_ID` | Channel where `/upper` is allowed |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Supabase project credentials |
| `CRON_SECRET` | Guards the keep-alive cron endpoint |
| `WEB_APP` | Optional URL promoted after each successful `/upper` |
| `GUILD_ID` | Local only — target guild for `register:commands` |

## Setup

1. `npm install`
2. Create `.env` with the variables above and fill in the values.
3. Register the slash command (one-time, local):
   ```bash
   npm run register:commands
   ```
   Copy the printed `DISCORD_APPLICATION_ID` and `DISCORD_PUBLIC_KEY` into `.env` **and** the Vercel project env vars.
4. Upload the error image (one-time): `npm run upload:error-image`
5. Deploy: `npm run deploy` (or link the project first: `vercel link`)
6. Verify: send `/upper` in the configured channel.

> **Test vs production:** development uses a test server — put the test channel ID in `CHANNEL_ID` and the test guild ID in `GUILD_ID`. Switching to production is an env var change only (plus re-running `register:commands` with the production `GUILD_ID`).

## npm scripts

| Script | Purpose |
|---|---|
| `npm run deploy` | Deploy to Vercel (production) |
| `npm run dev:api` | Run the API locally with `vercel dev` |
| `npm run register:commands` | Register `/upper` on a guild + print app IDs |
| `npm run upload:error-image` | Upload `errormesageDIIN.jpg` to Supabase |
| `npm run migrate:storage` | One-off migration of local images to Supabase (idempotent) |