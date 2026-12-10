import { type Collection, type RecordQuery } from './record-query';
import { fetchWithTimeout } from '@/lib/load-request';
export { COLLECTIONS, Query } from './record-query';

export const DATABASE_ID = 'tod';
export const BUCKETS = { USER_UPLOADS: 'tod-uploads' } as const;
export const ID = { unique: () => crypto.randomUUID() };

async function json(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request failed');
  return result;
}

const request = (body: object, send = fetch) => send('/api/neon/records', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}).then(json);

export const databases = {
  listDocuments: (_database: string, collection: Collection, queries?: RecordQuery[]) =>
    request({ operation: 'list', collection, queries }, fetchWithTimeout),
  createDocument: (_database: string, collection: Collection, id: string, data: object) =>
    request({ operation: 'create', collection, id, data }),
  updateDocument: (_database: string, collection: Collection, id: string, data: object) =>
    request({ operation: 'update', collection, id, data }),
};

export const storage = {
  getFilePreview: (_bucket: string, id: string, _width?: number, _height?: number) =>
    '/api/neon/files/' + encodeURIComponent(id),
  async createFile(_bucket: string, _id: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    return json(await fetch('/api/neon/files', { method: 'POST', body: form }));
  },
};
