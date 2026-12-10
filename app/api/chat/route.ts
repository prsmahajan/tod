import OpenAI from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { CHAT_MODEL, chatFallback, chatInstructions, parseChatRequest, publicChatAnswer } from '@/lib/chat';
import { checkRateLimit } from '@/lib/rate-limit';

const encoder = new TextEncoder();

export async function POST(req: NextRequest) {
  const chat = parseChatRequest(await req.json().catch(() => null));
  if (!chat) return NextResponse.json({ error: 'Enter a message of up to 1,000 characters.' }, { status: 400 });

  const wantsStream = req.headers.get('accept') === 'text/plain';
  const respond = (response: string, source: string) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Chat-Source': source };
    return wantsStream
      ? new Response(response, { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } })
      : NextResponse.json({ response }, { headers });
  };

  const quickAnswer = publicChatAnswer(chat.message);
  if (quickAnswer) return respond(quickAnswer, 'faq');
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return respond(chatFallback, 'site-guide');

  const ip = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    if (!(await checkRateLimit(`chat:${ip}`)).success) {
      return NextResponse.json({ error: 'Too many messages. Please wait a moment and try again.' }, { status: 429 });
    }
    const client = new OpenAI({ apiKey, maxRetries: 0 });
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(15_000)]);
    const input = {
      model: CHAT_MODEL,
      instructions: chatInstructions,
      input: [...chat.history, { role: 'user' as const, content: chat.message }],
      reasoning: { effort: 'none' as const },
      max_output_tokens: 320,
      store: false,
    };

    if (!wantsStream) {
      const result = await client.responses.create(input, { signal });
      return result.output_text.trim() ? respond(result.output_text, CHAT_MODEL) : respond(chatFallback, 'site-guide');
    }

    const events = await client.responses.create({ ...input, stream: true }, { signal });
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let sent = false;
        try {
          for await (const event of events) {
            if (event.type === 'response.failed' || event.type === 'error') throw new Error('Chat stream failed');
            if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') {
              if (!event.delta) continue;
              controller.enqueue(encoder.encode(event.delta));
              sent = true;
            }
          }
          if (cancelled) return;
          if (!sent) controller.enqueue(encoder.encode(chatFallback));
          controller.close();
        } catch {
          if (cancelled) return;
          if (!sent) {
            controller.enqueue(encoder.encode(chatFallback));
            controller.close();
          } else {
            controller.error(new Error('The reply was interrupted.'));
          }
        }
      },
      cancel() {
        cancelled = true;
        events.controller.abort();
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Chat-Source': CHAT_MODEL,
      },
    });
  } catch (error) {
    console.warn('Chat provider unavailable', error instanceof OpenAI.APIError ? error.status : undefined);
    return respond(chatFallback, 'site-guide');
  }
}
