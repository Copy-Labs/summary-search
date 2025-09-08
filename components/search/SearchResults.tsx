'use client';

import React, { useState } from 'react';
import {
  ExternalLink,
  Clock,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Calendar
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import { AspectRatio } from '../ui/aspect-ratio';
import remarkGfm from "remark-gfm";
import Markdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {Accordion, AccordionContent, AccordionItem, AccordionTrigger} from "@/components/ui/accordion";

// Types that match the extended exa-js interfaces from our API
interface ExtendedSubpage {
  url: string;
  title: string;
  text: string;
  summary?: string;
  image?: string;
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

interface ExtendedSummaryState {
  [index: number]: {
    isLoading: boolean;
    extendedSummary?: string;
    error?: string;
  };
}

interface CollapsedState {
  [index: number]: boolean;
}

interface SearchResultsProps {
  results: ExtendedSearchResult[];
  query: string;
  totalResults: number;
  processingTime: number;
  searchTime: number;
}

function SubpageCarousel({ subpages }: { subpages: ExtendedSubpage[] }) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  if (!subpages || subpages.length === 0) return null;

  return (
    <div className="mt-4">
      <Accordion type="single" collapsible className=''>
        <AccordionItem value="item-1">
          <AccordionTrigger>
            <h4 className="text-sm font-medium text-muted-foreground flex items-center gap-1">
              <span>Related Pages</span>
              <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full text-xs">
                {subpages.length}
              </span>
            </h4>
          </AccordionTrigger>
          <AccordionContent>
            <div className="relative group">
              {/* Left scroll button */}
              <button
                onClick={() => scroll('left')}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-background/80 backdrop-blur-sm border border-border rounded-full p-2 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg hover:bg-background"
                aria-label="Scroll left"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {/* Right scroll button */}
              <button
                onClick={() => scroll('right')}
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-background/80 backdrop-blur-sm border border-border rounded-full p-2 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg hover:bg-background"
                aria-label="Scroll right"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Scrollable container */}
              <div
                ref={scrollRef}
                className="flex gap-4 overflow-x-auto scrollbar-hide"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {subpages.map((subpage, index) => (
                  <div
                    key={index}
                    className="flex-shrink-0 w-64 bg-secondary/30 border border-border/50 rounded-lg hover:bg-secondary/50 transition-colors"
                  >
                    <a
                      href={subpage.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block group/subpage"
                    >
                      {/* Subpage image as first item */}
                      {/*{subpage.image && (
                  <div className="">
                    <AspectRatio ratio={16 / 9}>
                      <img
                        src={subpage.image}
                        alt={subpage.title}
                        className="w-full h-full object-cover rounded-t-lg"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                        }}
                      />
                    </AspectRatio>
                  </div>
                )}*/}
                      <div className={"p-3"}>
                        <h5
                          className="font-medium text-xs md:text-sm mb-2 line-clamp-2 group-hover/subpage:text-primary transition-colors">
                          {subpage.title}
                        </h5>
                        <div
                          className="summary-list text-xs text-muted-foreground mb-3 line-clamp-8 prose prose-xs max-w-none">
                          {subpage.summary ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]}
                                           rehypePlugins={[rehypeKatex]}>{subpage.summary}</ReactMarkdown>
                          ) : (
                            <p>{subpage.text}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                            {/*{new URL(subpage.url).hostname}*/}
                            {subpage.url}
                          </span>
                          <ExternalLink
                            className="h-3 w-3 text-muted-foreground group-hover/subpage:text-primary transition-colors"
                          />
                        </div>
                      </div>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

function ResultCard({
  result,
  index,
  extendedSummaryState,
  onGenerateExtendedSummary,
  isExtendedSummaryCollapsed,
  onToggleExtendedSummary
}: {
  result: ExtendedSearchResult;
  index: number;
  extendedSummaryState?: {
    isLoading: boolean;
    extendedSummary?: string;
    error?: string;
  };
  onGenerateExtendedSummary: () => void;
  isExtendedSummaryCollapsed: boolean;
  onToggleExtendedSummary: () => void;
}) {
  return (
    <article className="bg-secondary/60 dark:bg-transparent border-0 border-border rounded-lg p-1 dark:p-0 shadow-sm transition-all duration-200">
      <section className={"bg-background dark:bg-transparent shadow-sm rounded-lg p-4 transition-shadow"}>
        {/* Main result header */}
        <div className="flex items-start justify-between gap-4 mb-2">
          <div className="flex-1 min-w-0">
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group block"
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground my-0.5">
                {result.favicon && (
                  <img
                    src={result.favicon}
                    alt=""
                    className="size-5 flex-shrink-0 rounded-sm"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                    }}
                  />
                )}
                <span className="truncate max-w-[300px]">
                  {new URL(result.url).hostname}
                </span>
                <ExternalLink className="h-4 w-4 flex-shrink-0 group-hover:text-primary transition-colors" />
              </div>
              <h6 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2 my-1">
                {result.title}
              </h6>

              {/* Author and published date */}
              {(result.author || result.publishedDate) && (
                <div className="flex items-center gap-3 text-xs text-muted-foreground mb-3">
                  {result.author && (
                    <span className="flex items-center gap-1">
                      <span>By</span>
                      <span className="font-medium">{result.author}</span>
                    </span>
                  )}
                  {result.publishedDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>{new Date(result.publishedDate).toLocaleDateString()}</span>
                    </span>
                  )}
                </div>
              )}
            </a>
          </div>

          {/* Main result image */}
          {result.image ? (
              <div className="w-32">
                <AspectRatio ratio={1 / .5}>
                  <img
                    src={result.image}
                    alt={result.title || 'Result image'}
                    className="w-full h-full object-cover rounded-lg border border-border"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                    }}
                  />
                </AspectRatio>
              </div>
            )
            : <div
              className="flex-shrink-0 bg-secondary text-secondary-foreground w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium">
              {/* Result number */}
              {index + 1}
            </div>
          }
        </div>

        {/* AI-generated summary */}
        {result.summary && (
          <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/20 dark:to-purple-950/20 border border-blue-200/50 dark:border-blue-800/30 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full"></div>
                <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                  AI Summary
                </span>
              </div>
              {/* Extended Summary Button */}
              <button
                onClick={onGenerateExtendedSummary}
                disabled={extendedSummaryState?.isLoading}
                className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/30 rounded-full hover:bg-purple-200 dark:hover:bg-purple-800/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {extendedSummaryState?.isLoading ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    <span>Extended Summary</span>
                  </>
                )}
              </button>
            </div>

            {/* Regular Exa Summary */}
            <div className="summary-list text-sm text-blue-800 dark:text-blue-200 leading-relaxed prose prose-sm max-w-none list-disc">
              <Markdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{result.summary}</Markdown>
            </div>

            {/* Extended Summary */}
            {extendedSummaryState?.extendedSummary && (
              <div className="mt-4 pt-4 border-t border-blue-200/50 dark:border-blue-800/30">
                <Collapsible open={!isExtendedSummaryCollapsed}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3 w-3 text-purple-600" />
                      <span className="text-sm font-medium text-purple-900 dark:text-purple-100">
                        Extended Summary
                      </span>
                    </div>
                    <CollapsibleTrigger asChild>
                      <button
                        onClick={onToggleExtendedSummary}
                        className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/30 rounded-full hover:bg-purple-200 dark:hover:bg-purple-800/40 transition-colors"
                      >
                        {isExtendedSummaryCollapsed ? (
                          <>
                            <ChevronDown className="h-3 w-3" />
                            <span>Show</span>
                          </>
                        ) : (
                          <>
                            <ChevronUp className="h-3 w-3" />
                            <span>Hide</span>
                          </>
                        )}
                      </button>
                    </CollapsibleTrigger>
                  </div>
                  <CollapsibleContent>
                    <div className="summary-list text-sm text-purple-800 dark:text-purple-200 leading-relaxed prose prose-sm max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{extendedSummaryState.extendedSummary}</ReactMarkdown>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            )}

            {/* Error Message */}
            {extendedSummaryState?.error && (
              <div className="mt-3 p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/30 rounded text-sm text-red-700 dark:text-red-300">
                {extendedSummaryState.error}
              </div>
            )}
          </div>
        )}

        {/* Additional images gallery */}
        {/*{result.images && result.images.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-1">
              <span>Related Images</span>
              <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full text-xs">
                {result.images.length}
              </span>
            </h4>
            <div className="flex flex-row items-center gap-0.5">
              {result.images.map((imageUrl, imageIndex) => (
                <div key={imageIndex} className="relative size-12 group">
                  <AspectRatio ratio={1} className={"p-2 bg-border/80 rounded-2xl transition-colors duration-200 cursor-pointer"}>
                    <img
                      src={imageUrl}
                      alt={`Related image ${imageIndex + 1}`}
                      className="w-full h-full object-contain rounded-2xl hover:shadow-md transition-shadow cursor-pointer"
                      onClick={() => window.open(imageUrl, '_blank')}
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-xl flex items-center justify-center">
                      <ExternalLink className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </AspectRatio>
                </div>
              ))}
            </div>
          </div>
        )}*/}

        {/* Original text snippet */}
        {/*{result.text && (
          <div className="mb-4 bg-green-200">
            <p className="text-foreground/80 text-sm leading-relaxed line-clamp-3">
              {result.text}
            </p>
          </div>
        )}*/}

        {/* Links section */}
        {/*{result.links && result.links.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-medium text-muted-foreground mb-2">Related Links / Key Points</h4>
            <div className="space-y-1">
              {result.links.slice(0, 3).map((link, linkIndex) => (
                <div key={linkIndex} className="flex items-start gap-2">
                  <div className="w-1 h-1 bg-primary rounded-full mt-2 flex-shrink-0"></div>
                  <p className="text-sm text-foreground/70 line-clamp-2">{link}</p>
                </div>
              ))}
            </div>
          </div>
        )}*/}

        {/* Subpages carousel */}
        {result.subpages && result.subpages.length > 0 && (
          <SubpageCarousel subpages={result.subpages} />
        )}
      </section>
    </article>
  );
}

export default function SearchResults({
  results,
  query,
  totalResults,
  processingTime,
  searchTime
}: SearchResultsProps) {
  const [extendedSummaries, setExtendedSummaries] = useState<ExtendedSummaryState>({});
  const [collapsedExtendedSummaries, setCollapsedExtendedSummaries] = useState<CollapsedState>({});

  // Function to toggle extended summary collapse state
  const toggleExtendedSummaryCollapse = (index: number) => {
    setCollapsedExtendedSummaries(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  // Function to call extended summary API
  const generateExtendedSummary = async (index: number, result: ExtendedSearchResult) => {
    if (!result.text) {
      setExtendedSummaries(prev => ({
        ...prev,
        [index]: {
          isLoading: false,
          error: 'No content available for extended summary'
        }
      }));
      return;
    }

    // Set loading state
    setExtendedSummaries(prev => ({
      ...prev,
      [index]: {
        isLoading: true,
        extendedSummary: prev[index]?.extendedSummary,
        error: undefined
      }
    }));

    try {
      const response = await fetch('/api/extended-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: result.text,
          title: result.title,
          url: result.url
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      setExtendedSummaries(prev => ({
        ...prev,
        [index]: {
          isLoading: false,
          extendedSummary: data.extendedSummary,
          error: undefined
        }
      }));
    } catch (error) {
      console.error('Failed to generate extended summary:', error);
      setExtendedSummaries(prev => ({
        ...prev,
        [index]: {
          isLoading: false,
          extendedSummary: prev[index]?.extendedSummary,
          error: 'Failed to generate extended summary. Please try again.'
        }
      }));
    }
  };

  if (!results || results.length === 0) {
    return null;
  }

  return (
    <div className="w-full max-w-fit md:max-w-6xl mx-auto">
      {/* Results header */}
      <div className="mt-4 mb-2 px-1 pb-2">
        <h2 className="text-xs md:text-base text-foreground mb-0.5 transition-all">
          Search Results for <span className={"font-semibold"}>{query}</span>
        </h2>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>{totalResults} result{totalResults !== 1 ? 's' : ''}</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Search: {(searchTime / 1000).toFixed(2)}s
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Total: {(processingTime / 1000).toFixed(2)}s
          </span>
        </div>
      </div>

      <div className="w-full space-y-2">
        {results.map((result, index) => (
          <ResultCard
            key={`${result.url}-${index}`}
            result={result}
            index={index}
            extendedSummaryState={extendedSummaries[index]}
            onGenerateExtendedSummary={() => generateExtendedSummary(index, result)}
            isExtendedSummaryCollapsed={collapsedExtendedSummaries[index] || false}
            onToggleExtendedSummary={() => toggleExtendedSummaryCollapse(index)}
          />
        ))}
      </div>
    </div>
  );
}
