'use client';

import React, { useState, useCallback, useRef } from 'react';
import { Search, Sparkles, ExternalLink, Loader2 } from 'lucide-react';
import SearchInput from '@/components/search/SearchInput';
import SearchResults from '@/components/search/SearchResults';
import LoadingState from '@/components/search/LoadingState';
import { log, logError, logUserAction, logPerformance } from '@/lib/logger';
import {ThemeToggle} from "@/components/theme-toggle";
import Image from "next/image";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {GithubLogoIcon} from "@phosphor-icons/react";
import ChatDialog from "@/components/chat/ChatDialog";
import ChatStreamingDialog from "@/components/chat-streaming/ChatStreamingDialog";

// Types that match the extended exa-js interfaces from our API
interface ExtendedSubpage {
  url: string;
  title: string;
  text: string;
  summary?: string;
}

interface ExtendedSearchResult {
  title: string | null;
  url: string;
  id: string;
  publishedDate?: string;
  author?: string;
  score?: number;
  image?: string;
  favicon?: string;
  text: string;
  links?: string[];
  images?: string[];
  subpages?: ExtendedSubpage[];
  summary?: string;
}

interface ExtendedSearchResponse {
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
  query: string;
  totalResults: number;
  processingTime: number;
  searchTime: number;
  aiAnswer?: string;
}

type SearchState = 'idle' | 'loading' | 'success' | 'error';
type AIAnswerState = 'idle' | 'loading' | 'success' | 'error';

