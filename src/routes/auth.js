const express = require('express');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const User = require('../models/User');
const JobCacheService = require('../services/JobCacheService');
const { authenticate, authenticateBasic } = require('../middleware/auth');
const logger = require('../config/logger');
const config = require('../config/config');

const router = express.Router();

// Validation schemas
const registerSchema = Joi.object({
  username: Joi.string().min(3).max(30).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required()
});

const loginSchema = Joi.object({
  username: Joi.string().required(),
  password: Joi.string().required()
});

const apiKeySchema = Joi.object({
  name: Joi.string().min(1).max(50).required(),
  description: Joi.string().max(200).allow('').optional()
});

const jwtTokenSchema = Joi.object({
  description: Joi.string().max(200).allow('').optional()
});

const extendTokenSchema = Joi.object({
  additionalHours: Joi.number().integer().min(1).max(8760).required() // Max 1 year
});

const updateTokenDescriptionSchema = Joi.object({
  description: Joi.string().max(200).allow('').required()
});

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { 
      userId: user._id, 
      username: user.username, 
      role: user.role 
    },
    config.getJWTSecret(),
    { 
      expiresIn: config.auth.jwt.expiresIn,
      issuer: config.auth.jwt.issuer,
      audience: config.auth.jwt.audience
    }
  );
};

