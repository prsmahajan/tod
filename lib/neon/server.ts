import { prisma } from '@/lib/db';
import { createRecord, getRecord, listRecords, updateRecord, type RecordDocument } from './records';
import { COLLECTIONS, Query, type Collection, type RecordQuery } from './record-query';

export { COLLECTIONS, Query };
export const DATABASE_ID = 'tod';

type Input = Record<string, unknown>;

export const databases = {
  listDocuments: (_database: string, collection: Collection, queries?: RecordQuery[]) =>
    listRecords(collection, queries),
  getDocument: <T = RecordDocument>(_database: string, collection: Collection, id: string) =>
    getRecord(collection, id) as Promise<T>,
  createDocument: <T = RecordDocument>(_database: string, collection: Collection, id: string, data: Input) =>
    createRecord(collection, id, data) as Promise<T>,
  updateDocument: <T = RecordDocument>(_database: string, collection: Collection, id: string, data: Input) =>
    updateRecord(collection, id, data) as Promise<T>,
};

export const users = {
  async get(id: string) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { id: true, name: true, email: true } });
    return { ...user, $id: user.id };
  },
  async list(queries: RecordQuery[]) {
    const filter = queries.find(query => query.kind === 'equal' && query.field === 'email');
    if (!filter || filter.kind !== 'equal' || typeof filter.value !== 'string') return { users: [], total: 0 };
    const user = await prisma.user.findUnique({
      where: { email: filter.value.toLowerCase() },
      select: { id: true, name: true, email: true },
    });
    return { users: user ? [{ ...user, $id: user.id }] : [], total: user ? 1 : 0 };
  },
};
