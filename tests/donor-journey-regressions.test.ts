import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('donations use the current gateway after returning and custom amounts can be submitted with Enter', () => {
  const page = source('../app/support/page.tsx');
  assert.match(page, /typeof window\.Razorpay !== 'function'/);
  assert.doesNotMatch(page, /\[razorpayLoaded/);
  assert.match(page, /onSubmit=\{handleCustomSupport\}/);
});

test('subscription management cannot create a second mandate as an upgrade', () => {
  const page = source('../app/app/subscription/page.tsx');
  assert.doesNotMatch(page, /create-subscription|Upgrade Plan/);
  assert.match(page, /SubscriptionCancellationContact/);
});

test('history uses aggregate totals and has a way to load older records', () => {
  const overview = source('../app/app/page.tsx');
  const history = source('../app/app/contributions/page.tsx');
  assert.match(overview, /transactionsResponse\.successfulAmount/);
  assert.match(history, /response\.successfulAmount/);
  assert.match(history, /Query\.cursorAfter\(/);
});
