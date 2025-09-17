const RedisService = require('../services/RedisService');
const logger = require('../config/logger');
const config = require('../config/config');

/**
 * Redis-based rate limiting middleware
 * Falls back to in-memory rate limiting if Redis is unavailable
 */
class RedisRateLimit {
  constructor(options = {}) {
    this.windowMs = options.windowMs || 15 * 60 * 1000; // 15 minutes
    this.max = options.max || 100;
    this.message = options.message || 'Too many requests from this IP, please try again later.';
    this.skipSuccessfulRequests = options.skipSuccessfulRequests || false;
    this.skipFailedRequests = options.skipFailedRequests || false;
    
    // In-memory fallback storage
    this.memoryStore = new Map();
    this.cleanupInterval = setInterval(() => this.cleanupMemoryStore(), this.windowMs);
  }

  middleware() {
    return async (req, res, next) => {
      const key = this.getKey(req);
      const window = Math.floor(Date.now() / this.windowMs);
      const redisKey = `rate_limit:${key}:${window}`;

      try {
        let rateLimitInfo;

        if (RedisService.isAvailable()) {
          // Use Redis for distributed rate limiting
          rateLimitInfo = await RedisService.incrementRateLimit(redisKey, Math.ceil(this.windowMs / 1000), this.max);
        } else {
          // Fallback to in-memory rate limiting
          rateLimitInfo = this.getMemoryRateLimit(key, window);
        }

        // Set rate limit headers
        res.set({
          'X-RateLimit-Limit': this.max,
          'X-RateLimit-Remaining': rateLimitInfo.remaining,
          'X-RateLimit-Reset': new Date(rateLimitInfo.resetTime).toISOString()
        });

        if (rateLimitInfo.count > this.max) {
          logger.warn(`Rate limit exceeded for ${key}: ${rateLimitInfo.count}/${this.max}`);
          return res.status(429).json({
            error: this.message,
            retryAfter: Math.ceil((rateLimitInfo.resetTime - Date.now()) / 1000)
          });
        }

        // Track request for cleanup
        if (!RedisService.isAvailable()) {
          this.trackMemoryRequest(key, window);
        }

        next();

      } catch (error) {
        logger.error('Rate limiting error:', error);
        // On error, allow the request to proceed
        next();
      }
    };
  }

  getKey(req) {
    // Use IP address as the key
    return req.ip || req.connection.remoteAddress || 'unknown';
  }

  getMemoryRateLimit(key, window) {
    const memoryKey = `${key}:${window}`;
    const current = this.memoryStore.get(memoryKey) || 0;
    const newCount = current + 1;
    
    this.memoryStore.set(memoryKey, newCount);
    
    return {
      count: newCount,
      remaining: Math.max(0, this.max - newCount),
      resetTime: (window + 1) * this.windowMs
    };
  }

  trackMemoryRequest(key, window) {
    const memoryKey = `${key}:${window}`;
    const current = this.memoryStore.get(memoryKey) || 0;
    this.memoryStore.set(memoryKey, current);
  }

  cleanupMemoryStore() {
    const now = Date.now();
    const currentWindow = Math.floor(now / this.windowMs);
    
    for (const [key, value] of this.memoryStore.entries()) {
      const window = parseInt(key.split(':').pop());
      if (window < currentWindow - 1) {
        this.memoryStore.delete(key);
      }
    }
  }

  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}

/**
 * Create rate limiting middleware instances
 */
const createRateLimit = (options) => {
  const rateLimit = new RedisRateLimit(options);
  return rateLimit.middleware();
};

// Pre-configured rate limiters using config values
const generalRateLimit = createRateLimit({
  windowMs: config.rateLimit.general.windowMs,
  max: config.rateLimit.general.max,
  message: 'Too many requests from this IP, please try again later.'
});

const authRateLimit = createRateLimit({
  windowMs: config.rateLimit.auth.windowMs,
  max: config.rateLimit.auth.max,
  message: 'Too many authentication attempts, please try again later.'
});

const jobExecutionRateLimit = createRateLimit({
  windowMs: config.rateLimit.jobExecution.windowMs,
  max: config.rateLimit.jobExecution.max,
  message: 'Too many job execution requests, please try again later.'
});

module.exports = {
  createRateLimit,
  generalRateLimit,
  authRateLimit,
  jobExecutionRateLimit,
  RedisRateLimit
};
