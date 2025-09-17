const RedisService = require('./RedisService');
const logger = require('../config/logger');
const config = require('../config/config');
const crypto = require('crypto');

class JobCacheService {
  constructor() {
    this.defaultTtl = 3600; // 1 hour
    this.maxCacheSize = 1000; // Maximum number of cached entries
  }

  /**
   * Generate cache key hash for queries
   */
  _hashQuery(query) {
    return crypto.createHash('md5').update(JSON.stringify(query)).digest('hex');
  }

  /**
   * Cache job configuration (static data - good for caching)
   */
  async cacheJobConfig(jobId, jobConfig, ttl = 1800) { // 30 minutes
    if (!RedisService.isAvailable()) {
      return false;
    }

    const cacheKey = `job_config:${jobId}`;
    const cacheData = {
      jobId,
      config: jobConfig,
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      const success = await RedisService.set(cacheKey, cacheData, ttl);
      if (success) {
        logger.debug(`Job config cached: ${cacheKey}`);
      }
      return success;
    } catch (error) {
      logger.error(`Error caching job config for ${jobId}:`, error);
      return false;
    }
  }

  /**
   * Get cached job configuration
   */
  async getCachedJobConfig(jobId) {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const cacheKey = `job_config:${jobId}`;
      const cachedData = await RedisService.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for job config: ${cacheKey}`);
        return cachedData.config;
      }
      
      return null;
    } catch (error) {
      logger.error(`Error getting cached job config for ${jobId}:`, error);
      return null;
    }
  }

  /**
   * Cache job statistics (expensive to compute - good for caching)
   */
  async cacheJobStats(jobId, stats, ttl = 300) { // 5 minutes
    if (!RedisService.isAvailable()) {
      return false;
    }

    const cacheKey = `job_stats:${jobId}`;
    const cacheData = {
      jobId,
      stats,
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      return await RedisService.set(cacheKey, cacheData, ttl);
    } catch (error) {
      logger.error(`Error caching job stats for ${jobId}:`, error);
      return false;
    }
  }

  /**
   * Get cached job statistics
   */
  async getCachedJobStats(jobId) {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const cacheKey = `job_stats:${jobId}`;
      const cachedData = await RedisService.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for job stats: ${cacheKey}`);
        return cachedData.stats;
      }
      
      return null;
    } catch (error) {
      logger.error(`Error getting cached job stats for ${jobId}:`, error);
      return null;
    }
  }

  /**
   * Cache system statistics (expensive to compute - good for caching)
   */
  async cacheSystemStats(stats, ttl = 60) { // 1 minute
    if (!RedisService.isAvailable()) {
      return false;
    }

    const cacheKey = 'system_stats';
    const cacheData = {
      stats,
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      return await RedisService.set(cacheKey, cacheData, ttl);
    } catch (error) {
      logger.error('Error caching system stats:', error);
      return false;
    }
  }

  /**
   * Get cached system statistics
   */
  async getCachedSystemStats() {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const cachedData = await RedisService.get('system_stats');
      
      if (cachedData) {
        logger.debug('Cache hit for system stats');
        return cachedData.stats;
      }
      
      return null;
    } catch (error) {
      logger.error('Error getting cached system stats:', error);
      return null;
    }
  }

  /**
   * Cache job list queries (expensive database operations - good for caching)
   */
  async cacheJobList(query, results, ttl = 300) { // 5 minutes
    if (!RedisService.isAvailable()) {
      return false;
    }

    const queryHash = this._hashQuery(query);
    const cacheKey = `job_list:${queryHash}`;
    const cacheData = {
      query,
      results,
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      const success = await RedisService.set(cacheKey, cacheData, ttl);
      if (success) {
        logger.debug(`Job list query cached: ${cacheKey}`);
      }
      return success;
    } catch (error) {
      logger.error(`Error caching job list query:`, error);
      return false;
    }
  }

  /**
   * Get cached job list query results
   */
  async getCachedJobList(query) {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const queryHash = this._hashQuery(query);
      const cacheKey = `job_list:${queryHash}`;
      const cachedData = await RedisService.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for job list query: ${cacheKey}`);
        return cachedData.results;
      }
      
      return null;
    } catch (error) {
      logger.error(`Error getting cached job list query:`, error);
      return null;
    }
  }

  /**
   * Cache user data (frequently accessed - good for caching)
   */
  async cacheUserData(userId, userData, ttl = 1800) { // 30 minutes
    if (!RedisService.isAvailable()) {
      return false;
    }

    const cacheKey = `user:${userId}`;
    const cacheData = {
      userId,
      data: userData,
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      const success = await RedisService.set(cacheKey, cacheData, ttl);
      if (success) {
        logger.debug(`User data cached: ${cacheKey}`);
      }
      return success;
    } catch (error) {
      logger.error(`Error caching user data for ${userId}:`, error);
      return false;
    }
  }

  /**
   * Get cached user data
   */
  async getCachedUserData(userId) {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const cacheKey = `user:${userId}`;
      const cachedData = await RedisService.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for user data: ${cacheKey}`);
        return cachedData.data;
      }
      
      return null;
    } catch (error) {
      logger.error(`Error getting cached user data for ${userId}:`, error);
      return null;
    }
  }

  /**
   * Cache job execution summaries (metadata only, not full results)
   */
  async cacheJobExecutionSummary(jobId, executionId, summary, ttl = 300) { // 5 minutes
    if (!RedisService.isAvailable()) {
      return false;
    }

    const cacheKey = `job_summary:${jobId}:${executionId}`;
    const cacheData = {
      jobId,
      executionId,
      summary: {
        status: summary.status,
        duration: summary.duration,
        exitCode: summary.exitCode,
        success: summary.success,
        executedAt: summary.executedAt
      },
      cachedAt: new Date().toISOString(),
      ttl
    };

    try {
      const success = await RedisService.set(cacheKey, cacheData, ttl);
      if (success) {
        logger.debug(`Job execution summary cached: ${cacheKey}`);
      }
      return success;
    } catch (error) {
      logger.error(`Error caching job execution summary for ${jobId}:`, error);
      return false;
    }
  }

  /**
   * Get cached job execution summary
   */
  async getCachedJobExecutionSummary(jobId, executionId) {
    if (!RedisService.isAvailable()) {
      return null;
    }

    try {
      const cacheKey = `job_summary:${jobId}:${executionId}`;
      const cachedData = await RedisService.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for job execution summary: ${cacheKey}`);
        return cachedData.summary;
      }
      
      return null;
    } catch (error) {
      logger.error(`Error getting cached job execution summary for ${jobId}:`, error);
      return null;
    }
  }

  /**
   * Invalidate job-related cache entries
   */
  async invalidateJobCache(jobId, executionId = null) {
    if (!RedisService.isAvailable()) {
      return false;
    }

    try {
      if (executionId) {
        // Invalidate specific execution summary
        const cacheKey = `job_summary:${jobId}:${executionId}`;
        await RedisService.del(cacheKey);
        logger.debug(`Invalidated job execution summary cache: ${cacheKey}`);
      } else {
        // Invalidate all cache entries for the job
        const patterns = [
          `job_config:${jobId}`,
          `job_stats:${jobId}`,
          `job_summary:${jobId}:*`
        ];
        
        for (const pattern of patterns) {
          const keys = await RedisService.keys(pattern);
          for (const key of keys) {
            await RedisService.del(key);
          }
        }
        
        logger.debug(`Invalidated all job caches for job: ${jobId}`);
      }
      return true;
    } catch (error) {
      logger.error(`Error invalidating job cache for ${jobId}:`, error);
      return false;
    }
  }

  /**
   * Invalidate user cache
   */
  async invalidateUserCache(userId) {
    if (!RedisService.isAvailable()) {
      return false;
    }

    try {
      const cacheKey = `user:${userId}`;
      await RedisService.del(cacheKey);
      logger.debug(`Invalidated user cache: ${cacheKey}`);
      return true;
    } catch (error) {
      logger.error(`Error invalidating user cache for ${userId}:`, error);
      return false;
    }
  }

  /**
   * Clean up expired cache entries
   */
  async cleanupExpiredCache() {
    if (!RedisService.isAvailable()) {
      return;
    }

    try {
      // Redis TTL handles expiration automatically, but we can clean up if needed
      logger.debug('Cache cleanup completed (Redis TTL handles expiration)');
    } catch (error) {
      logger.error('Error cleaning up cache:', error);
    }
  }

  /**
   * Get cache statistics
   */
  async getCacheStats() {
    if (!RedisService.isAvailable()) {
      return {
        redisAvailable: false,
        totalCachedConfigs: 0,
        totalCachedStats: 0,
        totalCachedQueries: 0,
        totalCachedUsers: 0
      };
    }

    try {
      const configKeys = await RedisService.keys('job_config:*');
      const statsKeys = await RedisService.keys('job_stats:*');
      const queryKeys = await RedisService.keys('job_list:*');
      const userKeys = await RedisService.keys('user:*');
      const summaryKeys = await RedisService.keys('job_summary:*');

      return {
        redisAvailable: true,
        totalCachedConfigs: configKeys.length,
        totalCachedStats: statsKeys.length,
        totalCachedQueries: queryKeys.length,
        totalCachedUsers: userKeys.length,
        totalCachedSummaries: summaryKeys.length
      };
    } catch (error) {
      logger.error('Error getting cache stats:', error);
      return {
        redisAvailable: false,
        totalCachedConfigs: 0,
        totalCachedStats: 0,
        totalCachedQueries: 0,
        totalCachedUsers: 0
      };
    }
  }

  /**
   * Clear all cache
   */
  async clearAllCache() {
    if (!RedisService.isAvailable()) {
      return false;
    }

    try {
      const patterns = [
        'job_config:*',
        'job_stats:*', 
        'job_list:*',
        'user:*',
        'job_summary:*',
        'system_stats'
      ];
      
      for (const pattern of patterns) {
        const keys = await RedisService.keys(pattern);
        for (const key of keys) {
          await RedisService.del(key);
        }
      }
      
      logger.info('All cache cleared');
      return true;
    } catch (error) {
      logger.error('Error clearing all cache:', error);
      return false;
    }
  }
}

module.exports = new JobCacheService();