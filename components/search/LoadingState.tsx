'use client';

import React from 'react';
import { Loader2, Search, Sparkles } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
  showSearchAnimation?: boolean;
}

export default function LoadingState({
  message = "Searching and analyzing content...",
  showSearchAnimation = true
}: LoadingStateProps) {
  return (
    <div className="w-full max-w-4xl mx-auto py-12">
      <div className="text-center">
        {/* Main loading animation */}
        <div className="hidden mb-8">
          {showSearchAnimation ? (
            <div className="relative inline-flex items-center justify-center">
              {/* Outer spinning ring */}
              <div className="absolute inset-0 w-16 h-16 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>

              {/* Inner pulsing circle */}
              <div className="relative w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center animate-pulse">
                <Search className="h-6 w-6 text-white" />
              </div>
            </div>
          ) : (
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
          )}
        </div>

        {/* Loading message */}
        <h2 className="hidden text-xl font-semibold text-foreground mb-3">
          {message}
        </h2>

        {/* Loading steps animation */}
        <div className="hidden space-y-3 mb-8">
          <LoadingStep
            icon={<Search className="h-4 w-4" />}
            text="Searching with Exa API"
            delay="0ms"
          />
          <LoadingStep
            icon={<Sparkles className="h-4 w-4" />}
            text="Generating AI summaries with Cohere"
            delay="1000ms"
          />
          <LoadingStep
            icon={<Loader2 className="h-4 w-4 animate-spin" />}
            text="Processing subpages and content"
            delay="2000ms"
          />
        </div>

        <div className={"mb-8"}>
          <LoadingStep
            icon={<Loader2 className="h-4 w-4 animate-spin" />}
            text="Processing Search Results"
            delay="2000ms"
          />
        </div>

        {/* Skeleton loading cards */}
        <div className="space-y-6">
          {[1, 2, 3].map((index) => (
            <SkeletonCard key={index} delay={index * 300} />
          ))}
        </div>
      </div>
    </div>
  );
}

interface LoadingStepProps {
  icon: React.ReactNode;
  text: string;
  delay: string;
}

function LoadingStep({ icon, text, delay }: LoadingStepProps) {
  return (
    <div
      className="flex items-center justify-center gap-3 text-muted-foreground animate-pulse"
      style={{ animationDelay: delay }}
    >
      <div className="text-primary">
        {icon}
      </div>
      <span className="text-sm">{text}</span>
    </div>
  );
}

interface SkeletonCardProps {
  delay: number;
}

function SkeletonCard({ delay }: SkeletonCardProps) {
  return (
    <div
      className="bg-card border border-border rounded-lg p-6 animate-pulse"
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Header skeleton */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1">
          <div className="h-6 bg-secondary rounded-md mb-2 w-3/4"></div>
          <div className="h-4 bg-secondary/70 rounded-md w-1/3"></div>
        </div>
        <div className="w-8 h-8 bg-secondary rounded-full flex-shrink-0"></div>
      </div>

      {/* Summary skeleton */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/20 dark:to-purple-950/20 border border-blue-200/50 dark:border-blue-800/30 rounded-lg p-4 mb-4">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-2 h-2 bg-blue-500/50 rounded-full"></div>
          <div className="h-4 bg-blue-200 dark:bg-blue-800 rounded-md w-20"></div>
        </div>
        <div className="space-y-2">
          <div className="h-4 bg-blue-200 dark:bg-blue-800 rounded-md w-full"></div>
          <div className="h-4 bg-blue-200 dark:bg-blue-800 rounded-md w-4/5"></div>
        </div>
      </div>

      {/* Content skeleton */}
      <div className="space-y-2 mb-4">
        <div className="h-4 bg-secondary/70 rounded-md w-full"></div>
        <div className="h-4 bg-secondary/70 rounded-md w-5/6"></div>
        <div className="h-4 bg-secondary/70 rounded-md w-3/4"></div>
      </div>

      {/* Subpages skeleton */}
      <div className="mt-4">
        <div className="h-4 bg-secondary/70 rounded-md w-32 mb-3"></div>
        <div className="flex gap-4 overflow-hidden">
          {[1, 2, 3].map((index) => (
            <div
              key={index}
              className="flex-shrink-0 w-80 bg-secondary/30 rounded-lg p-4"
            >
              <div className="h-4 bg-secondary rounded-md mb-2 w-3/4"></div>
              <div className="space-y-1 mb-3">
                <div className="h-3 bg-secondary/70 rounded-md w-full"></div>
                <div className="h-3 bg-secondary/70 rounded-md w-4/5"></div>
              </div>
              <div className="h-3 bg-secondary/70 rounded-md w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
