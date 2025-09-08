'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Send, Loader2, MessageSquare, Square, RotateCcw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

type Role = 'user' | 'assistant' | 'system';

interface ChatMessage {
  role: Role;
  content: string;
}

interface ChatDialogProps {
  onClose: () => void;
  initialMessages?: ChatMessage[];
}

// New usage types based on the provided shape
interface UsageTokenPair {
  inputTokens: number;
  outputTokens: number;
}
interface Usage {
  billedUnits: UsageTokenPair;
  tokens: UsageTokenPair;
}

export default function ChatDialog({ onClose, initialMessages }: ChatDialogProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialMessages ?? [
      {
        role: 'assistant',
        content:
          "Hi! I'm your AI Assistant. Ask me anything. Use Shift+Enter for a new line, and Enter to send.",
      },
    ]
  );
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastPromptRef = useRef<string>(''); // for retry

  const canSend = input.trim().length > 0 && !isSending;

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Back-compat utility (not used with SSE, but safe to keep)
  const parseAndStripUsage = (currentAssistantContent: string) => {
    const marker = '[[USAGE::';
    const idx = currentAssistantContent.lastIndexOf(marker);
    if (idx !== -1) {
      const end = currentAssistantContent.indexOf(']]', idx);
      if (end !== -1) {
        const jsonStr = currentAssistantContent.slice(idx + marker.length, end);
        try {
          const parsed = JSON.parse(jsonStr);
          setUsage({
            inputTokens: parsed?.inputTokens,
            outputTokens: parsed?.outputTokens,
            totalTokens: parsed?.totalTokens,
          });
          console.log('[CLIENT] Usage parsed:', parsed);
        } catch (e) {
          console.warn('[CLIENT] Failed to parse usage:', jsonStr, e);
        }
        return currentAssistantContent.slice(0, idx).trimEnd();
      }
    }
    return currentAssistantContent;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) void handleSend();
    }
  };

  // SSE parser for fetch(Response.body) streams
  async function readSSE(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    onData: (textChunk: string) => void,
    onUsage: (u: Usage) => void
  ) {
    const decoder = new TextDecoder();
    let buffer = '';
    let done = false;

    const processEventBlock = (block: string) => {
      // Split lines and collect fields
      const lines = block.split('\n');
      let eventName: string | undefined;
      const dataParts: string[] = [];

      for (const raw of lines) {
        const line = raw.trimEnd();
        if (!line || line.startsWith(':')) continue; // comments/heartbeats
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataParts.push(line.slice(5).trimStart());
        }
      }

      const data = dataParts.join('\n');
      if (!data) return;

      if (data === '[DONE]') {
        // Nothing to do; caller will stop when reader is done or after break
        return 'DONE';
      }

      if (eventName === 'usage') {
        try {
          // const parsed = JSON.parse(data);
          // onUsage({
          //   inputTokens: parsed?.inputTokens,
          //   outputTokens: parsed?.outputTokens,
          //   totalTokens: parsed?.totalTokens,
          // });

          // Expected structure:
          // { billedUnits: { inputTokens, outputTokens }, tokens: { inputTokens, outputTokens } }
          const parsed = JSON.parse(data) as Partial<Usage>;
          if (parsed && parsed.tokens && parsed.billedUnits) {
            onUsage(parsed as Usage);
          } else {
            // Tolerate variations: try to coerce or fallback to zeros
            const safe: Usage = {
              tokens: {
                inputTokens: Number(parsed?.tokens?.inputTokens ?? 0),
                outputTokens: Number(parsed?.tokens?.outputTokens ?? 0),
              },
              billedUnits: {
                inputTokens: Number(parsed?.billedUnits?.inputTokens ?? 0),
                outputTokens: Number(parsed?.billedUnits?.outputTokens ?? 0),
              },
            };
            onUsage(safe);
            }
        } catch (e) {
          console.warn('[CLIENT] Failed to parse usage SSE payload:', data, e);
        }
        return;
      }

      // Default: treat as assistant text delta
      onData(data);
    };

    while (!done) {
      const { value, done: readerDone } = await reader.read();
      done = readerDone;
      buffer += value ? decoder.decode(value, { stream: !done }) : '';

      // SSE frames are separated by \n\n
      let sepIndex: number;
      while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        const res = processEventBlock(block);
        if (res === 'DONE') {
          // Drain remaining buffered blocks (optional), then stop reading
          return;
        }
      }
    }
  }

  const startStream = async (history: ChatMessage[]) => {
    console.log('[CLIENT] Starting stream with history:', history);

    // Clear previous usage for a fresh reply
    setUsage(null);

    const controller = new AbortController();
    abortRef.current = controller;

    console.log('[CLIENT] Making fetch request to /api/chat-streaming');

    const res = await fetch('/api/chat-streaming', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Not required, but documents intent
        'Accept': 'text/event-stream',
      },
      body: JSON.stringify({ messages: history }),
      signal: controller.signal,
    });

    console.log('[CLIENT] Response received:', {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      hasBody: !!res.body
    });

    if (!res.ok || !res.body) {
      const errorText = await res.text().catch(() => 'Failed to read error');
      console.error('[CLIENT] Request failed:', errorText);
      throw new Error(`Status ${res.status}: ${errorText}`);
    }

    const reader = res.body.getReader();

    // Ensure there is an assistant placeholder to append into
    setMessages((prev) => {
      if (prev.length === 0 || prev[prev.length - 1].role !== 'assistant') {
        return [...prev, { role: 'assistant', content: '' }];
      }
      return prev;
    });

    console.log('[CLIENT] Starting to read SSE stream');

    const appendChunk = (chunk: string) => {
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
          updated[lastIdx] = {
            ...updated[lastIdx],
            content: (updated[lastIdx].content || '') + chunk,
          };
        }
        return updated;
      });
    };

    try {
      await readSSE(reader, appendChunk, (u) => setUsage(u));
      console.log('[CLIENT] SSE stream completed');
    } finally {
      reader.releaseLock?.();
    }
  };

  const handleSend = async () => {
    if (!canSend) return;
    const userMessage: ChatMessage = { role: 'user', content: input.trim() };
    lastPromptRef.current = userMessage.content;

    console.log('[CLIENT] Sending message:', userMessage.content);

    // Push user message and an empty assistant placeholder for streaming
    setMessages((prev) => [...prev, userMessage, { role: 'assistant', content: '' }]);
    setInput('');
    setIsSending(true);

    try {
      await startStream([...messages, userMessage]);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      console.error('[CLIENT] Stream error:', e);
      setMessages((prev) => [
        ...prev.slice(0, -1), // remove empty assistant placeholder
        { role: 'assistant', content: `Sorry, I couldn't process that. ${msg}` },
      ]);
    } finally {
      setIsSending(false);
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    console.log('[CLIENT] Stopping generation');
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsSending(false);
    }
  };

  const handleRetry = async () => {
    const prompt = lastPromptRef.current.trim();
    if (!prompt || isSending) return;

    console.log('[CLIENT] Retrying with prompt:', prompt);

    // Build a fresh history ending with the last user prompt
    const baseHistory = (() => {
      const copy = [...messages];
      // Remove trailing assistant message if present (previous answer or placeholder)
      if (copy.length > 0 && copy[copy.length - 1].role === 'assistant') copy.pop();
      // Ensure the last message is the user prompt we want to retry with
      if (copy.length === 0 || copy[copy.length - 1].role !== 'user' || copy[copy.length - 1].content !== prompt) {
        copy.push({ role: 'user', content: prompt });
      }
      return copy;
    })();

    // Insert placeholder for the new streamed answer
    setMessages([...baseHistory, { role: 'assistant', content: '' }]);

    setIsSending(true);
    try {
      await startStream(baseHistory);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      console.error('[CLIENT] Retry failed:', e);
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: 'assistant', content: `Retry failed: ${msg}` },
      ]);
    } finally {
      setIsSending(false);
      abortRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div className="relative z-[101] mx-2 w-full max-w-3xl h-[80vh] rounded-xl border border-border bg-background shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-foreground" />
            <h2 className="text-sm md:text-base font-medium">AI Chat</h2>
          </div>
          <div className="flex items-center gap-2">
            {usage && (
              <div className="text-xs text-muted-foreground">
                Tokens: in {usage.tokens.inputTokens} · out {usage.tokens.outputTokens}
                {' '}· billed in {usage.billedUnits.inputTokens} · billed out {usage.billedUnits.outputTokens}
              </div>
            )}
            {isSending ? (
              <button
                onClick={handleStop}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary"
                title="Stop generating"
                aria-label="Stop generating"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            ) : (
              <button
                onClick={handleRetry}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary disabled:opacity-50"
                title="Retry last prompt"
                aria-label="Retry last prompt"
                disabled={!lastPromptRef.current}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-md hover:bg-secondary text-muted-foreground"
              aria-label="Close chat"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-4 py-3 space-y-4"
        >
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-[85%] md:max-w-[70%] rounded-lg px-3 py-2 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'ml-auto bg-primary text-primary-foreground'
                  : 'mr-auto bg-secondary text-foreground'
              }`}
            >
              {m.role === 'assistant' ? (
                <div className="prose dark:prose-invert prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {m.content || (isSending ? '...' : '')}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="whitespace-pre-wrap">{m.content}</div>
              )}
            </div>
          ))}
        </div>

        {/* Composer */}
        <div className="border-t border-border p-3">
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="Type your message..."
              className="flex-1 resize-none rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            <button
              onClick={handleSend}
              disabled={!canSend}
              className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm disabled:opacity-50"
              aria-label="Send message"
              title="Send"
            >
              {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send
            </button>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Press Enter to send, Shift+Enter for a new line.
          </div>
        </div>
      </div>
    </div>
  );
}
