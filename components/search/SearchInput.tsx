'use client';

import React, {useRef, useState} from 'react';
import {Search, Loader2} from 'lucide-react';
import {Button} from "@/components/ui/button";
import {Flex, Separator, Strong, Text} from "@radix-ui/themes";
import {cn} from "@/lib/utils";
import {ChatCircleIcon, ImageSquareIcon} from "@phosphor-icons/react";

interface SearchInputProps {
  onSearch: (query: string) => Promise<void>;
  isLoading: boolean;
  placeholder?: string;
  onOpenChat?: () => void;
}

export default function SearchInput({
  onSearch,
  isLoading,
  placeholder = "Search anything...",
  onOpenChat
}: SearchInputProps) {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef(null);
  const maxQueryLength = 500;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() && !isLoading) {
      await onSearch(query.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="w-full max-w-full md:max-w-6xl mx-auto transition-all duration-200">
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative group w-full md:w-4/6">
          {/*<div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg blur opacity-20 group-hover:opacity-30 transition duration-1000 group-hover:duration-200"></div>*/}
          <div className="relative flex flex-col items-start justify-between gap-2 w-full rounded-lg shadow ring ring-border focus-within:ring-2 focus-within:ring-border transition-all duration-200 p-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              disabled={isLoading}
              ref={searchInputRef}
              className="
                w-full
                py-1
                text-sm
                md:text-lg
                bg-transparent
                backdrop-blur-sm
                border-0
                rounded-none
                focus:outline-none
                focus:ring-0
                focus:ring-primary/50
                focus:border-border
                disabled:opacity-50
                disabled:cursor-not-allowed
                transition-all
                duration-200
                placeholder:text-muted-foreground
              "
              maxLength={maxQueryLength}
            />
            <Separator size={'4'} className={"opacity-60"} />
            <div className={"flex flex-row items-center justify-between w-full"}>
              <Flex align={'center'} justify={'center'} gap={'2'}>
                {/* Character counter */}
                {query.trim().length > 0 && <Flex align={'center'} className="text-right" gap={'2'}>
                  <span
                    className={cn(
                      'font-semibold text-sm bg-gray-200 dark:bg-secondary border-border rounded-lg px-2 py-2 tracking-normal',
                      query.length > maxQueryLength ? 'text-destructive' : 'text-foreground'
                    )}>
                      <Strong>{query.length}</Strong> / <Text color={'gray'} size={'1'}>{maxQueryLength}</Text>
                  </span>
                  <Separator orientation={'vertical'} />
                </Flex>}
                {/*<Button className={"size-8 bg-gray-200 rounded-xl"} size={'icon'} variant={"secondary"}><MessageCircle size={12} /></Button>*/}
                {/*<Button className={"size-8 bg-gray-200 rounded-xl"} size={'icon'} variant={"secondary"}><Search size={12} /></Button>*/}

                <Flex justify={{initial: 'start', md: 'start'}} wrap={'wrap'} className="" gap={'2'}>
                  <Button className={'rounded-xl text-foreground'} variant={'secondary'} type={'button'} onClick={() => onOpenChat?.()} aria-label={"Open chat"} title={"Open chat"}>
                    <ChatCircleIcon color={'mediumseagreen'} size={20} weight={'duotone'}/>
                    <Text size={'2'}>Chat</Text>
                  </Button>
                  <Button className={'rounded-xl text-foreground'} variant={'secondary'} type={"button"}>
                    <ImageSquareIcon color={'mediumseagreen'} size={20} weight={'duotone'} />
                    <Text size={'2'}>Images</Text>
                  </Button>
                </Flex>
              </Flex>

              <Button size={'icon'} className="flex items-center pointer-events-none rounded-xl size-8">
                {isLoading ? (
                  <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />
                ) : (
                  <Search className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>
          </div>
        </div>

        {/* Submit button - hidden but functional for Enter key */}
        <button
          type="submit"
          disabled={!query.trim() || isLoading}
          className="sr-only"
        >
          Search
        </button>
      </form>

      <Flex justify={{initial: 'start', md: 'start'}} wrap={'wrap'} className="md:w-4/6" gap={'4'} mt={'4'}>
        <Flex align={'center'} gap={'1'}><ChatCircleIcon color={'mediumseagreen'} size={20} weight={'duotone'}/>
          <Text>Chat</Text>
        </Flex>
        <Flex align={'center'} gap={'1'}><ImageSquareIcon color={'mediumseagreen'} size={20} weight={'duotone'} />
          <Text>Images</Text>
        </Flex>
      </Flex>

      {/* Quick search suggestions (optional) */}
      {!query && !isLoading && (
        <div className="mt-4 flex flex-wrap gap-2 justify-center md:w-4/6">
          {['AI news', 'Climate change', 'Space exploration', 'Technology trends'].map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => {
                setQuery(suggestion)
                // @ts-expect-error "Allow this error"
                searchInputRef.current?.focus()
              }}
              className="
                px-3
                py-1
                text-sm
                bg-secondary/50
                hover:bg-secondary
                rounded-full
                transition-colors
                duration-200
                border
                border-border/30
                hover:border-border
              "
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
