# Logging Implementation

This document describes the comprehensive logging system implemented for the Summary Search application.

## Overview

The application now includes a robust logging system using Winston for server-side logging and a custom client-side logger that integrates with the server-side system. The logging implementation provides:

- **Structured JSON logging** with consistent format
- **Multiple log levels** (error, warn, info, debug)
- **File rotation** with daily rotation and automatic cleanup
- **Client-side error tracking** with server-side storage
- **Performance monitoring** for API operations
- **Request/response logging** for all API endpoints
- **Error boundary** for catching React rendering errors

## Components

### 1. Logger Configuration (`lib/logger.ts`)

The main logging configuration provides:

- **Server-side logging** using Winston with file transports
- **Client-side logging** that sends errors to server in production
- **Utility functions** for common logging patterns
- **Rate limiting** to prevent log spam

#### Log Levels
- `error`: Error conditions that need immediate attention
- `warn`: Warning conditions that should be monitored
- `info`: General information about application flow
- `debug`: Detailed information for debugging (development only)

#### File Outputs
- `logs/error-YYYY-MM-DD.log`: Error-level logs only
- `logs/combined-YYYY-MM-DD.log`: All log levels
- Console output with colors (development mode)

### 2. API Route Logging

#### Search API (`app/api/search/route.ts`)
Enhanced with comprehensive logging:
- **Request logging**: IP, user agent, query parameters
- **Performance monitoring**: Processing time tracking
- **Cache operations**: Cache hits/misses
- **Error handling**: Structured error logging with context
- **Rate limiting**: Logs when limits are exceeded
- **Response logging**: Status codes and timing

#### Logs API (`app/api/logs/route.ts`)
Dedicated endpoint for client-side error reporting:
- Accepts structured log data from client
- Validates and sanitizes input
- Stores client errors on server with context
- Prevents logging infinite loops

### 3. Client-Side Logging

#### Main Page Component (`app/page.tsx`)
Enhanced with:
- **User action tracking**: Search initiation, retries
- **Performance monitoring**: Client-side timing
- **Error handling**: API failures with context
- **Search analytics**: Query patterns and results

#### Error Boundary (`components/ErrorBoundary.tsx`)
- **React error catching**: Catches rendering errors
- **Structured error logging**: Component stack traces
- **User-friendly fallback UI**: Graceful error handling
- **Development debugging**: Error details in dev mode

### 4. Root Layout Integration (`app/layout.tsx`)
- **Global error boundary**: Wraps entire application
- **Consistent error handling**: Catches all React errors

## Usage Examples

### Server-Side Logging
```typescript
import { log, logError, logPerformance } from '@/lib/logger';

// Basic logging
log.info('User action completed', { userId: 123, action: 'search' });
log.warn('API rate limit approaching', { currentRate: 90 });
log.error('Database connection failed', { error: dbError });

// Utility functions
logError(error, 'api-context', { requestId: '123' });
logPerformance('database-query', 150, { queryType: 'search' });
```

### Client-Side Logging
```typescript
import { log, logUserAction } from '@/lib/logger';

// Client-side logging (automatically sent to server in production)
log.error('API request failed', { endpoint: '/api/search' });
logUserAction('button-click', { button: 'search' });
```

## Configuration

### Environment Variables
- `NODE_ENV`: Controls log levels and client-side behavior
- Development: All logs to console + files, verbose client logging
- Production: Warn+ to console, all to files, client errors sent to server

### File Rotation
- **Daily rotation**: New log files created daily
- **Size limit**: 20MB max file size before rotation
- **Retention**: 14 days of log files kept
- **Compression**: Old log files are gzipped

## Log Format

### Server Logs (JSON)
```json
{
  "timestamp": "2025-08-24 08:54:32:123",
  "level": "info",
  "message": "API Request",
  "method": "POST",
  "url": "/api/search",
  "requestId": "req_1724492072123_abc123",
  "clientIP": "192.168.1.100",
  "userAgent": "Mozilla/5.0..."
}
```

### Client Error Logs
```json
{
  "level": "error",
  "message": "Search request failed",
  "meta": {
    "query": "AI research",
    "duration": 5000,
    "timestamp": "2025-08-24T08:54:32.123Z"
  },
  "clientIP": "192.168.1.100",
  "userAgent": "Mozilla/5.0...",
  "clientUrl": "http://localhost:3000/",
  "source": "client"
}
```

## Performance Impact

The logging system is designed to have minimal performance impact:
- **Asynchronous operations**: File I/O doesn't block requests
- **Rate limiting**: Prevents log spam from degrading performance
- **Conditional client logging**: Only sends errors to server in production
- **Efficient JSON serialization**: Winston handles formatting efficiently

## Monitoring and Alerting

Log files can be monitored using:
- **Log aggregation tools**: ELK Stack, Fluentd, etc.
- **Error monitoring**: Sentry, Rollbar integration possible
- **Performance monitoring**: APM tools can consume structured logs
- **Custom alerts**: Based on error rates or specific patterns

## Development

### Adding New Logging
1. Import the logger: `import { log } from '@/lib/logger'`
2. Use appropriate log level: `log.info('message', metadata)`
3. Include relevant context in metadata object
4. Use utility functions for common patterns

### Testing Logs
1. Check console output in development
2. Verify log files in `logs/` directory
3. Test error boundary by throwing test errors
4. Monitor client-side errors in browser network tab

## Security Considerations

- **No sensitive data**: Avoid logging passwords, tokens, or PII
- **Rate limiting**: Prevents log flooding attacks
- **Input validation**: Client log endpoint validates and sanitizes input
- **Access control**: Ensure log files have appropriate permissions

## Future Enhancements

Possible improvements:
- **Log aggregation service**: Send logs to centralized service
- **Real-time monitoring**: Dashboard for log analysis
- **Alerting system**: Automated alerts for error patterns
- **Performance optimization**: Further reduce overhead if needed
- **Log analysis**: Automated pattern detection and reporting
