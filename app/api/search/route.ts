import {NextRequest, NextResponse} from 'next/server';
import {Exa} from 'exa-js';
import {CohereClientV2} from 'cohere-ai';
import {log, logApiRequest, logApiResponse, logError, logPerformance} from '@/lib/logger';

// Initialize API clients
const exa = new Exa(process.env.EXA_API_KEY!);
const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY!,
});

// Simple in-memory cache for development (use Redis in production)
const cache = new Map<string, { data: ExtendedSearchResponse; timestamp: number }>();
const CACHE_TTL = parseInt(process.env.CACHE_TTL_SECONDS || '300') * 1000; // 5 minutes default

// Rate limiting map (use Redis in production)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = parseInt(process.env.RATE_LIMIT_REQUESTS_PER_MINUTE || '60');

export interface SearchResponseGeneric {
  extras: {
    links: number
    imageLinks: number
  }
  livecrawl: "fallback"
  numResults: number
  startPublishedDate: string
  subpages: number
  summary: true
  text: true
  type: "fast"
}

// Interfaces that include exa-js SearchResponse fields plus our custom fields
interface ExtendedSubpage {
  url: string;
  title: string;
  text: string;
  summary?: string;
  image?: string;
}

// Combined interface with exa-js SearchResult fields plus our additional fields
interface ExtendedSearchResult {
  // Core exa-js SearchResult fields
  title: string | null;
  url: string;
  id: string;
  publishedDate?: string;
  author?: string;
  score?: number;
  image?: string;
  favicon?: string;
  // Our additional fields
  text: string;
  links?: string[];
  images?: string[];
  subpages?: ExtendedSubpage[];
  summary?: string;
}

// Combined interface with exa-js SearchResponse fields plus our additional fields
interface ExtendedSearchResponse {
  // Core exa-js SearchResponse fields
  results: ExtendedSearchResult[];
  context?: string;
  autopromptString?: string;
  autoDate?: string;
  requestId: string;
  statuses?: Array<{
    id: string;
    status: string;
    source: string;
  }>;
  costDollars?: {
    total: number;
    search?: Record<string, unknown>;
    contents?: Record<string, unknown>;
  };
  // Our additional fields
  query: string;
  totalResults: number;
  processingTime: number;
  searchTime: number;
  aiAnswer?: string;
}

// Rate limiting function
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const userLimit = rateLimitMap.get(ip);

  if (!userLimit || now > userLimit.resetTime) {
    rateLimitMap.set(ip, {count: 1, resetTime: now + 60000}); // Reset every minute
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

// Dynamically determine start published date based on search query
function getDynamicStartDate(query: string): string {
  const currentDate = new Date();
  const queryLower = query.toLowerCase();

  // Time-sensitive keywords and their corresponding time ranges
  if (queryLower.includes('today') || queryLower.includes('this day')) {
    // Today - start from beginning of today
    const today = new Date(currentDate);
    today.setHours(0, 0, 0, 0);
    return today.toISOString();
  }

  if (queryLower.includes('yesterday')) {
    // Yesterday
    const yesterday = new Date(currentDate);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);
    return yesterday.toISOString();
  }

  if (queryLower.includes('this week') || queryLower.includes('past week') || queryLower.includes('last 7 days')) {
    // Past week
    const weekAgo = new Date(currentDate);
    weekAgo.setDate(weekAgo.getDate() - 7);
    return weekAgo.toISOString();
  }

  if (queryLower.includes('this month') || queryLower.includes('past month') || queryLower.includes('last 30 days')) {
    // Past month
    const monthAgo = new Date(currentDate);
    monthAgo.setDate(monthAgo.getDate() - 30);
    return monthAgo.toISOString();
  }

  if (queryLower.includes('this year') || queryLower.includes('past year') || queryLower.includes('last 12 months')) {
    // Past year
    const yearAgo = new Date(currentDate);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    return yearAgo.toISOString();
  }

  if (queryLower.includes('recent') || queryLower.includes('latest') || queryLower.includes('new') ||
    queryLower.includes('current') || queryLower.includes('breaking') || queryLower.includes('fresh')) {
    // Recent content - past 3 months
    const threeMonthsAgo = new Date(currentDate);
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    return threeMonthsAgo.toISOString();
  }

  // Check for specific years mentioned in the query
  const yearMatch = queryLower.match(/\b(20[0-2][0-9])\b/);
  if (yearMatch) {
    const year = parseInt(yearMatch[1]);
    const yearStart = new Date(year, 0, 1);
    return yearStart.toISOString();
  }

  // Check for "last X days/weeks/months/years" patterns
  const lastDaysMatch = queryLower.match(/last\s+(\d+)\s+days?/);
  if (lastDaysMatch) {
    const days = parseInt(lastDaysMatch[1]);
    const daysAgo = new Date(currentDate);
    daysAgo.setDate(daysAgo.getDate() - days);
    return daysAgo.toISOString();
  }

  const lastWeeksMatch = queryLower.match(/last\s+(\d+)\s+weeks?/);
  if (lastWeeksMatch) {
    const weeks = parseInt(lastWeeksMatch[1]);
    const weeksAgo = new Date(currentDate);
    weeksAgo.setDate(weeksAgo.getDate() - (weeks * 7));
    return weeksAgo.toISOString();
  }

  const lastMonthsMatch = queryLower.match(/last\s+(\d+)\s+months?/);
  if (lastMonthsMatch) {
    const months = parseInt(lastMonthsMatch[1]);
    const monthsAgo = new Date(currentDate);
    monthsAgo.setMonth(monthsAgo.getMonth() - months);
    return monthsAgo.toISOString();
  }

  // For news-related queries, default to past 6 months for fresher content
  if (queryLower.includes('news') || queryLower.includes('update') ||
    queryLower.includes('announcement') || queryLower.includes('report')) {
    const sixMonthsAgo = new Date(currentDate);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    return sixMonthsAgo.toISOString();
  }

  // Default fallback - past 2 years for general searches to balance freshness with content availability
  const twoYearsAgo = new Date(currentDate);
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
  return twoYearsAgo.toISOString();
}

