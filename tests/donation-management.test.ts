import assert from 'node:assert/strict';
import test from 'node:test';
import { readProcessedRefund, addProcessedRefund } from '../lib/donations/refunds';
import { stopRecurringSupport } from '../lib/donations/stop-recurring';

test('processed partial refunds add once per refund ID and cannot exceed the original payment', () => {
  const input = { id: 'rfnd_First', payment_id: 'pay_TestPayment', amount: 3250, currency: 'INR', status: 'processed' };
  assert.equal(readProcessedRefund({ ...input, status: 'pending' }), null);
  const first = readProcessedRefund(input)!;
  const second = readProcessedRefund({ ...input, id: 'rfnd_Second', amount: 6750 })!;
  const saved = addProcessedRefund({ amount: 100 }, first)!;
  assert.equal(saved.refundedAmount, 32.5);
  assert.equal(addProcessedRefund({ amount: 100, ...saved }, first), null);
  assert.equal(addProcessedRefund({ amount: 100, ...saved }, second)?.refundedAmount, 100);
  assert.equal(addProcessedRefund({ amount: 100, ...saved }, { ...second, amount: 100000 })?.refundedAmount, 100);
});

test('only a verified owner can stop a mandate and an already closed mandate stays closed', async () => {
  const calls: string[] = [];
  const row = { $id: 'row', razorpaySubscriptionId: 'sub_TestMandate', userEmail: 'donor@example.com' };
  const run = (email: string, emailVerified: boolean, status: string) => stopRecurringSupport({
    user: { email, emailVerified }, reference: row.razorpaySubscriptionId,
    findOwned: async () => row,
    fetchState: async () => status,
    cancel: async () => { calls.push('cancel'); return 'cancelled'; },
    save: async (_id, state) => { calls.push(state); },
  });
  await assert.rejects(run('other@example.com', true, 'active'));
  await assert.rejects(run('donor@example.com', false, 'active'));
  assert.deepEqual(calls, []);
  assert.equal(await run('Donor@Example.com', true, 'active'), 'cancelled');
  assert.equal(await run('Donor@Example.com', true, 'cancelled'), 'cancelled');
  assert.deepEqual(calls, ['cancel', 'cancelled', 'cancelled']);
});
