'use strict';

const { AttachmentBuilder } = require('discord.js');
const { randomID, pickEmoji } = require('../utils/random');

const COMMANDS = new Set(['-upper', '-UPPER']);
const ERROR_IMAGE_PATH = './errormesageDIIN.jpg';

function createUpperCommand({ storage, config }) {
  return async function handleUpper(message) {
    if (message.author.bot) return;
    if (message.channel.id !== config.channelId) return;
    if (!COMMANDS.has(message.content.trim())) return;

    const emoji = pickEmoji();

    try {
      const files = await storage.getFileNames();
      if (files.length === 0) {
        throw new Error('Image base is empty — no files in the Supabase bucket.');
      }

      const fileName = files[randomID(0, files.length - 1)];
      const res = await fetch(storage.getPublicUrl(fileName));
      if (!res.ok) {
        throw new Error(`Failed to download image ${fileName}: HTTP ${res.status}`);
      }
      const attachment = new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), {
        name: fileName,
      });

      await message.channel.send({
        content: `***Rolê N° ${randomID(1, 999)} ${emoji}***`,
        files: [attachment],
      });

      if (config.webAppUrl) {
        await message.channel.send(
          `📢 **Para mandar mais rolês do clan acesse:** ${config.webAppUrl}`
        );
      }
    } catch (err) {
      console.error('Error handling -upper:', err);
      const fallback = new AttachmentBuilder(ERROR_IMAGE_PATH, {
        name: 'errormesageDIIN.jpg',
      });
      await message.channel
        .send({
          content:
            'Esse rolê ainda não aconteceu meu caro, digite o comando "-upper" novamente',
          files: [fallback],
        })
        .catch((sendErr) => console.error('Failed to send error fallback:', sendErr));
    }
  };
}

module.exports = { createUpperCommand };