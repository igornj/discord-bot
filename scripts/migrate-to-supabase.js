'use strict';

/**
 * One-off migration: uploads every file in ./upperbase/ to the Supabase
 * Storage bucket `upperbase` (public), keeping original filenames.
 *
 * Idempotent: files that already exist in the bucket are skipped, so it is
 * safe to re-run after failures.
 *
 * Prerequisites (step 2 of the plan — done manually by Igor):
 *   1. Supabase account + project created
 *   2. Public bucket `upperbase` created
 *   3. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY filled in .env
 *
 * Usage: npm run migrate:storage
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const BUCKET = 'upperbase';
const LOCAL_DIR = path.join(__dirname, '..', 'upperbase');
const PAGE_SIZE = 200;

const CONTENT_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

function getMissingEnv() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter(
    (key) => !process.env[key]
  );
}

async function listRemoteFileNames(storage) {
  const names = new Set();
  let offset = 0;

  for (;;) {
    const { data, error } = await storage.from(BUCKET).list('', {
      limit: PAGE_SIZE,
      offset,
    });
    if (error) throw new Error(`Failed to list bucket: ${error.message}`);

    for (const item of data || []) {
      if (item.id !== null) names.add(item.name); // skip folder entries
    }

    if (!data || data.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return names;
}

async function main() {
  const missing = getMissingEnv();
  if (missing.length > 0) {
    console.error(
      `Missing env vars: ${missing.join(', ')}. ` +
        'Create the Supabase project + public bucket "upperbase" first, ' +
        'then fill in .env.'
    );
    process.exit(1);
  }

  if (!fs.existsSync(LOCAL_DIR)) {
    console.error(`Local image directory not found: ${LOCAL_DIR}`);
    process.exit(1);
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  console.log(`Listing existing files in bucket "${BUCKET}"...`);
  const existing = await listRemoteFileNames(supabase.storage);
  console.log(`Found ${existing.size} file(s) already in the bucket.`);

  const localFiles = fs
    .readdirSync(LOCAL_DIR)
    .filter((name) => fs.statSync(path.join(LOCAL_DIR, name)).isFile());
  console.log(`Found ${localFiles.length} local file(s) in ${LOCAL_DIR}.`);

  let uploaded = 0;
  let skipped = 0;
  const failures = [];

  for (const name of localFiles) {
    if (existing.has(name)) {
      skipped += 1;
      continue;
    }

    const filePath = path.join(LOCAL_DIR, name);
    const buffer = fs.readFileSync(filePath);
    const contentType =
      CONTENT_TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream';

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(name, buffer, { contentType, upsert: false });

    if (error) {
      failures.push({ name, error: error.message });
      console.error(`FAIL ${name}: ${error.message}`);
    } else {
      uploaded += 1;
      if (uploaded % 25 === 0) console.log(`... ${uploaded} uploaded so far`);
    }
  }

  console.log('\n=== Migration summary ===');
  console.log(`Uploaded: ${uploaded}`);
  console.log(`Skipped (already existed): ${skipped}`);
  console.log(`Failed: ${failures.length}`);

  if (failures.length > 0) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  - ${f.name}: ${f.error}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Migration crashed:', err);
  process.exit(1);
});