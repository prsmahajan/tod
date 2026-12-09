export const COLLECTIONS = {
  TRANSACTIONS: 'transactions',
  SUBSCRIPTIONS: 'subscriptions',
  USER_PHOTOS: 'user_photos',
  ARTICLES: 'articles',
  ANIMALS_FED: 'animals_fed',
} as const;

export type Collection = typeof COLLECTIONS[keyof typeof COLLECTIONS];
type FilterValue = string | boolean;
type RecordQuery =
  | { kind: 'equal'; field: string; value: FilterValue }
  | { kind: 'descending'; field: string }
  | { kind: 'cursor'; id: string }
  | { kind: 'limit'; size: number };

const filterFields = new Set(['userId', 'userEmail', 'status', 'type', 'featured', 'razorpayPaymentId', 'razorpayOrderId', 'razorpaySubscriptionId']);

export const Query = {
  equal: (field: string, value: FilterValue): RecordQuery => ({ kind: 'equal', field, value }),
  orderDesc: (field: string): RecordQuery => ({ kind: 'descending', field }),
  cursorAfter: (id: string): RecordQuery => ({ kind: 'cursor', id }),
  limit: (size: number): RecordQuery => ({ kind: 'limit', size }),
};

export { type RecordQuery };

export function parseRecordQueries(queries: readonly RecordQuery[]) {
  const filters: [string, FilterValue][] = [];
  let descending = false;
  let cursor: string | undefined;
  let limit = 25;
  for (const query of queries) {
    switch (query.kind) {
      case 'equal':
        if (!filterFields.has(query.field) || !['string', 'boolean'].includes(typeof query.value)) {
          throw new Error('Unsupported record filter');
        }
        filters.push([query.field, query.value]);
        break;
      case 'descending':
        if (query.field !== '$createdAt') throw new Error('Unsupported record ordering');
        descending = true;
        break;
      case 'cursor':
        if (typeof query.id !== 'string' || !query.id) throw new Error('Invalid record cursor');
        cursor = query.id;
        break;
      case 'limit':
        if (!Number.isSafeInteger(query.size) || query.size < 1 || query.size > 100) {
          throw new Error('Record limit must be between 1 and 100');
        }
        limit = query.size;
        break;
      default:
        throw new Error('Unsupported record query');
    }
  }
  return { filters, descending, cursor, limit };
}
