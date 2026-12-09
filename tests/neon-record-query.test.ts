import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRecordQueries, Query } from '../lib/neon/record-query';

test('Neon record reads preserve filters, descending order, and page cursors', () => {
  assert.deepEqual(parseRecordQueries([
    Query.equal('status', 'approved'),
    Query.equal('featured', true),
    Query.orderDesc('$createdAt'),
    Query.cursorAfter('legacy-id'),
    Query.limit(20),
  ]), {
    filters: [['status', 'approved'], ['featured', true]],
    descending: true,
    cursor: 'legacy-id',
    limit: 20,
  });
});

test('unsupported filters and unbounded page sizes are rejected', () => {
  assert.throws(() => parseRecordQueries([Query.equal('arbitrary', 'value')]));
  assert.throws(() => parseRecordQueries([Query.limit(101)]));
});
