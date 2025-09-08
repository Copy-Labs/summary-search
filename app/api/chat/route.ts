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
  logApiRequest('POST', '/api/chat', requestId);

  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0] ||
      request.headers.get('x-real-ip') ||
      'unknown';

    if (!checkRateLimit(ip)) {
      logApiResponse('POST', '/api/chat', 429, Date.now() - start, requestId);
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait a bit and try again.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const messages = (body?.messages as ChatMessage[] | undefined) ?? [];

    if (!Array.isArray(messages) || messages.length === 0) {
      logApiResponse('POST', '/api/chat', 400, Date.now() - start, requestId);
      return NextResponse.json(
        { error: 'Request must include a non-empty messages array.' },
        { status: 400 }
      );
    }

    // Map to Cohere format
    // We pass through user/assistant messages; optional: prepend a system prompt
    const cohereMessages = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const response = await cohere.chat({
      model: 'command-a-03-2025',
      messages: cohereMessages,
    });

    const responseContent = response.message?.content;
    let reply = 'I could not generate a response.';
    if (responseContent && responseContent.length > 0) {
      const textItem = responseContent.find((it: any) => it.type === 'text');
      if (textItem && 'text' in textItem) {
        reply = String(textItem.text || '').trim() || reply;
      }
    }

    logApiResponse('POST', '/api/chat', 200, Date.now() - start, requestId);
    return NextResponse.json({ reply, requestId });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logError(err, 'chat-api', { requestId });
    logApiResponse('POST', '/api/chat', 500, Date.now() - start, requestId);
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