// POST /api/auth/register - Register new user
router.post('/register', async (req, res) => {
  try {
    const { error, value } = registerSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { username, email, password } = value;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    // Create new user
    const user = new User({
      username,
      email,
      password,
      role: 'user' // Default role
    });

    await user.save();

    logger.info(`New user registered: ${username}`);

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    logger.error('User registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login - Login user
router.post('/login', async (req, res) => {
  try {
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { username, password } = value;

    // Find user by username or email
    const user = await User.findOne({
      $or: [{ username }, { email: username }]
    });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.isActive) {
      return res.status(401).json({ error: 'Account is deactivated' });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Generate token
    const token = generateToken(user);

    logger.info(`User logged in: ${user.username}`);

    res.json({
      message: 'Login successful',
      token,
      expiresIn: config.auth.jwt.expiresIn,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/token - Generate JWT token (for API key users)
router.post('/token', authenticateBasic, async (req, res) => {
  try {
    const token = generateToken(req.user);
    
    res.json({
      message: 'Token generated successfully',
      token,
      expiresIn: config.auth.jwt.expiresIn
    });
  } catch (error) {
    logger.error('Token generation error:', error);
    res.status(500).json({ error: 'Token generation failed' });
  }
});

// POST /api/auth/api-keys - Generate new API key
router.post('/api-keys', authenticate, async (req, res) => {
  try {
    const { error, value } = apiKeySchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const apiKey = req.user.generateApiKey(value.name, value.description);
    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`API key generated for user: ${req.user.username}`);

    res.status(201).json({
      message: 'API key generated successfully',
      apiKey: {
        name: value.name,
        description: value.description || '',
        key: apiKey,
        createdAt: new Date()
      }
    });
  } catch (error) {
    logger.error('API key generation error:', error);
    res.status(500).json({ error: 'API key generation failed' });
  }
});

// GET /api/auth/api-keys - List user's API keys
router.get('/api-keys', authenticate, async (req, res) => {
  try {
    const apiKeys = req.user.apiKeys.map(key => ({
      name: key.name,
      description: key.description,
      createdAt: key.createdAt,
      lastUsed: key.lastUsed,
      isActive: key.isActive
    }));

    res.json({ apiKeys });
  } catch (error) {
    logger.error('API keys listing error:', error);
    res.status(500).json({ error: 'Failed to list API keys' });
  }
});

// DELETE /api/auth/api-keys/:name - Revoke API key
router.delete('/api-keys/:name', authenticate, async (req, res) => {
  try {
    const keyName = req.params.name;
    const keyIndex = req.user.apiKeys.findIndex(key => key.name === keyName);

    if (keyIndex === -1) {
      return res.status(404).json({ error: 'API key not found' });
    }

    req.user.apiKeys[keyIndex].isActive = false;
    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`API key revoked for user: ${req.user.username}`);

    res.json({ message: 'API key revoked successfully' });
  } catch (error) {
    logger.error('API key revocation error:', error);
    res.status(500).json({ error: 'API key revocation failed' });
  }
});

// GET /api/auth/me - Get current user info
router.get('/me', authenticate, async (req, res) => {
  try {
    // Check cache first
    const cachedUserData = await JobCacheService.getCachedUserData(req.user._id);
    if (cachedUserData) {
      return res.json({ user: cachedUserData });
    }

    const userData = {
      id: req.user._id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      isActive: req.user.isActive,
      lastLogin: req.user.lastLogin,
      createdAt: req.user.createdAt
    };

    // Cache user data
    await JobCacheService.cacheUserData(req.user._id, userData, 1800); // 30 minutes

    res.json({ user: userData });
  } catch (error) {
    logger.error('User info error:', error);
    res.status(500).json({ error: 'Failed to get user info' });
  }
});

// POST /api/auth/refresh - Refresh JWT token
router.post('/refresh', authenticate, async (req, res) => {
  try {
    const token = generateToken(req.user);
    
    res.json({
      message: 'Token refreshed successfully',
      token,
      expiresIn: config.auth.jwt.expiresIn
    });
  } catch (error) {
    logger.error('Token refresh error:', error);
    res.status(500).json({ error: 'Token refresh failed' });
  }
});

// POST /api/auth/logout - Logout user
router.post('/logout', authenticate, async (req, res) => {
  try {
    // In a real implementation, you might want to blacklist the token
    // For now, we'll just return success
    res.json({ message: 'Logout successful' });
  } catch (error) {
    logger.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// POST /api/auth/tokens - Generate new JWT token
router.post('/tokens', authenticate, async (req, res) => {
  try {
    const { error, value } = jwtTokenSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { token, tokenId, expiresAt } = req.user.generateJWTToken(value.description);
    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`JWT token generated for user: ${req.user.username}`);

    res.status(201).json({
      message: 'JWT token generated successfully',
      token,
      tokenInfo: {
        tokenId,
        description: value.description || '',
        expiresAt,
        createdAt: new Date()
      }
    });
  } catch (error) {
    logger.error('JWT token generation error:', error);
    res.status(500).json({ error: 'JWT token generation failed' });
  }
});

// GET /api/auth/tokens - List user's JWT tokens
router.get('/tokens', authenticate, async (req, res) => {
  try {
    // Clean up expired tokens
    req.user.cleanupExpiredTokens();
    await req.user.save();

    const tokens = req.user.jwtTokens.map(token => ({
      tokenId: token.tokenId,
      description: token.description,
      createdAt: token.createdAt,
      lastUsed: token.lastUsed,
      expiresAt: token.expiresAt,
      isActive: token.isActive,
      isExpired: token.expiresAt < new Date()
    }));

    res.json({ tokens });
  } catch (error) {
    logger.error('JWT tokens listing error:', error);
    res.status(500).json({ error: 'Failed to list JWT tokens' });
  }
});

// GET /api/auth/tokens/:tokenId - Get specific JWT token info
router.get('/tokens/:tokenId', authenticate, async (req, res) => {
  try {
    const token = req.user.jwtTokens.find(t => t.tokenId === req.params.tokenId);
    
    if (!token) {
      return res.status(404).json({ error: 'Token not found' });
    }

    res.json({
      tokenId: token.tokenId,
      description: token.description,
      createdAt: token.createdAt,
      lastUsed: token.lastUsed,
      expiresAt: token.expiresAt,
      isActive: token.isActive,
      isExpired: token.expiresAt < new Date()
    });
  } catch (error) {
    logger.error('JWT token info error:', error);
    res.status(500).json({ error: 'Failed to get token info' });
  }
});

// PUT /api/auth/tokens/:tokenId/description - Update token description
router.put('/tokens/:tokenId/description', authenticate, async (req, res) => {
  try {
    const { error, value } = updateTokenDescriptionSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const success = req.user.updateJWTTokenDescription(req.params.tokenId, value.description);
    
    if (!success) {
      return res.status(404).json({ error: 'Token not found or inactive' });
    }

    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`JWT token description updated for user: ${req.user.username}`);

    res.json({ message: 'Token description updated successfully' });
  } catch (error) {
    logger.error('JWT token description update error:', error);
    res.status(500).json({ error: 'Failed to update token description' });
  }
});

// POST /api/auth/tokens/:tokenId/extend - Extend token expiration
router.post('/tokens/:tokenId/extend', authenticate, async (req, res) => {
  try {
    const { error, value } = extendTokenSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const newExpiresAt = req.user.extendJWTToken(req.params.tokenId, value.additionalHours);
    
    if (!newExpiresAt) {
      return res.status(404).json({ error: 'Token not found or inactive' });
    }

    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`JWT token extended for user: ${req.user.username}`);

    res.json({
      message: 'Token expiration extended successfully',
      newExpiresAt
    });
  } catch (error) {
    logger.error('JWT token extension error:', error);
    res.status(500).json({ error: 'Failed to extend token' });
  }
});

// DELETE /api/auth/tokens/:tokenId - Revoke JWT token
router.delete('/tokens/:tokenId', authenticate, async (req, res) => {
  try {
    const success = req.user.revokeJWTToken(req.params.tokenId);
    
    if (!success) {
      return res.status(404).json({ error: 'Token not found' });
    }

    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`JWT token revoked for user: ${req.user.username}`);

    res.json({ message: 'Token revoked successfully' });
  } catch (error) {
    logger.error('JWT token revocation error:', error);
    res.status(500).json({ error: 'Token revocation failed' });
  }
});

// GET /api/auth/tokens/cleanup - Clean up expired tokens
router.post('/tokens/cleanup', authenticate, async (req, res) => {
  try {
    const beforeCount = req.user.jwtTokens.length;
    req.user.cleanupExpiredTokens();
    const afterCount = req.user.jwtTokens.length;
    const cleanedCount = beforeCount - afterCount;

    await req.user.save();

    // Invalidate user cache
    await JobCacheService.invalidateUserCache(req.user._id);

    logger.info(`Cleaned up ${cleanedCount} expired tokens for user: ${req.user.username}`);

    res.json({
      message: 'Token cleanup completed',
      cleanedCount,
      remainingTokens: afterCount
    });
  } catch (error) {
    logger.error('Token cleanup error:', error);
    res.status(500).json({ error: 'Token cleanup failed' });
  }
});

module.exports = router;