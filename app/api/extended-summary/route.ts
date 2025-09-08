import { NextRequest, NextResponse } from 'next/server';
import { CohereClientV2 } from 'cohere-ai';
import { log, logApiRequest, logApiResponse, logError } from '@/lib/logger';

// Initialize Cohere client
const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY!,
});

// Rate limiting map (use Redis in production)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = parseInt(process.env.EXTENDED_SUMMARY_RATE_LIMIT || '20'); // Lower limit for extended summaries

interface ExtendedSummaryRequest {
  content: string;
  title?: string;
  url?: string;
}

interface ExtendedSummaryResponse {
  extendedSummary: string;
  processingTime: number;
  requestId: string;
}

// Rate limiting function
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const userLimit = rateLimitMap.get(ip);

  if (!userLimit || now > userLimit.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + 60000 }); // Reset every minute
    return true;
  }

  if (userLimit.count >= RATE_LIMIT) {
    return false;
  }

  userLimit.count++;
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
      await new Promise(resolve => setTimeout(resolve, delay * (i + 1)));
    }
  }
  throw new Error('Max retries exceeded');
}

// Generate extended summary using Cohere with more detailed prompt
async function generateExtendedSummary(content: string, title?: string): Promise<string> {
  log.info('Generating extended summary', { title, contentLength: content.length });
  try {
    const prompt = title
      ? `Generate a comprehensive, detailed summary of the following content from "${title}". The summary should be well-structured with:

1. **Main Topic Overview**: A clear explanation of the primary subject matter
2. **Key Points**: Detailed bullet points covering the most important information
3. **Context & Background**: Relevant background information or context
4. **Implications**: What this means or why it matters
5. **Conclusion**: A wrap-up of the main takeaways

Format the response in markdown with proper headers, bullet points, bold text for emphasis, and other formatting where appropriate.

Content to summarize:
${content}`
      : `Generate a comprehensive, detailed summary of the following content. The summary should be well-structured with:

1. **Main Topic Overview**: A clear explanation of the primary subject matter
2. **Key Points**: Detailed bullet points covering the most important information
3. **Context & Background**: Relevant background information or context
4. **Implications**: What this means or why it matters
5. **Conclusion**: A wrap-up of the main takeaways

Format the response in markdown with proper headers, bullet points, bold text for emphasis, and other formatting where appropriate.

Content to summarize:
${content}`;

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
    return 'Extended summary unavailable.';
  } catch (error) {
    logError(
      error instanceof Error ? error : new Error(String(error)),
      'generateExtendedSummary',
      { title, contentLength: content.length }
    );
    return 'Extended summary unavailable due to processing error.';
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const requestId = `ext_sum_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Log incoming request
  logApiRequest('POST', '/api/extended-summary', requestId);

  try {
    // Get client IP for rate limiting
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
              request.headers.get('x-real-ip') ||
              'unknown';

    log.debug('Processing extended summary request', {
      requestId,
      clientIP: ip,
      userAgent: request.headers.get('user-agent'),
    });

    // Check rate limit
    if (!checkRateLimit(ip)) {
      log.warn('Rate limit exceeded for extended summary', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/extended-summary', 429, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Rate limit exceeded for extended summaries. Please try again later.' },
        { status: 429 }
      );
    }

    // Parse request body
    const { content, title, url }: ExtendedSummaryRequest = await request.json();

    // Validate input
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      log.warn('Invalid content parameter', { requestId, clientIP: ip });
      logApiResponse('POST', '/api/extended-summary', 400, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Content parameter is required and must be a non-empty string.' },
        { status: 400 }
      );
    }

    if (content.length > 50000) { // Limit content size for extended summaries
      log.warn('Content too long for extended summary', { requestId, clientIP: ip, contentLength: content.length });
      logApiResponse('POST', '/api/extended-summary', 400, Date.now() - startTime, requestId);
      return NextResponse.json(
        { error: 'Content is too long for extended summary. Maximum length is 50,000 characters.' },
        { status: 400 }
      );
    }

    log.info('Generating extended summary', {
      requestId,
      title,
      url,
      contentLength: content.length
    });

    // Generate extended summary
    const extendedSummary = await generateExtendedSummary(content.trim(), title);

    const processingTime = Date.now() - startTime;

    const response: ExtendedSummaryResponse = {
      extendedSummary,
      processingTime,
      requestId,
    };

    // Log successful response
    logApiResponse('POST', '/api/extended-summary', 200, processingTime, requestId);

    return NextResponse.json(response);

  } catch (error) {
    const errorInstance = error instanceof Error ? error : new Error(String(error));

    logError(errorInstance, 'extended-summary-api', {
      requestId,
      processingTime: Date.now() - startTime,
    });

    // Log error response
    logApiResponse('POST', '/api/extended-summary', 500, Date.now() - startTime, requestId);

    // Return appropriate error response
    const errorMessage = errorInstance.message || 'An unexpected error occurred';

    return NextResponse.json(
      {
        error: 'Extended summary generation failed',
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
    service: 'extended-summary',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
