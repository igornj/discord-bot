'use strict';

/**
 * One-off upload of the error fallback image (errormesageDIIN.jpg) to the
 * Supabase bucket `upperbase`.
 *
 * Why: the Vercel interaction endpoint can't read local files at runtime,
 * so the fallback image it attaches on errors must live in the bucket too.
 *
 * Idempotent — skips if the file already exists.
 * Usage: npm run upload:error-image
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const BUCKET = 'upperbase';
const FILE = path.join(__dirname, '..', 'errormesageDIIN.jpg');

async function main() {
  const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter(
    (key) => !process.env[key]
  );
  if (missing.length > 0) {
    console.error(`Missing env vars: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (!fs.existsSync(FILE)) {
    console.error(`Error image not found: ${FILE}`);
    process.exit(1);
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const name = path.basename(FILE);

  const { data: existing, error: listError } = await supabase.storage
    .from(BUCKET)
    .list('', { limit: 1000 });
  if (listError) throw new Error(listError.message);

  if ((existing || []).some((item) => item.name === name)) {
    console.log(`"${name}" already exists in the bucket — nothing to do.`);
    return;
  }

  const { error } = await supabase.storage.from(BUCKET).upload(name, fs.readFileSync(FILE), {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw new Error(error.message);

  console.log(`✔ Uploaded ${name} to bucket "${BUCKET}".`);
}

main().catch((err) => {
  console.error('Upload failed:', err.message);
  process.exit(1);
});
