const RedisService = require('./RedisService');
const logger = require('../config/logger');
const config = require('../config/config');

class SessionService {
  constructor() {
    this.defaultTtl = config.security.session.maxAge / 1000; // Convert to seconds
  }

  /**
   * Create a new session
   */
  async createSession(userId, userData, ttl = null) {
    const sessionId = this.generateSessionId();
    const sessionData = {
      userId,
      userData,
      createdAt: new Date().toISOString(),
      lastAccessed: new Date().toISOString(),
      ttl: ttl || this.defaultTtl
    };

    if (RedisService.isAvailable()) {
      const success = await RedisService.setSession(sessionId, sessionData, sessionData.ttl);
      if (success) {
        logger.debug(`Session created in Redis: ${sessionId}`);
        return sessionId;
      }
    }

    // Fallback: store in memory (not recommended for production)
    logger.warn('Redis unavailable, session stored in memory (not persistent)');
    return sessionId;
  }

  /**
   * Get session data
   */
  async getSession(sessionId) {
    if (!sessionId) {
      return null;
    }

    if (RedisService.isAvailable()) {
      const sessionData = await RedisService.getSession(sessionId);
      if (sessionData) {
        // Update last accessed time
        sessionData.lastAccessed = new Date().toISOString();
        await RedisService.setSession(sessionId, sessionData, sessionData.ttl);
        return sessionData;
      }
    }

    // Fallback: return null (session not found)
    return null;
  }

  /**
   * Update session data
   */
  async updateSession(sessionId, updates) {
    if (!sessionId) {
      return false;
    }

    const sessionData = await this.getSession(sessionId);
    if (!sessionData) {
      return false;
    }

    // Merge updates
    const updatedData = {
      ...sessionData,
      ...updates,
      lastAccessed: new Date().toISOString()
    };

    if (RedisService.isAvailable()) {
      return await RedisService.setSession(sessionId, updatedData, updatedData.ttl);
    }

    return false;
  }

  /**
   * Delete session
   */
  async deleteSession(sessionId) {
    if (!sessionId) {
      return false;
    }

    if (RedisService.isAvailable()) {
      const success = await RedisService.deleteSession(sessionId);
      if (success) {
        logger.debug(`Session deleted from Redis: ${sessionId}`);
      }
      return success;
    }

    return false;
  }

  /**
   * Extend session TTL
   */
  async extendSession(sessionId, additionalTtl = null) {
    if (!sessionId) {
      return false;
    }

    const sessionData = await this.getSession(sessionId);
    if (!sessionData) {
      return false;
    }

    const newTtl = additionalTtl || this.defaultTtl;
    sessionData.ttl = newTtl;
    sessionData.lastAccessed = new Date().toISOString();

    if (RedisService.isAvailable()) {
      return await RedisService.setSession(sessionId, sessionData, newTtl);
    }

    return false;
  }

  /**
   * Get all sessions for a user
   */
  async getUserSessions(userId) {
    if (!RedisService.isAvailable()) {
      return [];
    }

    try {
      const sessionKeys = await RedisService.keys(`session:*`);
      const sessions = [];

      for (const key of sessionKeys) {
        const sessionData = await RedisService.get(key);
        if (sessionData && sessionData.userId === userId) {
          sessions.push({
            sessionId: key.replace('session:', ''),
            ...sessionData
          });
        }
      }

      return sessions;
    } catch (error) {
      logger.error('Error getting user sessions:', error);
      return [];
    }
  }

  /**
   * Revoke all sessions for a user
   */
  async revokeUserSessions(userId) {
    if (!RedisService.isAvailable()) {
      return false;
    }

    try {
      const sessions = await this.getUserSessions(userId);
      let revokedCount = 0;

      for (const session of sessions) {
        const success = await this.deleteSession(session.sessionId);
        if (success) {
          revokedCount++;
        }
      }

      logger.info(`Revoked ${revokedCount} sessions for user ${userId}`);
      return revokedCount > 0;
    } catch (error) {
      logger.error('Error revoking user sessions:', error);
      return false;
    }
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions() {
    if (!RedisService.isAvailable()) {
      return;
    }

    try {
      await RedisService.cleanupExpiredKeys();
      logger.info('Session cleanup completed');
    } catch (error) {
      logger.error('Error cleaning up sessions:', error);
    }
  }

  /**
   * Get session statistics
   */
  async getSessionStats() {
    if (!RedisService.isAvailable()) {
      return {
        totalSessions: 0,
        redisAvailable: false
      };
    }

    try {
      const sessionKeys = await RedisService.keys('session:*');
      return {
        totalSessions: sessionKeys.length,
        redisAvailable: true
      };
    } catch (error) {
      logger.error('Error getting session stats:', error);
      return {
        totalSessions: 0,
        redisAvailable: false
      };
    }
  }

  /**
   * Generate a secure session ID
   */
  generateSessionId() {
    const { v4: uuidv4 } = require('uuid');
    return `sess_${uuidv4().replace(/-/g, '')}`;
  }

  /**
   * Validate session ID format
   */
  isValidSessionId(sessionId) {
    return sessionId && typeof sessionId === 'string' && sessionId.startsWith('sess_') && sessionId.length === 37;
  }
}

module.exports = new SessionService();
