import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageLoadingSkeleton } from '../components/LoadingSpinner';
import { fetchWithTimeout } from '../lib/load-request';

test('dashboard loading uses the full viewport', () => {
  const page = readFileSync(new URL('../app/app/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /<PageLoadingSkeleton label="Loading your dashboard"/);
  const html = renderToStaticMarkup(React.createElement(PageLoadingSkeleton));
  assert.match(html, /fixed inset-0/);
  assert.match(html, /place-items-center/);
});

test('a stalled data request rejects and aborts instead of waiting indefinitely', async (context) => {
  context.mock.method(globalThis, 'fetch', (_input, options) => {
    const signal = options?.signal;
    assert.ok(signal);
    return new Promise<Response>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  });
  await assert.rejects(fetchWithTimeout('/api/neon/records', undefined, 10), { name: 'TimeoutError' });
});
