import { NextRequest, NextResponse } from 'next/server';
import { CohereClientV2 } from 'cohere-ai';
import { log, logApiRequest, logApiResponse, logError } from '@/lib/logger';

// Initialize Cohere client
const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY,
});

// Rate limiting - simple in-memory store
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX = 10; // requests per minute
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute in milliseconds

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const userLimit = rateLimitStore.get(ip);

  if (!userLimit) {
    rateLimitStore.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (now > userLimit.resetTime) {
    rateLimitStore.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (userLimit.count >= RATE_LIMIT_MAX) {
    return false;
  }

  userLimit.count++;
  return true;
}

interface ConcurrentAIAnswerRequest {
  query: string;
  results?: Array<{
    title?: string | null;
    url: string;
    text: string;
    summary?: string;
  }>;
}

interface ConcurrentAIAnswerResponse {
  aiAnswer: string;
  processingTime: number;
  requestId: string;
  answerType: 'initial' | 'enhanced';
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
    }
  }
  throw new Error('Max retries exceeded');
}

async function generateInitialAIResponse(query: string): Promise<string> {
  log.info('Generating initial AI response based on query only', { query });
  try {
//     const prompt = `Based on the query "${query}", provide a helpful initial response that addresses what this topic is about.
//
// Instructions:
// - Provide a direct, informative response about the topic
// - Use markdown formatting with headers, bullet points, and emphasis where appropriate
// - Include general knowledge about the subject matter
// - Keep the response informative but concise (aim for 200-300 words)
// - Focus on explaining what the topic is and why it might be relevant
// - If it's a question, provide a general answer based on common knowledge
// - Do not mention that this is an initial response or that more details will follow`;

    const prompt = `You are a careful assistant. Provide a grounded, comprehensive answer to the user’s query using only the provided sources.

Requirements:
- Grounding: Base claims on the sources below. If key details aren’t present, say what’s unknown.
- Format: Markdown. Start with a one-sentence TL;DR, then a structured answer with headers and bullet points.
- Length: 200–400 words.
- Attribution policy: Do not include URLs or formal citations; you may say “according to the sources” without listing them.
- Consistency: Resolve conflicts by preferring information repeated across multiple sources; if conflicts remain, acknowledge them.
- Safety: No fabrication. Avoid making time-sensitive claims unless the sources support them.
- Clarification: If the query is ambiguous, state the assumption you’re using in one short sentence.

User query:
"""
${query}
"""

Sources (do not output these verbatim):
"""
{for each source i}
Source {i}:
Title: {title or "Untitled"}
URL: {url}
Content excerpt:
{content/summary, truncated}
---
"""`

    const response = await withRetry(() =>
      cohere.chat({
        model: 'command-a-03-2025',
        messages: [
          {
            role: 'user',
            content: prompt,
          }
        ],
      })
    );

    // Extract text content from the response
    const responseContent = response.message?.content;
    if (responseContent && responseContent.length > 0) {
      const textContent = responseContent.find(item => item.type === 'text');
      if (textContent && 'text' in textContent) {
        return textContent.text.trim();
      }
    }
    return 'AI answer unavailable.';
  } catch (error) {
    logError(
      error instanceof Error ? error : new Error(String(error)),
      'generateInitialAIResponse',
      { query }
    );
    return 'AI answer unavailable due to processing error.';
  }
}

