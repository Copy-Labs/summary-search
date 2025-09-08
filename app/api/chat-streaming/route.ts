import { NextRequest, NextResponse } from 'next/server';
import { CohereClientV2 } from 'cohere-ai';
import { log, logApiRequest, logApiResponse, logError } from '@/lib/logger';

const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY,
});

// Simple in-memory rate limit per IP
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX = 30; // chat requests per minute
const RATE_LIMIT_WINDOW = 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const userLimit = rateLimitStore.get(ip);

  if (!userLimit || now > userLimit.resetTime) {
    rateLimitStore.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (userLimit.count >= RATE_LIMIT_MAX) return false;
  userLimit.count++;
  return true;
}

type Role = 'user' | 'assistant' | 'system';

interface ChatMessage {
  role: Role;
  content: string;
}

export async function POST(request: NextRequest) {
  const start = Date.now();
  const requestId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  logApiRequest('POST', '/api/chat-streaming', requestId);

  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0] ||
      request.headers.get('x-real-ip') ||
      'unknown';

    if (!checkRateLimit(ip)) {
      logApiResponse('POST', '/api/chat-streaming', 429, Date.now() - start, requestId);
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait a bit and try again.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const messages = (body?.messages as ChatMessage[] | undefined) ?? [];

    if (!Array.isArray(messages) || messages.length === 0) {
      logApiResponse('POST', '/api/chat-streaming', 400, Date.now() - start, requestId);
      return NextResponse.json(
        { error: 'Request must include a non-empty messages array.' },
        { status: 400 }
      );
    }

    console.log(`[CHAT API] Starting stream for ${messages.length} messages`, requestId);

    const stream = await cohere.chatStream({
      model: 'command-a-03-2025',
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      // Add streaming-specific parameters
      stream: true,
      temperature: 0.3,
      max_tokens: 1000,
    });

    // Create SSE stream
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    // Helper to send SSE lines
    const sendSSE = async (data: string, event?: string) => {
      const line = event ? `event: ${event}\ndata: ${data}\n\n` : `data: ${data}\n\n`;
      await writer.write(encoder.encode(line));
    };

    // Heartbeat to keep connections alive behind proxies
    const heartbeat = setInterval(async () => {
      try {
        await writer.write(encoder.encode(`: ping\n\n`));
      } catch {
        // Ignore
      }
    }, 15000);

    // Handle client abort (Stop)
    const onAbort = async () => {
      console.log('[CHAT API] Request aborted');
      clearInterval(heartbeat);
      try {
        await writer.close();
      } catch {}
      logApiResponse('POST', '/api/chat-streaming', 499, Date.now() - start, requestId);
    };

    if (request.signal.aborted) {
      await onAbort();
      return new Response('Request aborted', { status: 499 });
    } else {
      request.signal.addEventListener('abort', onAbort, { once: true });
    }

    (async () => {
      try {
        console.log('[CHAT API] Starting to iterate over stream events');
        let eventCount = 0;

        for await (const event of stream) {
          eventCount++;
          console.log(`[CHAT API] Event ${eventCount}:`, {
            type: event.type,
            hasText: 'text' in event,
            hasDelta: 'delta' in event,
            eventKeys: Object.keys(event)
          });

          if (event.type === 'content-delta') {
            // Handle Cohere v2 streaming content deltas
            console.log('[CHAT API] Content delta event:', event);
            let chunk = '';

            // Try multiple possible content structures based on Cohere V2 API
            const eventData = event as any;
            if (eventData?.delta?.message?.content?.text) {
              chunk = eventData.delta.message.content.text;
            } else if (eventData?.delta?.text) {
              chunk = eventData.delta.text;
            } else if (eventData?.text) {
              chunk = eventData.text;
            } else if (eventData?.delta && typeof eventData.delta === 'string') {
              chunk = eventData.delta;
            } else if (eventData?.content?.[0]?.text) {
              chunk = eventData.content[0].text;
            }

            if (chunk && typeof chunk === 'string') {
              await sendSSE(chunk);
              console.log('[CHAT API] Chunk written to SSE stream:', chunk.substring(0, 50) + '...');
            } else {
              console.log('[CHAT API] No text content found in content-delta event');
            }
          } else if (event.type === 'message-start') {
            console.log('[CHAT API] Stream started');
            await sendSSE(JSON.stringify({ requestId }), 'start');
          } else if (event.type === 'message-end') {
            console.log('[CHAT API] Stream ended, extracting usage');
            // Extract token usage

            // const tokens = (event as any)?.response?.meta?.tokens;
            // if (tokens) {
            //   usage.inputTokens = tokens.inputTokens ?? usage.inputTokens;
            //   usage.outputTokens = tokens.outputTokens ?? usage.outputTokens;
            //   usage.totalTokens = (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
            // }
            // console.log('[CHAT API] Usage extracted:', usage);

            // Send usage as a separate SSE event and a final sentinel
            // await sendSSE(JSON.stringify(usage), 'usage');
            if (event.delta?.finishReason === 'COMPLETE') {
              await sendSSE(JSON.stringify(event.delta.usage), 'usage')
            }
            await sendSSE('[DONE]');
            break;
          } else {
            console.log(`[CHAT API] Other event type: ${event.type}`);
          }
        }

        console.log('[CHAT API] Stream iteration completed');

      } catch (err) {
        console.error('[CHAT API] Error in stream processing:', err);
        logError(err instanceof Error ? err : new Error(String(err)), 'chat-stream', { requestId });

        // Try to write an error message to the SSE stream
        try {
          await sendSSE('Stream processing failed', 'error');
        } catch {}
      } finally {
        clearInterval(heartbeat);
        try {
          await writer.close();
          console.log('[CHAT API] Writer closed');
        } catch {}
        logApiResponse('POST', '/api/chat-streaming', 200, Date.now() - start, requestId);
      }
    })();

    console.log('[CHAT API] Returning SSE response');

    return new Response(readable, {
      headers: {
        // SSE headers expected by most streaming clients
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    console.error('[CHAT API] Error in main try block:', error);
    const err = error instanceof Error ? error : new Error(String(error));
    logError(err, 'chat-api', { requestId });
    logApiResponse('POST', '/api/chat-streaming', 500, Date.now() - start, requestId);
    return NextResponse.json(
      {
        error: 'Chat failed',
        details: err.message ?? 'Unknown error',
        requestId,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'chat',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
