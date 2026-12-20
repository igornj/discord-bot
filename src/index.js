'use strict';

const { Client, GatewayIntentBits, Events, ActivityType } = require('discord.js');
const { loadConfig } = require('./config');
const { createStorage } = require('./storage/supabase');
const { createUpperCommand } = require('./commands/upper');

const config = loadConfig();
const storage = createStorage(config);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    // Privileged intent — also enable "Message Content Intent" in the
    // Discord Developer Portal, required for the -upper prefix command.
    GatewayIntentBits.MessageContent,
  ],
});

const handleUpper = createUpperCommand({ storage, config });

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Bot conectado ${readyClient.user.tag}`);
  readyClient.user.setActivity('A Festa acabou!📢⛔', {
    type: ActivityType.Playing,
  });
});

client.on(Events.MessageCreate, (message) => {
  handleUpper(message).catch((err) =>
    console.error('Unhandled error in message handler:', err)
  );
});

client.login(config.discordToken);

module.exports = client;