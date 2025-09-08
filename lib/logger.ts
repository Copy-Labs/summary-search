// Define log levels
const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Server-side logger setup (only import Winston on server)
let winston: typeof import('winston') | null = null;
let logger: import('winston').Logger | null = null;

// Check if we're on the server
const isServer = typeof window === 'undefined';

// Initialize server-side logger
if (isServer) {
  try {
    // Use dynamic import to avoid bundling Winston for client
    winston = eval('require')('winston');
    eval('require')('winston-daily-rotate-file');

    // Define colors for console output
    const logColors = {
      error: 'red',
      warn: 'yellow',
      info: 'green',
      http: 'magenta',
      debug: 'white',
    };

    winston.addColors(logColors);

    // Custom format for structured logging
    const logFormat = winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
      winston.format.errors({ stack: true }),
      winston.format.json(),
      winston.format.prettyPrint()
    );

    // Console format for development
    const consoleFormat = winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.timestamp({ format: 'HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      winston.format.printf(
        (info) => `${info.timestamp} [${info.level}]: ${info.message}${info.stack ? '\n' + info.stack : ''}`
      )
    );

    // Create transports
    const transports = [
      // Console transport for development
      new winston.transports.Console({
        level: process.env.NODE_ENV === 'production' ? 'warn' : 'debug',
        format: consoleFormat,
      }),

      // File transport for errors
      new winston.transports.DailyRotateFile({
        filename: 'logs/error-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        level: 'error',
        format: logFormat,
        maxFiles: '14d',
        maxSize: '20m',
        zippedArchive: true,
      }),

      // File transport for all logs
      new winston.transports.DailyRotateFile({
        filename: 'logs/combined-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        format: logFormat,
        maxFiles: '14d',
        maxSize: '20m',
        zippedArchive: true,
      }),
    ];

    // Create logger instance
    logger = winston.createLogger({
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
      levels: logLevels,
      transports,
      exitOnError: false,
    });
  } catch (error) {
    // Fallback if Winston fails to initialize
    console.error('Failed to initialize Winston logger:', error);
    logger = null;
  }
}

// Define metadata type
interface LogMeta {
  [key: string]: unknown;
}

// Client-side logger fallback
const clientLogger = {
  error: (message: string, meta?: LogMeta) => {
    console.error(`[ERROR] ${message}`, meta || '');
    // In production, you might want to send client errors to a service
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
      // Send to analytics service or error tracking service
      fetch('/api/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: 'error',
          message,
          meta,
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
          url: window.location.href,
        }),
      }).catch(() => {
        // Silently fail to avoid infinite loops
      });
    }
  },
  warn: (message: string, meta?: LogMeta) => {
    console.warn(`[WARN] ${message}`, meta || '');
  },
  info: (message: string, meta?: LogMeta) => {
    console.info(`[INFO] ${message}`, meta || '');
  },
  debug: (message: string, meta?: LogMeta) => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(`[DEBUG] ${message}`, meta || '');
    }
  },
};

// Export the appropriate logger based on environment
export const log = isServer && logger ? logger : clientLogger;

// Utility functions for common logging patterns
export const logApiRequest = (method: string, url: string, requestId?: string) => {
  log.info('API Request', {
    method,
    url,
    requestId,
    timestamp: new Date().toISOString(),
  });
};

export const logApiResponse = (
  method: string,
  url: string,
  statusCode: number,
  processingTime: number,
  requestId?: string
) => {
  const level = statusCode >= 400 ? 'error' : statusCode >= 300 ? 'warn' : 'info';
  log[level]('API Response', {
    method,
    url,
    statusCode,
    processingTime,
    requestId,
    timestamp: new Date().toISOString(),
  });
};

export const logError = (error: Error, context?: string, meta?: LogMeta) => {
  log.error('Error occurred', {
    message: error.message,
    stack: error.stack,
    context,
    meta,
    timestamp: new Date().toISOString(),
  });
};

export const logPerformance = (operation: string, duration: number, meta?: LogMeta) => {
  log.info('Performance metrics', {
    operation,
    duration,
    meta,
    timestamp: new Date().toISOString(),
  });
};

export const logUserAction = (action: string, meta?: LogMeta) => {
  log.info('User action', {
    action,
    meta,
    timestamp: new Date().toISOString(),
  });
};

// Rate limiting for client-side error logging to prevent spam
let errorCount = 0;
let errorResetTime = Date.now();

export const rateLimitedError = (message: string, meta?: LogMeta) => {
  const now = Date.now();

  // Reset counter every minute
  if (now - errorResetTime > 60000) {
    errorCount = 0;
    errorResetTime = now;
  }

  // Only log if under rate limit
  if (errorCount < 10) {
    errorCount++;
    logError(new Error(message), 'rate-limited', meta);
  }
};

export default log;
