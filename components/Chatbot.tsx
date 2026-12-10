"use client";

import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { ChatReply } from './ChatReply';
import { Spinner } from '@/components/ui/spinner';
import { useInertRegion } from '@/lib/accessibility/inert-region';
import { CHAT_MESSAGE_LIMIT } from '@/lib/chat';

type Message = { id: string; text: string; sender: 'user' | 'bot' };
const suggestedQuestions = ['How can I donate?', 'Where can I see feeding updates?'];

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const lastPrompt = useRef<{ question: string; history: Message[] } | null>(null);
  const request = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const chatbotPanelRef = useInertRegion<HTMLDivElement>(!isOpen);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [messages, isLoading, error]);

  useEffect(() => () => request.current?.abort(), []);

  function close() {
    setIsOpen(false);
    toggleRef.current?.focus();
  }

  async function send(question: string, history = messages, retry = false) {
    const message = question.trim();
    if (!message || request.current) return;
    const userMessage: Message = { id: crypto.randomUUID(), text: message, sender: 'user' };
    const replyId = crypto.randomUUID();
    const pending = new AbortController();
    request.current = pending;
    lastPrompt.current = { question: message, history };
    if (!retry) setMessages(previous => [...previous, userMessage]);
    setInput('');
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/plain' },
        body: JSON.stringify({
          message,
          history: history.slice(-6).map(item => ({
            role: item.sender === 'bot' ? 'assistant' : 'user',
            content: item.text.slice(0, 2000),
          })),
        }),
        signal: AbortSignal.any([pending.signal, AbortSignal.timeout(18_000)]),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || 'Could not load a reply.');
      }

      const contentType = response.headers.get('Content-Type') || '';
      if (contentType.includes('application/json')) {
        const result = await response.json();
        if (typeof result.response !== 'string' || !result.response.trim()) throw new Error('No reply received.');
        setMessages(previous => [...previous, { id: replyId, text: result.response, sender: 'bot' }]);
        return;
      }
      if (!response.body) throw new Error('No reply received.');

      let text = '';
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += value;
        const current = text;
        setMessages(previous => previous.at(-1)?.id === replyId
          ? [...previous.slice(0, -1), { id: replyId, text: current, sender: 'bot' }]
          : [...previous, { id: replyId, text: current, sender: 'bot' }]);
      }
      if (!text.trim()) throw new Error('No reply received.');
    } catch (cause) {
      if (!pending.signal.aborted) {
        setMessages(previous => previous.filter(item => item.id !== replyId));
        setError(cause instanceof Error && cause.name === 'TimeoutError'
          ? 'The reply took too long.'
          : cause instanceof Error && cause.message.startsWith('Too many messages')
            ? cause.message
            : 'Could not load a reply.');
      }
    } finally {
      request.current = null;
      setIsLoading(false);
    }
  }

  const waitingForReply = isLoading && messages.at(-1)?.sender !== 'bot';

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onClick={isOpen ? close : () => setIsOpen(true)}
        className="fixed bottom-4 right-4 z-50 flex size-12 items-center justify-center rounded-full bg-[var(--color-text-primary)] text-[var(--color-bg)] shadow-lg md:bottom-6 md:right-6 md:size-14"
        aria-controls="tod-chatbot-panel"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close chatbot' : 'Open chatbot'}
      >
        <Icon name={isOpen ? 'close' : 'logo'} className="size-6 md:size-7" />
      </button>
      <div
        ref={chatbotPanelRef}
        id="tod-chatbot-panel"
        role="region"
        aria-labelledby="tod-chatbot-title"
        onKeyDown={event => { if (event.key === 'Escape') close(); }}
        className={`fixed bottom-20 right-4 z-50 flex h-[min(60dvh,30rem)] w-[calc(100%-2rem)] max-w-sm flex-col rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] text-[var(--color-text-primary)] shadow-2xl md:bottom-24 md:right-6 ${isOpen ? 'visible' : 'invisible pointer-events-none'}`}
      >
        <header className="border-b border-[var(--color-border)] px-4 py-3">
          <h2 id="tod-chatbot-title" className="font-heading text-lg font-bold">Chat with tod;</h2>
        </header>
        <div ref={transcriptRef} role="log" aria-label="Conversation" aria-busy={isLoading} className="min-h-0 flex-1 overflow-y-auto scroll-auto p-4">
          <p className="mb-3 text-sm">Ask about donations, recurring support, or feeding updates.</p>
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestedQuestions.map(question => (
                <button key={question} type="button" onClick={() => void send(question)} className="rounded-full border border-[var(--color-border)] px-3 py-2 text-xs hover:bg-[var(--color-bg)]">
                  {question}
                </button>
              ))}
            </div>
          )}
          {messages.map(item => (
            <div key={item.id} className={`my-2 flex ${item.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] rounded-xl px-3 py-2 text-sm ${item.sender === 'user' ? 'wrap-break-word bg-[var(--color-text-primary)] text-[var(--color-bg)]' : 'border border-[var(--color-border)] bg-[var(--color-bg)]'}`}>
                {item.sender === 'bot' ? <ChatReply text={item.text} /> : item.text}
              </div>
            </div>
          ))}
          {waitingForReply && <div className="px-3 py-2"><Spinner label="Preparing a reply" /></div>}
          {error && (
            <p role="alert" className="mt-3 text-sm">
              {error}{' '}
              <button type="button" className="underline" onClick={() => {
                const last = lastPrompt.current;
                if (last) void send(last.question, last.history, true);
              }}>Try again</button>
            </p>
          )}
        </div>
        <form className="flex gap-2 border-t border-[var(--color-border)] p-3" onSubmit={event => {
          event.preventDefault();
          void send(input);
        }}>
          <input
            ref={inputRef}
            type="text"
            value={input}
            maxLength={CHAT_MESSAGE_LIMIT}
            onChange={event => setInput(event.target.value)}
            aria-label="Chat message"
            placeholder="Ask a question"
            className="min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-transparent px-3 py-2 text-base focus:ring-2 focus:ring-[var(--color-accent)] focus:outline-none"
          />
          <button type="submit" disabled={!input.trim() || isLoading} aria-label="Send message"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--color-text-primary)] text-[var(--color-bg)] disabled:opacity-40">
            <Icon name="send" className="size-5" />
          </button>
        </form>
      </div>
    </>
  );
}