export default function Home() {
  const [searchState, setSearchState] = useState<SearchState>('idle');
  const [aiAnswerState, setAIAnswerState] = useState<AIAnswerState>('idle');
  const [searchResults, setSearchResults] = useState<ExtendedSearchResponse | null>(null);
  const [aiAnswer, setAIAnswer] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [aiError, setAIError] = useState<string>('');
  const [currentQuery, setCurrentQuery] = useState<string>('');
  const requestIdRef = useRef(0);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const performSearch = useCallback(async (query: string) => {
    const searchStartTime = Date.now();

    // Log user search action
    logUserAction('search-initiated', { query, timestamp: new Date().toISOString() });

    // Reset states
    setSearchState('loading');
    setAIAnswerState('loading');
    setCurrentQuery(query);
    setError('');
    setAIError('');
    setSearchResults(null);
    setAIAnswer('');

    // Bump request id to invalidate older responses
    const localRequestId = ++requestIdRef.current;

    log.info('Starting concurrent search and AI answer generation', { query });

    // Create both promises simultaneously
    const searchPromise = fetch('/api/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    }).then(response => response.json().then(data => ({ response, data })));

    // Start AI answer immediately with query only - using concurrent endpoint
    const aiAnswerPromise = fetch('/api/ai-answer-concurrent', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    }).then(response => response.json().then(data => ({ response, data })));

    // Handle both promises concurrently using Promise.allSettled
    /*Promise.allSettled([searchPromise, aiAnswerPromise]).then(([searchResult, aiResult]) => {
      // Handle search results
      if (searchResult.status === 'fulfilled') {
        const { response: searchResponse, data: searchData } = searchResult.value;

        if (searchResponse.ok && searchData) {
          setSearchResults(searchData);
          setSearchState('success');

          const searchDuration = Date.now() - searchStartTime;
          logPerformance('client-search-complete', searchDuration, {
            query,
            totalResults: searchData.totalResults,
            serverProcessingTime: searchData.processingTime,
          });

          log.info('Search completed successfully', {
            query,
            totalResults: searchData.totalResults,
            clientDuration: searchDuration,
            serverDuration: searchData.processingTime,
          });
        } else {
          const errorMessage = searchData?.error || searchData?.details || 'Search failed';
          setError(errorMessage);
          setSearchState('error');

          logError(
            new Error(errorMessage),
            'client-search',
            {
              query,
              duration: Date.now() - searchStartTime,
              timestamp: new Date().toISOString(),
            }
          );
        }
      } else {
        const errorMessage = searchResult.reason?.message || 'Search request failed';
        setError(errorMessage);
        setSearchState('error');

        logError(
          searchResult.reason instanceof Error ? searchResult.reason : new Error(errorMessage),
          'client-search',
          {
            query,
            duration: Date.now() - searchStartTime,
            timestamp: new Date().toISOString(),
          }
        );
      }

      // Handle AI answer results
      if (aiResult.status === 'fulfilled') {
        const { response: aiResponse, data: aiData } = aiResult.value;

        if (aiResponse.ok && aiData) {
          setAIAnswer(aiData.aiAnswer);
          setAIAnswerState('success');

          log.info('AI answer generated successfully', {
            query,
            answerLength: aiData.aiAnswer.length,
            processingTime: aiData.processingTime,
            answerType: aiData.answerType || 'initial',
          });
        } else {
          const aiErrorMessage = aiData?.error || aiData?.details || 'AI answer generation failed';
          setAIError(aiErrorMessage);
          setAIAnswerState('error');

          logError(
            new Error(aiErrorMessage),
            'client-ai-answer',
            {
              query,
              timestamp: new Date().toISOString(),
            }
          );
        }
      } else {
        const aiErrorMessage = aiResult.reason?.message || 'AI answer request failed';
        setAIError(aiErrorMessage);
        setAIAnswerState('error');

        logError(
          aiResult.reason instanceof Error ? aiResult.reason : new Error(aiErrorMessage),
          'client-ai-answer',
          {
            query,
            timestamp: new Date().toISOString(),
          }
        );
      }
    });*/

    // Handle search independently
    searchPromise
      .then(({ response: searchResponse, data: searchData }) => {
        if (localRequestId !== requestIdRef.current) return; // stale response
        if (searchResponse.ok && searchData) {
          setSearchResults(searchData);
          setSearchState('success');

          const searchDuration = Date.now() - searchStartTime;
          logPerformance('client-search-complete', searchDuration, {
            query,
            totalResults: searchData.totalResults,
            serverProcessingTime: searchData.processingTime,
          });

          log.info('Search completed successfully', {
            query,
            totalResults: searchData.totalResults,
            clientDuration: searchDuration,
            serverDuration: searchData.processingTime,
          });
        } else {
          const errorMessage = searchData?.error || searchData?.details || 'Search failed';
          setError(errorMessage);
          setSearchState('error');

          logError(
            new Error(errorMessage),
            'client-search',
            {
              query,
              duration: Date.now() - searchStartTime,
              timestamp: new Date().toISOString(),
            }
          );
        }
      })
      .catch((err: unknown) => {
        if (localRequestId !== requestIdRef.current) return; // stale response
        const errorMessage = err instanceof Error ? err.message : 'Search request failed';
        setError(errorMessage);
        setSearchState('error');

        logError(
          err instanceof Error ? err : new Error(errorMessage),
          'client-search',
          {
            query,
            duration: Date.now() - searchStartTime,
            timestamp: new Date().toISOString(),
          }
        );
      });

    // Handle AI answer independently
    aiAnswerPromise
      .then(({ response: aiResponse, data: aiData }) => {
        if (localRequestId !== requestIdRef.current) return; // stale response
        if (aiResponse.ok && aiData) {
          setAIAnswer(aiData.aiAnswer);
          setAIAnswerState('success');

          log.info('AI answer generated successfully', {
            query,
            answerLength: aiData.aiAnswer?.length ?? 0,
            processingTime: aiData.processingTime,
            answerType: aiData.answerType || 'initial',
          });
        } else {
          const aiErrorMessage = aiData?.error || aiData?.details || 'AI answer generation failed';
          setAIError(aiErrorMessage);
          setAIAnswerState('error');

          logError(
            new Error(aiErrorMessage),
            'client-ai-answer',
            {
              query,
              timestamp: new Date().toISOString(),
            }
          );
        }
      })
      .catch((err: unknown) => {
        if (localRequestId !== requestIdRef.current) return; // stale response
        const aiErrorMessage = err instanceof Error ? err.message : 'AI answer request failed';
        setAIError(aiErrorMessage);
        setAIAnswerState('error');

        logError(
          err instanceof Error ? err : new Error(aiErrorMessage),
          'client-ai-answer',
          {
            query,
            timestamp: new Date().toISOString(),
          }
        );
      });
  }, []);

  const handleRetry = useCallback(() => {
    if (currentQuery) {
      logUserAction('search-retry', { query: currentQuery, timestamp: new Date().toISOString() });
      performSearch(currentQuery);
    }
  }, [currentQuery, performSearch]);

  const renderContent = () => {
    // If no query yet, show the welcome (idle) view
    if (!currentQuery) {
      return (
        <div className="hidden text-center py-12">
          <div className="mb-8">
            <div className="relative inline-flex items-center justify-center mb-6">
              <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full blur-xl opacity-20"></div>
              <div className="relative w-20 h-20 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                <Search className="h-10 w-10 text-white" />
              </div>
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              AI-Powered Search
            </h1>

            <div className="flex flex-wrap justify-center gap-4 mb-8">
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-secondary/50 px-3 py-1 rounded-full">
                <Search className="h-4 w-4" />
                Real-time search with Exa
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-secondary/50 px-3 py-1 rounded-full">
                <Sparkles className="h-4 w-4" />
                AI summaries with Cohere
              </div>
            </div>
          </div>
        </div>
      );
    }

    // With a query present, render search and AI panels independently
    return (
      <div className="w-full max-w-fit md:max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row-reverse items-start gap-6 w-full">
          {/* AI Answer Panel */}
          <div className="w-full md:w-2/5 mb-6 bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-emerald-950/20 dark:to-blue-950/20 border border-emerald-200/50 dark:border-emerald-800/30 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-3 h-3 bg-gradient-to-r from-emerald-500 to-blue-600 rounded-full animate-pulse"></div>
              <h3 className="text-lg font-semibold text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
                <Sparkles className="h-5 w-5" />
                AI Answer
              </h3>
            </div>

            {aiAnswerState === 'loading' && (
              <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Generating AI answer...</span>
              </div>
            )}

            {aiAnswerState === 'error' && aiError && (
              <div className="text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-950/20 p-3 rounded-lg border border-red-200 dark:border-red-800/30">
                <strong>Error:</strong> {aiError}
              </div>
            )}

            {aiAnswerState === 'success' && aiAnswer && (
              <div className="prose prose-emerald text-sm dark:prose-invert max-w-none text-emerald-800 dark:text-emerald-200 leading-relaxed">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {aiAnswer}
                </ReactMarkdown>
              </div>
            )}
          </div>

          {/* Search Panel */}
          <div className="w-full md:w-3/5">
            {searchState === 'loading' && <LoadingState />}

            {searchState === 'error' && (
              <div className="text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-950/20 p-3 rounded-lg border border-red-200 dark:border-red-800/30">
                <div className="flex items-center justify-between">
                  <div>
                    <strong>Error:</strong> {error}
                  </div>
                  <button onClick={handleRetry} className="text-xs underline">Retry</button>
                </div>
              </div>
            )}

            {searchState === 'success' && searchResults && (
              <SearchResults
                results={searchResults.results}
                query={searchResults.query}
                totalResults={searchResults.totalResults}
                processingTime={searchResults.processingTime}
                searchTime={searchResults.searchTime}
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen bg-background">
      {/* Main content */}
      <main className="w-full h-full overflow-y-auto mx-auto">
        {/* Header */}
        <header className="h-16 bg-background/80 backdrop-blur-sm border-b border-border">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {/*<div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                  <Search className="h-4 w-4 text-white" />
                </div>*/}
                <Image src={'/summary_logo.png'} alt={'Summary logo'} width={32} height={32} className="" />
                <h1 className="text-base md:text-xl font-medium text-foreground">
                  Summary
                </h1>
              </div>

              <div className="flex items-center gap-4">
                <ThemeToggle />
                <a
                  href="https://github.com/your-repo"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <GithubLogoIcon size={24} weight={'duotone'} />
                </a>
              </div>
            </div>
          </div>
        </header>

        <div className="hidden text-center">
          <div className="">
            {/*<div className="relative inline-flex items-center justify-center mb-6">
              <div className="z-30 absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full blur-xl opacity-20"></div>
              <div className="relative w-20 h-20 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                <Search className="h-10 w-10 text-white" />
              </div>
            </div>*/}

            <h1 className="text-3xl sm:text-3xl font-semibold mb-4 bg-gradient-to-r from-green-600 to-green-700 bg-clip-text text-transparent transition-all duration-300 ease-in-out transform">
              Summary
            </h1>

            {/*<p className="text-sm text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
              Search the web and get AI-generated summaries.
              <br/>
              Discover content with intelligent analysis and related page recommendations.
            </p>*/}
          </div>
        </div>

        {/* Search section */}
        <div className="sticky top-0 z-50 w-full bg-background px-2 md:px-0 py-2">
          <SearchInput
            onSearch={performSearch}
            isLoading={searchState === 'loading'}
            onOpenChat={() => setIsChatOpen(true)}
          />
        </div>

        {/* Content area */}
        <div className="transition-all duration-300 px-2 lg:px-4 py-2">
          {renderContent()}
        </div>
      </main>

      {/* Chat Dialog */}
      {isChatOpen && (
        <ChatStreamingDialog onClose={() => setIsChatOpen(false)} />
      )}

      {/* Footer */}
      <footer className="hidden border-t border-border bg-secondary/30">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span>Powered by</span>
              <a
                href="https://exa.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                Exa API
                <ExternalLink className="h-3 w-3" />
              </a>
              <span>&</span>
              <a
                href="https://cohere.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                Cohere AI
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="text-sm text-muted-foreground">
              Built with Next.js App Router & TailwindCSS
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
