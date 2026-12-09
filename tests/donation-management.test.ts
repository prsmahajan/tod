import assert from 'node:assert/strict';
import test from 'node:test';
import { parseKofiPayment } from '../lib/donations/kofi';
import { readProcessedRefund, addProcessedRefund } from '../lib/donations/refunds';
import { stopRecurringSupport } from '../lib/donations/stop-recurring';

const kofi = {
  verification_token: 'test-token', message_id: 'delivery-id', kofi_transaction_id: 'transaction-id',
  type: 'Donation', timestamp: '2026-12-09T00:00:00Z', amount: '7.50', currency: 'USD',
  email: ' Donor@Example.com ', message: 'Private note', is_subscription_payment: true,
};

test('Ko-fi imports only authenticated support payments and uses the payment ID for retries', () => {
  assert.throws(() => parseKofiPayment(kofi, 'wrong-token'));
  assert.equal(parseKofiPayment({ ...kofi, type: 'Shop Order' }, 'test-token'), null);
  assert.throws(() => parseKofiPayment({ ...kofi, amount: '7.555' }, 'test-token'));
  const record = parseKofiPayment(kofi, 'test-token')!;
  assert.deepEqual(record, parseKofiPayment({ ...kofi, message_id: 'retry' }, 'test-token'));
  assert.equal(record.data.amount, 7.5);
  assert.equal(record.data.currency, 'USD');
  assert.equal(record.data.userEmail, 'donor@example.com');
  assert.equal(record.data.type, 'subscription');
  assert.equal('message' in record.data, false);
});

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
