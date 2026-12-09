const { PrismaClient } = require('@prisma/client');
const { HeadBucketCommand, S3Client } = require('@aws-sdk/client-s3');

async function check() {
  if (process.env.VERCEL_ENV !== 'production') return;
  const endpoint = process.env.NEON_STORAGE_ENDPOINT || process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.NEON_STORAGE_REGION || process.env.AWS_REGION;
  const accessKeyId = process.env.NEON_STORAGE_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.NEON_STORAGE_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  if (!process.env.DATABASE_URL || !endpoint || !region || !accessKeyId || !secretAccessKey ||
      !(process.env.BETTER_AUTH_SECRET || process.env.NEXTAUTH_SECRET) ||
      !(process.env.BETTER_AUTH_URL || process.env.APP_URL)) {
    throw new Error('Set the production Neon database, object storage, and auth environment variables before deploying.');
  }

  const prisma = new PrismaClient();
  const client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
  try {
    const [result] = await prisma.$queryRaw`
      SELECT to_regclass('public."User"') IS NOT NULL
        AND to_regclass('public.tod_auth_user') IS NOT NULL
        AND to_regclass('public.tod_records') IS NOT NULL
        AND to_regclass('public.tod_media') IS NOT NULL AS ready
    `;
    if (!result.ready) throw new Error('Initialize the production Neon schema before deploying.');
    await client.send(new HeadBucketCommand({ Bucket: process.env.NEON_STORAGE_BUCKET || 'tod-uploads' }));
  } finally {
    client.destroy();
    await prisma.$disconnect();
  }
}

check().catch(error => {
  const message = error.message?.startsWith('Set the production') || error.message?.startsWith('Initialize the production')
    ? error.message : 'Could not verify the production Neon database or object storage.';
  console.error(message);
  process.exitCode = 1;
});
