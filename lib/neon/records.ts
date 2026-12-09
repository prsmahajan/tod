import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { parseRecordQueries, type Collection, type RecordQuery } from './record-query';

type Data = Record<string, unknown>;
export type RecordDocument = Data & { $id: string; $createdAt: string; $updatedAt: string };
type RecordRow = {
  id: string;
  created_at: Date;
  updated_at: Date;
  payload: Data;
  version: bigint;
};

export class RecordStoreError extends Error {
  constructor(message: string, readonly code: 404 | 409) {
    super(message);
  }
}

function mapRecord(row: RecordRow): RecordDocument {
  return {
    ...row.payload,
    $id: row.id,
    $createdAt: row.created_at.toISOString(),
    $updatedAt: row.updated_at.toISOString(),
  };
}

export async function listRecords(collection: Collection, queries: readonly RecordQuery[] = []) {
  const { filters, descending, cursor, limit } = parseRecordQueries(queries);
  const clauses = [Prisma.sql`collection = ${collection}`, ...filters.map(([key, value]) => (
    Prisma.sql`payload @> ${JSON.stringify({ [key]: value })}::jsonb`
  ))];
  const where = Prisma.join(clauses, ' AND ');
  const direction = descending ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  const compare = descending ? Prisma.sql`<` : Prisma.sql`>`;
  const pageFilter = cursor ? Prisma.sql`
    AND (created_at, id) ${compare} (
      SELECT created_at, id FROM tod_records WHERE collection = ${collection} AND id = ${cursor}
    )
  ` : Prisma.empty;

  const paymentTotals = collection === 'transactions' ? Prisma.sql`
    , count(*) FILTER (WHERE payload->>'status' = 'success')::int AS "successfulCount"
    , (
      SELECT coalesce(jsonb_object_agg(currency, net_amount), '{}'::jsonb)
      FROM (
        SELECT coalesce(payload->>'currency', 'INR') AS currency,
          sum(greatest(0, (payload->>'amount')::numeric - CASE
            WHEN jsonb_typeof(payload->'refundedAmount') = 'number'
            THEN (payload->>'refundedAmount')::numeric ELSE 0 END)) AS net_amount
        FROM tod_records WHERE ${where}
          AND payload->>'status' = 'success' AND jsonb_typeof(payload->'amount') = 'number'
        GROUP BY 1
      ) AS currency_totals
    ) AS "successfulAmounts"
  ` : Prisma.empty;

  const [rows, totals] = await prisma.$transaction([
    prisma.$queryRaw<RecordRow[]>`
      SELECT * FROM tod_records WHERE ${where} ${pageFilter}
      ORDER BY created_at ${direction}, id ${direction} LIMIT ${limit}
    `,
    prisma.$queryRaw<{ total: number; successfulCount?: number; successfulAmounts?: Record<string, number> }[]>`
      SELECT count(*)::int AS total ${paymentTotals} FROM tod_records WHERE ${where}
    `,
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return {
    documents: rows.map(mapRecord),
    ...totals[0],
    ...(collection === 'transactions' ? { successfulAmount: totals[0].successfulAmounts?.INR ?? 0 } : {}),
  };
}

export async function findRecordForUpdate(collection: Collection, id: string) {
  const [row] = await prisma.$queryRaw<RecordRow[]>`
    SELECT * FROM tod_records WHERE collection = ${collection} AND id = ${id}
  `;
  return row ? { document: mapRecord(row), version: row.version } : null;
}

export async function getRecord(collection: Collection, id: string) {
  const record = await findRecordForUpdate(collection, id);
  if (!record) throw new RecordStoreError('Record not found', 404);
  return record.document;
}

export async function createRecord(collection: Collection, id: string, data: Data, createdAt?: Date) {
  try {
    const [record] = await prisma.$queryRaw<RecordRow[]>`
      INSERT INTO tod_records (collection, id, payload, created_at)
      VALUES (${collection}, ${id}, ${JSON.stringify(data)}::jsonb, coalesce(${createdAt ?? null}::timestamptz, now())) RETURNING *
    `;
    return mapRecord(record);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.meta?.code === '23505') {
      throw new RecordStoreError('Record already exists', 409);
    }
    throw error;
  }
}

export async function updateRecord(collection: Collection, id: string, data: Data, expectedVersion?: bigint) {
  const versionFilter = expectedVersion === undefined ? Prisma.empty : Prisma.sql`AND version = ${expectedVersion}`;
  const [record] = await prisma.$queryRaw<RecordRow[]>`
    UPDATE tod_records SET payload = payload || ${JSON.stringify(data)}::jsonb,
      updated_at = now(), version = version + 1
    WHERE collection = ${collection} AND id = ${id} ${versionFilter} RETURNING *
  `;
  if (!record) {
    throw new RecordStoreError(
      expectedVersion === undefined ? 'Record not found' : 'Record changed concurrently',
      expectedVersion === undefined ? 404 : 409,
    );
  }
  return mapRecord(record);
}
