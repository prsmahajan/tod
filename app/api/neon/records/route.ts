import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { getVerifiedSession } from '@/lib/neon/auth-server';
import { COLLECTIONS, Query, parseRecordQueries, type RecordQuery } from '@/lib/neon/record-query';
import { createRecord, getRecord, listRecords, updateRecord } from '@/lib/neon/records';

const { USER_PHOTOS, TRANSACTIONS, SUBSCRIPTIONS, ANIMALS_FED } = COLLECTIONS;
const requestShape = z.object({
  collection: z.enum([USER_PHOTOS, TRANSACTIONS, SUBSCRIPTIONS, ANIMALS_FED]),
  operation: z.enum(['list', 'create', 'update']),
  queries: z.array(z.unknown()).max(10).default([]),
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional(),
  data: z.unknown().optional(),
});
const photo = z.object({
  imageIds: z.array(z.string().uuid()).min(1).max(5),
  description: z.string().max(4000),
  location: z.string().max(500).nullable(),
  feedDate: z.string().datetime(),
  animalCount: z.number().int().min(1).nullable(),
});
const moderation = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved'), featured: z.boolean() }),
  z.object({ status: z.literal('rejected'), rejectionReason: z.string().min(1).max(1000) }),
]);

export async function POST(request: Request) {
  const session = await getVerifiedSession(request);
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const parsed = requestShape.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid record request' }, { status: 400 });
  const { user } = session;
  const { collection, operation, id, data, queries } = parsed.data;
  const role = user.emailVerified ? await prisma.user.findUnique({
    where: { email: user.email.toLowerCase() }, select: { role: true },
  }) : null;
  const admin = role?.role === 'ADMIN';
  try {
    if (operation === 'list' && collection !== ANIMALS_FED) {
      const filters = queries as RecordQuery[];
      parseRecordQueries(filters);
      if (collection === USER_PHOTOS) {
        if (!admin) filters.push(Query.equal('userId', user.id));
      } else {
        if (!user.emailVerified) return NextResponse.json({ error: 'Verify your email first' }, { status: 403 });
        filters.push(Query.equal('userEmail', user.email.toLowerCase()));
      }
      return NextResponse.json(await listRecords(collection, filters));
    }
    if (operation === 'create' && id && collection === USER_PHOTOS) {
      const input = photo.parse(data);
      const [owned] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM tod_media WHERE owner_id = ${user.id} AND id = ANY(${input.imageIds})
      `;
      if (owned.count !== input.imageIds.length) return NextResponse.json({ error: 'Invalid photo files' }, { status: 400 });
      return NextResponse.json(await createRecord(collection, id, {
        ...input, userId: user.id, userEmail: user.email, userName: user.name, status: 'pending', featured: false,
      }));
    }
    if (operation === 'update' && id && admin && collection === USER_PHOTOS) {
      const input = moderation.parse(data);
      return NextResponse.json(await updateRecord(collection, id, {
        ...input, approvedBy: user.id, approvedAt: new Date().toISOString(),
        ...(input.status === 'rejected' ? { featured: false } : {}),
      }));
    }
    if (operation === 'create' && id && admin && collection === ANIMALS_FED) {
      const { photoId } = z.object({ photoId: z.string() }).parse(data);
      const source = await getRecord(USER_PHOTOS, photoId);
      if (source.status !== 'approved' || source.featured !== true || !Array.isArray(source.imageIds)) {
        return NextResponse.json({ error: 'Only featured photos can be recorded' }, { status: 400 });
      }
      return NextResponse.json(await createRecord(collection, id, {
        photoId, userId: source.userId, userName: source.userName,
        feedDate: source.feedDate, location: source.location, animalCount: source.animalCount,
        featured: true, imageUrl: '/api/neon/files/' + encodeURIComponent(String(source.imageIds[0])),
      }));
    }
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } catch (error) {
    console.error('Neon record request failed', error);
    return NextResponse.json({ error: 'Could not complete the record request' }, { status: error instanceof z.ZodError ? 400 : 503 });
  }
}