// Summarize content using Cohere
async function summarizeContent(content: string, title?: string): Promise<string> {
  log.info('Summarizing content', {title, contentLength: content.length});
  try {
    // const prompt: string = title
    //   ? `Summarize the following content from "${title}" in 2-3 concise sentences:\n\n${content}`
    //   : `Summarize the following content in 2-3 concise sentences:\n\n${content}`;

    const prompt: string = `Generate a concise summary of this text in markdown format with bullet points and appropriate formatting (bold, italic, etc. where relevant):\n\n${content}`

    const response = await withRetry(() =>
      cohere.chat({
        // model: 'command-r-plus',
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
    return 'Summary unavailable.';
  } catch (error) {
    logError(
      error instanceof Error ? error : new Error(String(error)),
      'summarizeContent',
      {title, contentLength: content.length}
    );
    return 'Summary unavailable due to processing error.';
  }
}

// Generate comprehensive AI answer using Cohere v2 chat API
async function generateComprehensiveAnswer(query: string, results: ExtendedSearchResult[]): Promise<string> {
  log.info('Generating comprehensive AI answer', {query, resultsCount: results.length});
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
      {query, resultsCount: results.length}
    );
    return 'AI answer unavailable due to processing error.';
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const _summaryRequestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  let trimmedQuery = '';

  // Log incoming request
  logApiRequest('POST', '/api/search', _summaryRequestId);

  try {
    // Get client IP for rate limiting
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
      request.headers.get('x-real-ip') ||
      'unknown';

    log.debug('Processing search request', {
      _summaryRequestId,
      clientIP: ip,
      userAgent: request.headers.get('user-agent'),
    });

    // Check rate limit
    if (!checkRateLimit(ip)) {
      log.warn('Rate limit exceeded', {_summaryRequestId, clientIP: ip});
      logApiResponse('POST', '/api/search', 429, Date.now() - startTime, _summaryRequestId);
      return NextResponse.json(
        {error: 'Rate limit exceeded. Please try again later.'},
        {status: 429}
      );
    }

    // Parse request body
    const {query} = await request.json();

    // Validate input
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      log.warn('Invalid query parameter', {_summaryRequestId, clientIP: ip, receivedQuery: query});
      logApiResponse('POST', '/api/search', 400, Date.now() - startTime, _summaryRequestId);
      return NextResponse.json(
        {error: 'Query parameter is required and must be a non-empty string.'},
        {status: 400}
      );
    }

    if (query.length > 500) {
      log.warn('Query too long', {_summaryRequestId, clientIP: ip, queryLength: query.length});
      logApiResponse('POST', '/api/search', 400, Date.now() - startTime, _summaryRequestId);
      return NextResponse.json(
        {error: 'Query is too long. Maximum length is 500 characters.'},
        {status: 400}
      );
    }

    trimmedQuery = query.trim();
    const cacheKey = `search:${trimmedQuery}`;

    // Check cache
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      log.info('Cache hit', {_summaryRequestId, query: trimmedQuery, cacheKey});
      logApiResponse('POST', '/api/search', 200, Date.now() - startTime, _summaryRequestId);
      // Ensure cached response includes searchTime (0 for cache hits since no search was performed)
      const cachedResponse = {...cached.data, searchTime: 0};
      return NextResponse.json(cachedResponse);
    }

    log.debug('Cache miss, proceeding with search', {_summaryRequestId, query: trimmedQuery, cacheKey});

    // Search with Exa API
    const dynamicStartDate = getDynamicStartDate(trimmedQuery);
    console.log('Dynamic start date:', dynamicStartDate);
    const exaResponse = await withRetry(() =>
      exa.searchAndContents(trimmedQuery, {
        extras: {
          links: 5,
          imageLinks: 4
        },
        livecrawl: "fallback",
        numResults: 10,
        startPublishedDate: dynamicStartDate,
        subpages: 4,
        // summary: true,
        summary: {
          query: "Return the generated summary in bullet points."
        },
        text: true,
        type: "auto",
        userLocation: "NG"
      })
    );
    // const searchTime = Date.now() - searchStartTime;

    // Process results and use Exa summaries as primary summaries
    const results: ExtendedSearchResult[] = await Promise.all(
      exaResponse.results.map(async (result) => {
        // Use Exa summary as primary summary, fallback to 'No content available' if not present
        const mainSummary = result.summary || 'No content available for summary.';

        // Process subpages if available - use Exa summaries when available, fallback to Cohere
        const subpages = result.subpages ? await Promise.all(
          result.subpages.slice(0, 4).map(async (subpage, index) => {
            // Use Exa summary if available, otherwise fallback to Cohere summarization
            const subpageSummary = subpage.summary
              ? subpage.summary
              : (subpage.text
                ? await summarizeContent(subpage.text, `${result.title || 'Untitled'} - Subpage ${index + 1}`)
                : 'No content available for summary.');

            return {
              url: result.url, // Subpages don't have their own URL, use parent result URL
              title: `${result.title || 'Untitled'} - Subpage ${index + 1}`,
              text: subpage.text || '',
              summary: subpageSummary,
              image: result.image, // Use parent result's image for subpages
            };
          })
        ) : [];

        return {
          // Core exa-js SearchResult fields
          title: result.title,
          url: result.url,
          id: result.id,
          publishedDate: result.publishedDate,
          author: result.author,
          score: result.score,
          image: result.image,
          favicon: result.favicon,
          // Our additional fields
          text: result.text || '',
          links: result.extras?.links?.slice(0, 5) || [],
          images: result.extras?.imageLinks?.slice(0, 4) || [],
          subpages,
          summary: mainSummary,
        };
      })
    );

    const processingTime = Date.now() - startTime;

    const response: ExtendedSearchResponse = {
      // Core exa-js SearchResponse fields
      results,
      context: exaResponse.context,
      autopromptString: exaResponse.autopromptString,
      autoDate: exaResponse.autoDate,
      requestId: exaResponse.requestId,
      statuses: exaResponse.statuses,
      costDollars: exaResponse.costDollars,
      // Our additional fields
      query: trimmedQuery,
      totalResults: results.length,
      processingTime,
      // @ts-expect-error "searchTime exists but is not in type SearchResponseGeneric"
      searchTime: exaResponse.searchTime,
      // aiAnswer is now handled by separate API endpoint
    };

    // Cache the result
    cache.set(cacheKey, {data: response, timestamp: Date.now()});
    log.debug('Response cached successfully', {_summaryRequestId, cacheKey});

    // Log successful response with performance metrics
    logApiResponse('POST', '/api/search', 200, processingTime, _summaryRequestId);
    logPerformance('search-complete', processingTime, {
      _summaryRequestId,
      query: trimmedQuery,
      totalResults: results.length,
      hasCache: false,
    });

    return NextResponse.json(response);

  } catch (error) {
    const errorInstance = error instanceof Error ? error : new Error(String(error));

    logError(errorInstance, 'search-api', {
      _summaryRequestId,
      query: trimmedQuery,
      processingTime: Date.now() - startTime,
    });

    // Log error response
    logApiResponse('POST', '/api/search', 500, Date.now() - startTime, _summaryRequestId);

    // Return appropriate error response
    const errorMessage = errorInstance.message || 'An unexpected error occurred';

    return NextResponse.json(
      {
        error: 'Search failed',
        details: errorMessage,
        timestamp: new Date().toISOString(),
        _summaryRequestId,
      },
      {status: 500}
    );
  }
}

// Health check endpoint
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
