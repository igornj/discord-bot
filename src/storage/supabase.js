'use strict';

const { createClient } = require('@supabase/supabase-js');

const BUCKET = 'upperbase';
// list() defaults to 100 items/page — loop pages so ALL files are candidates,
// not just the first page (302+ images in the base).
const PAGE_SIZE = 200;
// Short-TTL cache: an optimization, not a requirement. Images added by the
// future uploader app show up at most CACHE_TTL_MS later.
const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedFiles = null;
let cachedAt = 0;

/**
 * Storage abstraction over Supabase (replaces the old S3 integration).
 * Exposes: list all file names (paginated, cached) + public URL per file.
 */
function createStorage(config) {
  const client = createClient(config.supabaseUrl, config.supabaseKey);

  async function listAllFiles() {
    const files = [];
    let offset = 0;

    for (;;) {
      const { data, error } = await client.storage
        .from(BUCKET)
        .list('', { limit: PAGE_SIZE, offset });

      if (error) {
        throw new Error(`Supabase list failed: ${error.message}`);
      }

      for (const item of data || []) {
        if (item.id === null) continue; // folder entry, not a file
        files.push(item.name);
      }

      if (!data || data.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    return files;
  }

  async function getFileNames({ force = false } = {}) {
    const now = Date.now();
    if (!force && cachedFiles && now - cachedAt < CACHE_TTL_MS) {
      return cachedFiles;
    }

    const files = await listAllFiles();
    cachedFiles = files;
    cachedAt = now;
    return files;
  }

  function getPublicUrl(fileName) {
    const { data } = client.storage.from(BUCKET).getPublicUrl(fileName);
    return data.publicUrl;
  }

  return { getFileNames, getPublicUrl, listAllFiles };
}

module.exports = { createStorage, BUCKET };