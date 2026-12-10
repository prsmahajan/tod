import { randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { prisma } from '@/lib/db';

export const MAX_UPLOAD_SIZE = 4 * 1024 * 1024;

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

function getBucket() {
  const endpoint = process.env.NEON_STORAGE_ENDPOINT || process.env.AWS_ENDPOINT_URL_S3;
  const bucket = process.env.NEON_STORAGE_BUCKET || 'tod-uploads';
  const region = process.env.NEON_STORAGE_REGION || process.env.AWS_REGION;
  const accessKeyId = process.env.NEON_STORAGE_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.NEON_STORAGE_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) throw new Error('Neon object storage is not configured');
  return { client: new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true }), bucket };
}

export async function putImage(file: File, ownerId: string, publicImage: boolean, id: string = randomUUID()) {
  if (!imageTypes.has(file.type) || file.size < 1 || file.size > MAX_UPLOAD_SIZE) {
    throw new Error('Choose a JPEG, PNG, GIF, WebP, or AVIF image up to 4 MB');
  }
  const { client, bucket } = getBucket();
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: id, Body: Buffer.from(await file.arrayBuffer()), ContentType: file.type,
  }));
  await prisma.$executeRaw`
    INSERT INTO tod_media (id, owner_id, public_image) VALUES (${id}, ${ownerId}, ${publicImage})
    ON CONFLICT (id) DO NOTHING
  `;
  return id;
}

export async function visibleImageUrl(id: string, ownerId: string | null, admin: boolean) {
  const [record] = await prisma.$queryRaw<{ allowed: boolean }[]>`
    SELECT public_image OR owner_id = ${ownerId} OR ${admin} OR EXISTS (
      SELECT FROM tod_records WHERE collection = 'user_photos'
        AND payload @> ${JSON.stringify({ status: 'approved', featured: true, imageIds: [id] })}::jsonb
    ) AS allowed FROM tod_media WHERE id = ${id}
  `;
  if (!record?.allowed) return null;
  const { client, bucket } = getBucket();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: id }), { expiresIn: 120 });
}

export async function readApprovedFeedingImage(id: string) {
  const [record] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT media.id FROM tod_media AS media WHERE media.id = ${id}
      AND EXISTS (
        SELECT FROM tod_records WHERE collection = 'user_photos'
          AND payload @> ${JSON.stringify({ status: 'approved', imageIds: [id] })}::jsonb
      )
  `;
  if (!record) return null;
  const { client, bucket } = getBucket();
  const image = await client.send(new GetObjectCommand({ Bucket: bucket, Key: id }));
  return image.Body && Buffer.from(await image.Body.transformToByteArray());
}