async function generateEnhancedAnswer(query: string, results: ConcurrentAIAnswerRequest['results']): Promise<string> {
  log.info('Generating enhanced AI answer with search results', { query, resultsCount: results?.length || 0 });
  try {
    if (!results || results.length === 0) {
      return await generateInitialAIResponse(query);
    }

    // Aggregate content from search results
    const relevantContent = results
      .filter(result => result.text || result.summary)
      .slice(0, 5) // Limit to top 5 results to avoid token limits
      .map((result, index) => {
        const content = result.summary || result.text || '';
        const title = result.title || 'Untitled';
        const url = result.url;
        return `Source ${index + 1}: ${title}\nURL: ${url}\nContent: ${content.substring(0, 1000)}...\n\n`;
      })
      .join('');

    const prompt = `Based on the search query "${query}" and the following search results, provide a comprehensive, accurate answer that directly addresses the user's question. 

Use the information from these sources to give a well-structured response in markdown format:

${relevantContent}

Instructions:
- Provide a direct, helpful answer to the query
- Use markdown formatting with headers, bullet points, and emphasis where appropriate
- Include key facts and details from the sources
- If the sources don't fully answer the question, acknowledge the limitations
- Keep the response informative but concise (aim for 200-400 words)
- Do not include source citations or URLs in your response`;

    const response = await withRetry(() =>
      cohere.chat({
        model: 'command-a-03-2025',
        messages: [
          {
            role: 'user',
            content: prompt,
          }
        ],
      })
    );

    // Extract text content from the response
    const responseContent = response.message?.content;
    if (responseContent && responseContent.length > 0) {
      const textContent = responseContent.find(item => item.type === 'text');
      if (textContent && 'text' in textContent) {
        return textContent.text.trim();
      }
    }
    return 'AI answer unavailable.';
  } catch (error) {
    logError(
      error instanceof Error ? error : new Error(String(error)),
      'generateEnhancedAnswer',
      { query, resultsCount: results?.length || 0 }
    );
    return 'AI answer unavailable due to processing error.';
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const requestId = `ai_conc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Log incoming request
  logApiRequest('POST', '/api/ai-answer-concurrent', requestId);

  try {
    // Get client IP for rate limiting
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
              request.headers.get('x-real-ip') ||
              'unknown';

    log.debug('Processing concurrent AI answer request', {
      requestId,
      clientIP: ip,
      userAgent: request.headers.get('user-agent'),
    });

    // Check rate limit
    if (!checkRateLimit(ip)) {
      log.warn('Rate limit exceeded for concurrent AI answer', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/ai-answer-concurrent', 429, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Rate limit exceeded for AI answers. Please try again later.' },
        { status: 429 }
      );
    }

    // Parse request body
    const { query, results }: ConcurrentAIAnswerRequest = await request.json();

    // Validate input
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      log.warn('Invalid query parameter', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/ai-answer-concurrent', 400, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Query parameter is required and must be a non-empty string.' },
        { status: 400 }
      );
    }

    log.info('Generating concurrent AI answer', {
      requestId,
      query,
      resultsCount: results?.length || 0,
      hasResults: !!(results && results.length > 0)
    });

    // Generate AI answer - initial if no results, enhanced if results available
    let aiAnswer: string;
    let answerType: 'initial' | 'enhanced';

    if (!results || results.length === 0) {
      aiAnswer = await generateInitialAIResponse(query.trim());
      answerType = 'initial';
    } else {
      aiAnswer = await generateEnhancedAnswer(query.trim(), results);
      answerType = 'enhanced';
    }

    const processingTime = Date.now() - startTime;

    const response: ConcurrentAIAnswerResponse = {
      aiAnswer,
      processingTime,
      requestId,
      answerType,
    };

    // Log successful response
    logApiResponse('POST', '/api/ai-answer-concurrent', 200, processingTime, requestId);

    return NextResponse.json(response);

  } catch (error) {
    const errorInstance = error instanceof Error ? error : new Error(String(error));

    logError(errorInstance, 'ai-answer-concurrent-api', {
      requestId,
      processingTime: Date.now() - startTime,
    });

    // Log error response
    logApiResponse('POST', '/api/ai-answer-concurrent', 500, Date.now() - startTime, requestId);

    // Return appropriate error response
    const errorMessage = errorInstance.message || 'An unexpected error occurred';

    return NextResponse.json(
      {
        error: 'Concurrent AI answer generation failed',
        details: errorMessage,
        timestamp: new Date().toISOString(),
        requestId,
      },
      { status: 500 }
    );
  }
}

// Health check endpoint
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'ai-answer-concurrent',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
