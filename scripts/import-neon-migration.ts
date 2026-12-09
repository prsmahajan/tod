import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { prisma } from '../lib/db';
import { putImage } from '../lib/neon/storage';

const collectionNames = ['transactions', 'subscriptions', 'user_photos', 'animals_fed', 'articles'] as const;
type ExportRecord = {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  email?: string;
  name?: string;
  password?: string;
  hash?: string;
  status?: string | boolean;
  emailVerification?: boolean;
  imageIds?: string[];
  userId?: string;
  userEmail?: string;
  razorpayPaymentId?: string;
};

async function run(directory: string) {
  const json = async (name: string) => JSON.parse(await readFile(join(directory, name + '.json'), 'utf8'));
  const manifest = await json('manifest');
  if (Object.keys(manifest.errors).length || manifest.bucketIds.join() !== 'user-uploads') {
    throw new Error('Migration requires a complete export of the remaining upload bucket');
  }

  async function records(name: string): Promise<ExportRecord[]> {
    const rows: ExportRecord[] = await json(name);
    if (rows.length !== manifest.counts[name] || new Set(rows.map(row => row.$id)).size !== rows.length) {
      throw new Error('Export count or record IDs are invalid');
    }
    return rows;
  }

  const sourceUsers = await records('users');
  const ownerByFile = new Map<string, string>();
  const collections = await Promise.all(collectionNames.map(async (collection) => ({
    collection, rows: await records('documents/' + collection),
  })));
  const photoRows = collections.find(group => group.collection === 'user_photos')!.rows;
  for (const photo of photoRows) {
    if (!photo.userId) continue;
    for (const id of photo.imageIds ?? []) {
      if (ownerByFile.has(id) && ownerByFile.get(id) !== photo.userId) throw new Error('Photo ownership conflicts');
      ownerByFile.set(id, photo.userId);
    }
  }

  const files: { $id: string; mimeType: string; name: string; sizeOriginal: number }[] = await json('files/user-uploads/index');
  if (files.length !== manifest.counts['files/user-uploads/index'] || ![...ownerByFile.keys()].every(id => files.some(file => file.$id === id))) {
    throw new Error('Export is missing uploaded photos');
  }
  for (const file of files) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(file.$id)) throw new Error('Unsupported storage identifier');
    const bytes = await readFile(join(directory, 'files/user-uploads', file.$id));
    if (bytes.length !== file.sizeOriginal) throw new Error('Exported photo size mismatch');
    await putImage(new File([new Uint8Array(bytes)], file.name, { type: file.mimeType }), ownerByFile.get(file.$id) || 'legacy-unassigned', false, file.$id);
  }

  const results = await prisma.$transaction(async (tx) => {
    const profiles = await tx.user.findMany({ select: { id: true, email: true, name: true, emailVerified: true, passwordHash: true } });
    const profilesByEmail = new Map(profiles.map(profile => [profile.email.toLowerCase(), profile]));
    const identities = new Map<string, { id: string; name: string; verified: boolean; hash?: string }>();

    for (const source of sourceUsers) {
      if (source.status !== true || !source.email) continue;
      const email = source.email.toLowerCase();
      if (identities.has(email)) throw new Error('Multiple identities share an email');
      const profile = profilesByEmail.get(email);
      if (source.password && (source.hash !== 'argon2' || !source.password.startsWith('$argon2'))) {
        throw new Error('Unsupported password hash in export');
      }
      identities.set(email, {
        id: source.$id,
        name: source.name || profile?.name || email.split('@')[0],
        verified: Boolean(source.emailVerification || profile?.emailVerified),
        hash: source.password || profile?.passwordHash,
      });
    }
    for (const [email, profile] of profilesByEmail) {
      if (!identities.has(email) && profile.passwordHash) {
        identities.set(email, { id: profile.id, name: profile.name, verified: !!profile.emailVerified, hash: profile.passwordHash });
      }
    }

    for (const [email, identity] of identities) {
      await tx.$executeRaw`
        INSERT INTO tod_auth_user (id, email, name, "emailVerified")
        VALUES (${identity.id}, ${email}, ${identity.name}, ${identity.verified})
        ON CONFLICT (email) DO NOTHING
      `;
      const [user] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM tod_auth_user WHERE email = ${email}`;
      if (user.id !== identity.id) throw new Error('An existing Neon identity has a different user ID');
      if (!identity.hash) continue;
      const credentialId = createHash('sha256').update('credential:' + identity.id).digest('hex');
      await tx.$executeRaw`
        INSERT INTO tod_auth_account (id, "accountId", "providerId", "userId", password, "updatedAt")
        VALUES (${credentialId}, ${identity.id}, 'credential', ${identity.id}, ${identity.hash}, now())
        ON CONFLICT (id) DO NOTHING
      `;
    }

    let importedRecords = 0;
    for (const { collection, rows } of collections) {
      const uniquePayments = new Set<string>();
      const ordered = collection === 'transactions' ? [...rows].sort((a, b) =>
        Number(b.status === 'success') - Number(a.status === 'success') || b.$updatedAt.localeCompare(a.$updatedAt)
      ) : rows;
      for (const record of ordered) {
        if (collection === 'transactions' && record.razorpayPaymentId) {
          if (uniquePayments.has(record.razorpayPaymentId)) continue;
          uniquePayments.add(record.razorpayPaymentId);
        }
        const data = Object.fromEntries(Object.entries(record).filter(([key]) => !key.startsWith('$')));
        if (record.userEmail) data.userEmail = record.userEmail.toLowerCase();
        await tx.$executeRaw`
          INSERT INTO tod_records (collection, id, payload, created_at, updated_at)
          VALUES (${collection}, ${record.$id}, ${JSON.stringify(data)}::jsonb, ${new Date(record.$createdAt)}, ${new Date(record.$updatedAt)})
          ON CONFLICT DO NOTHING
        `;
        importedRecords++;
      }
    }
    return { accounts: identities.size, files: files.length, records: importedRecords };
  }, { timeout: 30000 });
  console.log(JSON.stringify(results));
}

const [directory] = process.argv.slice(2);
if (!directory) throw new Error('Usage: node --import tsx scripts/import-neon-migration.ts EXPORT_DIRECTORY');
run(directory).catch(error => {
  console.error('Migration failed:', error.code || error.name);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
