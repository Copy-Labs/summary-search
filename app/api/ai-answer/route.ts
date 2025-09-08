import { NextRequest, NextResponse } from 'next/server';
import { CohereClientV2 } from 'cohere-ai';
import { log, logApiRequest, logApiResponse, logError } from '@/lib/logger';

// Initialize API client
const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY!,
});

// Types for AI answer generation
interface AIAnswerRequest {
  query: string;
  results: {
    title: string | null;
    url: string;
    text: string;
    summary?: string;
  }[];
}

interface AIAnswerResponse {
  aiAnswer: string;
  processingTime: number;
  requestId: string;
}

// Rate limiting setup
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 60; // 60 requests per minute

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const userRateLimit = rateLimitMap.get(ip);

  if (!userRateLimit || now - userRateLimit.lastReset > RATE_LIMIT_WINDOW) {
    rateLimitMap.set(ip, { count: 1, lastReset: now });
    return true;
  }

  if (userRateLimit.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }

  userRateLimit.count += 1;
  return true;
}

// Retry wrapper for API calls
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

async function generateComprehensiveAnswer(query: string, results: AIAnswerRequest['results']): Promise<string> {
  log.info('Generating comprehensive AI answer', { query, resultsCount: results.length });
  try {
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
      // Find the first text content item
      const textContent = responseContent.find(item => item.type === 'text');
      if (textContent && 'text' in textContent) {
        return textContent.text.trim();
      }
    }
    return 'AI answer unavailable.';
  } catch (error) {
    logError(
      error instanceof Error ? error : new Error(String(error)),
      'generateComprehensiveAnswer',
      { query, resultsCount: results.length }
    );
    return 'AI answer unavailable due to processing error.';
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const requestId = `ai_ans_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Log incoming request
  logApiRequest('POST', '/api/ai-answer', requestId);

  try {
    // Get client IP for rate limiting
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
              request.headers.get('x-real-ip') ||
              'unknown';

    log.debug('Processing AI answer request', {
      requestId,
      clientIP: ip,
      userAgent: request.headers.get('user-agent'),
    });

    // Check rate limit
    if (!checkRateLimit(ip)) {
      log.warn('Rate limit exceeded for AI answer', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/ai-answer', 429, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Rate limit exceeded for AI answers. Please try again later.' },
        { status: 429 }
      );
    }

    // Parse request body
    const { query, results }: AIAnswerRequest = await request.json();

    // Validate input
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      log.warn('Invalid query parameter', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/ai-answer', 400, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Query parameter is required and must be a non-empty string.' },
        { status: 400 }
      );
    }

    if (!results || !Array.isArray(results) || results.length === 0) {
      log.warn('Invalid results parameter', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/ai-answer', 400, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Results parameter is required and must be a non-empty array.' },
        { status: 400 }
      );
    }

    log.info('Generating AI answer', {
      requestId,
      query,
      resultsCount: results.length
    });

    // Generate AI answer
    const aiAnswer = await generateComprehensiveAnswer(query.trim(), results);

    const processingTime = Date.now() - startTime;

    const response: AIAnswerResponse = {
      aiAnswer,
      processingTime,
      requestId,
    };

    // Log successful response
    logApiResponse('POST', '/api/ai-answer', 200, processingTime, requestId);

    return NextResponse.json(response);

  } catch (error) {
    const errorInstance = error instanceof Error ? error : new Error(String(error));

    logError(errorInstance, 'ai-answer-api', {
      requestId,
      processingTime: Date.now() - startTime,
    });

    // Log error response
    logApiResponse('POST', '/api/ai-answer', 500, Date.now() - startTime, requestId);

    // Return appropriate error response
    const errorMessage = errorInstance.message || 'An unexpected error occurred';

    return NextResponse.json(
      {
        error: 'AI answer generation failed',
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
    service: 'ai-answer',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
