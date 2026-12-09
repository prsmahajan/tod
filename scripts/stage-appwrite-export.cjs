const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PrismaClient } = require('@prisma/client');

const collections = ['animals_fed', 'articles', 'subscriptions', 'transactions', 'user_photos'];

function loadExport(directory) {
  const readJson = (name) => JSON.parse(readFileSync(join(directory, name + '.json'), 'utf8'));
  const manifest = readJson('manifest');
  if (Object.keys(manifest.errors).length || manifest.bucketIds.join() !== 'user-uploads') {
    throw new Error('The export is incomplete or has unexpected buckets.');
  }

  const records = [];
  const load = (name, select = (record) => record) => {
    const rows = readJson(name);
    const ids = new Set(rows.map((row) => row.$id));
    if (rows.length !== manifest.counts[name] || ids.size !== rows.length || ids.has(undefined)) {
      throw new Error('Export count or identifiers are invalid for ' + name);
    }
    for (const row of rows) {
      records.push({ source: name, id: row.$id, payload: select(row) });
    }
    return rows;
  };

  load('users', (user) => ({
    email: user.email,
    emailVerification: user.emailVerification,
    name: user.name,
    registeredAt: user.registration,
    enabled: user.status,
  }));
  load('collections');
  load('buckets');
  for (const name of collections) load('documents/' + name);
  const files = load('files/user-uploads/index').map((file) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(file.$id) || file.$id === '.' || file.$id === '..') {
      throw new Error('Invalid storage file identifier.');
    }
    const bytes = readFileSync(join(directory, 'files/user-uploads', file.$id));
    if (bytes.length !== file.sizeOriginal) throw new Error('Storage file size does not match the export.');
    return { id: file.$id, bytes };
  });
  const fileIds = new Set(files.map((file) => file.id));
  for (const photo of records.filter((record) => record.source === 'documents/user_photos')) {
    if (photo.payload.imageIds.some((id) => !fileIds.has(id))) {
      throw new Error('A photo record references a missing storage file.');
    }
  }
  const hash = createHash('sha256').update(JSON.stringify(records));
  for (const file of files) hash.update(JSON.stringify([file.id, file.bytes.length])).update(file.bytes);
  return { snapshot: hash.digest('hex'), records, files };
}

async function stage(prisma, { snapshot, records, files }) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(1840195132)::text`;
    await tx.$executeRaw`CREATE SCHEMA IF NOT EXISTS tod_appwrite_migration`;
    await tx.$executeRaw`REVOKE ALL ON SCHEMA tod_appwrite_migration FROM PUBLIC`;
    await tx.$executeRaw`
      CREATE TABLE IF NOT EXISTS tod_appwrite_migration.records (
        snapshot text NOT NULL, source text NOT NULL, id text NOT NULL, payload jsonb NOT NULL,
        PRIMARY KEY (snapshot, source, id)
      )`;
    await tx.$executeRaw`
      CREATE TABLE IF NOT EXISTS tod_appwrite_migration.files (
        snapshot text NOT NULL, id text NOT NULL, bytes bytea NOT NULL,
        PRIMARY KEY (snapshot, id)
      )`;
    await tx.$executeRaw`REVOKE ALL ON ALL TABLES IN SCHEMA tod_appwrite_migration FROM PUBLIC`;

    await tx.$executeRaw`
      INSERT INTO tod_appwrite_migration.records (snapshot, source, id, payload)
      SELECT ${snapshot}, source, id, payload
      FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS input(source text, id text, payload jsonb)
      ON CONFLICT (snapshot, source, id) DO NOTHING`;
    for (const { id, bytes } of files) {
      await tx.$executeRaw`
        INSERT INTO tod_appwrite_migration.files (snapshot, id, bytes)
        VALUES (${snapshot}, ${id}, ${bytes}) ON CONFLICT (snapshot, id) DO NOTHING`;
    }
    const [counts] = await tx.$queryRaw`
      SELECT
        (SELECT count(*)::int FROM tod_appwrite_migration.records WHERE snapshot = ${snapshot}) AS records,
        (SELECT count(*)::int FROM tod_appwrite_migration.files WHERE snapshot = ${snapshot}) AS files`;
    if (counts.records !== records.length || counts.files !== files.length) {
      throw new Error('Staged row counts do not match the validated export.');
    }
  }, { timeout: 30000 });
}

async function main() {
  const [directory, option, extra] = process.argv.slice(2);
  if (!directory || extra || (option && option !== '--apply')) {
    throw new Error('Usage: node scripts/stage-appwrite-export.cjs EXPORT_DIRECTORY [--apply]');
  }
  const data = loadExport(directory);
  if (option === '--apply') {
    const prisma = new PrismaClient();
    try {
      await stage(prisma, data);
    } finally {
      await prisma.$disconnect();
    }
  }
  console.log(JSON.stringify({
    snapshot: data.snapshot,
    records: data.records.length,
    files: data.files.length,
    applied: option === '--apply',
  }));
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.code || error.message);
    process.exitCode = 1;
  });
}
