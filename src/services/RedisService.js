const { createClient } = require('redis');

class RedisService {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.isEnabled = false;
    this.connectionAttempts = 0;
    this.maxConnectionAttempts = 3;
  }

  initialize() {
    try {
      const config = require('../config/config');
      this.isEnabled = config.database.redis.enabled;
    } catch (error) {
      console.warn('Config not available, Redis disabled:', error.message);
      this.isEnabled = false;
    }
  }

  async connect() {
    // Initialize config if not already done
    if (this.isEnabled === false && !this.isEnabled) {
      this.initialize();
    }

    if (!this.isEnabled) {
      console.log('Redis is disabled, skipping connection');
      return;
    }

    try {
      const config = require('../config/config');
      this.client = createClient({
        url: config.database.redis.uri,
        ...config.database.redis.options
      });

      // Event handlers
      this.client.on('connect', () => {
        console.log('Redis client connected');
        this.isConnected = true;
        this.connectionAttempts = 0;
      });

      this.client.on('ready', () => {
        console.log('Redis client ready');
      });

      this.client.on('error', (err) => {
        console.error('Redis client error:', err);
        this.isConnected = false;
      });

      this.client.on('end', () => {
        console.warn('Redis client connection ended');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        console.log('Redis client reconnecting...');
        this.connectionAttempts++;
      });

      // Connect to Redis
      await this.client.connect();
      
      // Test the connection
      await this.client.ping();
      console.log('Redis connection established successfully');

    } catch (error) {
      console.error('Failed to connect to Redis:', error);
      this.isConnected = false;
      
      if (this.connectionAttempts < this.maxConnectionAttempts) {
        console.info(`Retrying Redis connection (${this.connectionAttempts + 1}/${this.maxConnectionAttempts})`);
        setTimeout(() => this.connect(), 5000);
      } else {
        console.warn('Max Redis connection attempts reached, continuing without Redis');
      }
    }
  }

  async disconnect() {
    if (this.client && this.isConnected) {
      try {
        await this.client.quit();
        console.info('Redis client disconnected');
      } catch (error) {
        console.error('Error disconnecting Redis client:', error);
      }
    }
    this.isConnected = false;
  }

  // Generic Redis operations with fallbacks
  async set(key, value, ttl = null) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      if (ttl) {
        await this.client.setEx(key, ttl, JSON.stringify(value));
      } else {
        await this.client.set(key, JSON.stringify(value));
      }
      return true;
    } catch (error) {
      console.error(`Redis SET error for key ${key}:`, error);
      return false;
    }
  }

  async get(key) {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      const value = await this.client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error(`Redis GET error for key ${key}:`, error);
      return null;
    }
  }

  async del(key) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      console.error(`Redis DEL error for key ${key}:`, error);
      return false;
    }
  }

  async exists(key) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      console.error(`Redis EXISTS error for key ${key}:`, error);
      return false;
    }
  }

  async incr(key, ttl = null) {
    if (!this.isAvailable()) {
      return 0;
    }

    try {
      const result = await this.client.incr(key);
      if (ttl && result === 1) {
        await this.client.expire(key, ttl);
      }
      return result;
    } catch (error) {
      console.error(`Redis INCR error for key ${key}:`, error);
      return 0;
    }
  }

  async expire(key, ttl) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      await this.client.expire(key, ttl);
      return true;
    } catch (error) {
      console.error(`Redis EXPIRE error for key ${key}:`, error);
      return false;
    }
  }

  async keys(pattern) {
    if (!this.isAvailable()) {
      return [];
    }

    try {
      return await this.client.keys(pattern);
    } catch (error) {
      console.error(`Redis KEYS error for pattern ${pattern}:`, error);
      return [];
    }
  }

  // Session management
  async setSession(sessionId, userData, ttl = 3600) {
    return await this.set(`session:${sessionId}`, userData, ttl);
  }

  async getSession(sessionId) {
    return await this.get(`session:${sessionId}`);
  }

  async deleteSession(sessionId) {
    return await this.del(`session:${sessionId}`);
  }

  // Rate limiting
  async incrementRateLimit(key, window, limit) {
    const current = await this.incr(key, window);
    return {
      count: current,
      remaining: Math.max(0, limit - current),
      resetTime: Date.now() + (window * 1000)
    };
  }

  // Job result caching
  async cacheJobResult(jobId, result, ttl = 3600) {
    return await this.set(`job_result:${jobId}`, result, ttl);
  }

  async getCachedJobResult(jobId) {
    return await this.get(`job_result:${jobId}`);
  }

  async invalidateJobCache(jobId) {
    return await this.del(`job_result:${jobId}`);
  }

  // API key usage tracking
  async trackApiKeyUsage(apiKey, ttl = 86400) {
    const key = `api_key_usage:${apiKey}`;
    const usage = await this.get(key) || { count: 0, lastUsed: null };
    usage.count++;
    usage.lastUsed = new Date().toISOString();
    return await this.set(key, usage, ttl);
  }

  async getApiKeyUsage(apiKey) {
    return await this.get(`api_key_usage:${apiKey}`);
  }

  // System health
  async ping() {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch (error) {
      console.error('Redis PING error:', error);
      return false;
    }
  }

  // Utility methods
  isAvailable() {
    return this.isEnabled && this.isConnected && this.client;
  }

  getConnectionStatus() {
    return {
      enabled: this.isEnabled,
      connected: this.isConnected,
      available: this.isAvailable()
    };
  }

  // Cleanup expired keys (maintenance)
  async cleanupExpiredKeys() {
    if (!this.isAvailable()) {
      return;
    }

    try {
      // Clean up expired sessions
      const sessionKeys = await this.keys('session:*');
      for (const key of sessionKeys) {
        const ttl = await this.client.ttl(key);
        if (ttl === -2) { // Key doesn't exist
          await this.del(key);
        }
      }

      // Clean up expired rate limit keys
      const rateLimitKeys = await this.keys('rate_limit:*');
      for (const key of rateLimitKeys) {
        const ttl = await this.client.ttl(key);
        if (ttl === -2) { // Key doesn't exist
          await this.del(key);
        }
      }

      console.info('Redis cleanup completed');
    } catch (error) {
      console.error('Redis cleanup error:', error);
    }
  }
}

module.exports = new RedisService();
