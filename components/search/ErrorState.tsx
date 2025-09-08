'use client';

import React from 'react';
import { AlertCircle, RefreshCw, Wifi, Clock, Server } from 'lucide-react';

interface ErrorStateProps {
  error: string;
  onRetry?: () => void;
  query?: string;
  showRetryButton?: boolean;
}

type ErrorType = 'network' | 'rate-limit' | 'server' | 'validation' | 'generic';

function getErrorType(error: string): ErrorType {
  const lowerError = error.toLowerCase();

  if (lowerError.includes('rate limit') || lowerError.includes('429')) {
    return 'rate-limit';
  }
  if (lowerError.includes('network') || lowerError.includes('fetch')) {
    return 'network';
  }
  if (lowerError.includes('500') || lowerError.includes('internal server')) {
    return 'server';
  }
  if (lowerError.includes('validation') || lowerError.includes('400')) {
    return 'validation';
  }
  return 'generic';
}

function getErrorIcon(type: ErrorType) {
  switch (type) {
    case 'network':
      return <Wifi className="h-12 w-12 text-red-500" />;
    case 'rate-limit':
      return <Clock className="h-12 w-12 text-orange-500" />;
    case 'server':
      return <Server className="h-12 w-12 text-red-500" />;
    default:
      return <AlertCircle className="h-12 w-12 text-red-500" />;
  }
}

function getErrorMessage(type: ErrorType, originalError: string) {
  switch (type) {
    case 'network':
      return {
        title: 'Connection Problem',
        description: 'Unable to connect to the search service. Please check your internet connection and try again.',
        suggestion: 'Check your network connection or try again in a few moments.'
      };
    case 'rate-limit':
      return {
        title: 'Too Many Requests',
        description: 'You have exceeded the search rate limit. Please wait a moment before searching again.',
        suggestion: 'Wait a minute and try your search again.'
      };
    case 'server':
      return {
        title: 'Service Temporarily Unavailable',
        description: 'Our search service is experiencing technical difficulties. Please try again in a few minutes.',
        suggestion: 'Try again in a few minutes or contact support if the problem persists.'
      };
    case 'validation':
      return {
        title: 'Invalid Search Query',
        description: 'There was a problem with your search query. Please check your input and try again.',
        suggestion: 'Make sure your search query is not empty and under 500 characters.'
      };
    default:
      return {
        title: 'Search Failed',
        description: originalError || 'An unexpected error occurred while searching. Please try again.',
        suggestion: 'Try refreshing the page or searching with different terms.'
      };
  }
}

export default function ErrorState({
  error,
  onRetry,
  query,
  showRetryButton = true
}: ErrorStateProps) {
  const errorType = getErrorType(error);
  const errorInfo = getErrorMessage(errorType, error);

  return (
    <div className="w-full max-w-4xl mx-auto py-12">
      <div className="text-center">
        {/* Error icon */}
        <div className="mb-6 flex justify-center">
          <div className="relative">
            <div className="absolute inset-0 bg-red-100 dark:bg-red-950/20 rounded-full blur-xl opacity-60"></div>
            <div className="relative bg-background border border-border rounded-full p-4">
              {getErrorIcon(errorType)}
            </div>
          </div>
        </div>

        {/* Error title */}
        <h2 className="text-2xl font-semibold text-foreground mb-3">
          {errorInfo.title}
        </h2>

        {/* Error description */}
        <p className="text-muted-foreground mb-2 max-w-md mx-auto leading-relaxed">
          {errorInfo.description}
        </p>

        {/* Query context */}
        {query && (
          <div className="mb-6 p-3 bg-secondary/50 rounded-lg max-w-sm mx-auto">
            <p className="text-sm text-muted-foreground mb-1">Failed query:</p>
            <p className="text-sm font-mono text-foreground">&ldquo;{query}&rdquo;</p>
          </div>
        )}

        {/* Error suggestion */}
        <p className="text-sm text-muted-foreground/80 mb-8 max-w-sm mx-auto">
          {errorInfo.suggestion}
        </p>

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-sm mx-auto">
          {showRetryButton && onRetry && (
            <button
              onClick={onRetry}
              className="
                inline-flex
                items-center
                justify-center
                gap-2
                px-4
                py-2
                bg-primary
                text-primary-foreground
                rounded-lg
                font-medium
                hover:bg-primary/90
                transition-colors
                focus:outline-none
                focus:ring-2
                focus:ring-primary/50
              "
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </button>
          )}

          <button
            onClick={() => window.location.reload()}
            className="
              inline-flex
              items-center
              justify-center
              gap-2
              px-4
              py-2
              bg-secondary
              text-secondary-foreground
              rounded-lg
              font-medium
              hover:bg-secondary/80
              transition-colors
              focus:outline-none
              focus:ring-2
              focus:ring-primary/50
            "
          >
            Refresh Page
          </button>
        </div>

        {/* Technical details (collapsible) */}
        <details className="mt-8 max-w-md mx-auto">
          <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground transition-colors">
            Technical Details
          </summary>
          <div className="mt-3 p-3 bg-secondary/30 rounded-lg text-left">
            <p className="text-xs font-mono text-muted-foreground break-all">
              {error}
            </p>
            <p className="text-xs text-muted-foreground mt-2">
              Error Type: {errorType}
            </p>
            <p className="text-xs text-muted-foreground">
              Timestamp: {new Date().toISOString()}
            </p>
          </div>
        </details>

        {/* Help text */}
        <div className="mt-8 text-center">
          <p className="text-xs text-muted-foreground">
            If this error persists, please try using different search terms or check back later.
          </p>
        </div>
      </div>
    </div>
  );
}
