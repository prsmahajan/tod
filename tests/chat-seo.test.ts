import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatReply } from '../components/ChatReply';
import { parseChatRequest, publicChatAnswer } from '../lib/chat';
import { POST as chat } from '../app/api/chat/route';
import { NextRequest } from 'next/server';
import config from '../next.config.mjs';
import sitemap from '../app/sitemap';
import robots from '../app/robots';

test('chat validates user input and bounds conversation history', () => {
  assert.equal(parseChatRequest({ message: '  ' }), null);
  assert.equal(parseChatRequest({ message: 'a'.repeat(1001) }), null);
  assert.equal(parseChatRequest({ message: 'Hi', history: [{ role: 'system', content: 'x' }] }), null);
  assert.equal(parseChatRequest({ message: ' Hi ' })?.message, 'Hi');
  assert.match(publicChatAnswer('How can I donate?') ?? '', /₹50/);
});

test('chat renders bold text and keeps unsafe links and raw HTML inactive', () => {
  const html = renderToStaticMarkup(React.createElement(ChatReply, {
    text: '**How to donate**\n\n[Donate](/support) [Unsafe](javascript:alert) <script>bad</script>',
  }));
  assert.match(html, /<strong>How to donate<\/strong>/);
  assert.match(html, /href="\/support"/);
  assert.doesNotMatch(html, /\*\*|href="javascript|<script>/);
});

test('private routes send noindex and stay out of the public sitemap', async () => {
  assert.ok(config.headers);
  const headers = await config.headers();
  assert.ok(headers.some(rule => rule.source === '/app/:path*' &&
    rule.headers.some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex'))));
  assert.ok(!(await sitemap()).some(({ url }) => /^\/(app|login|signup)(\/|$)/.test(new URL(url).pathname)));
  const rules = [robots().rules].flat();
  assert.ok(rules.every(rule => ![rule.disallow].flat().some(path => path?.startsWith('/app'))));
});

test('chat forwards Luna text deltas as they arrive', async (context) => {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only';
  context.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  });
  const upstream = new TransformStream<Uint8Array>();
  const writer = upstream.writable.getWriter();
  const encoder = new TextEncoder();
  const writeDelta = (delta: string) => writer.write(encoder.encode(
    `event: response.output_text.delta\ndata: ${JSON.stringify({ type: 'response.output_text.delta', delta })}\n\n`,
  ));
  context.mock.method(globalThis, 'fetch', (request, init) => {
    assert.match(String(request), /api\.openai\.com\/v1\/responses$/);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.stream, true);
    assert.equal(body.store, false);
    return Promise.resolve(new Response(upstream.readable, { headers: { 'Content-Type': 'text/event-stream' } }));
  });
  const response = await chat(new NextRequest('https://www.theopendraft.com/api/chat', {
    method: 'POST',
    body: JSON.stringify({ message: 'Explain how the initiative started.' }),
    headers: { Accept: 'text/plain', 'Content-Type': 'application/json' },
  }));
  assert.equal(response.headers.get('X-Chat-Source'), 'gpt-6-luna');
  const reader = response.body!.getReader();
  await writeDelta('**Feeding**');
  assert.equal(new TextDecoder().decode((await reader.read()).value), '**Feeding**');
  await writeDelta(' updates');
  assert.equal(new TextDecoder().decode((await reader.read()).value), ' updates');
  await writer.close();
  assert.equal((await reader.read()).done, true);
});
