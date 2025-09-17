const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../config/logger');
const config = require('../config/config');

// JWT Authentication Middleware
const authenticateJWT = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access token required' });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    const decoded = jwt.verify(token, config.getJWTSecret());
    
    // If token has tokenId, verify it's still active
    if (decoded.tokenId) {
      const user = await User.findByTokenId(decoded.tokenId);
      if (!user || !user.isActive) {
        return res.status(401).json({ error: 'Token revoked or user inactive' });
      }
      
      // Update token usage
      user.updateJWTTokenUsage(decoded.tokenId);
      await user.save();
      
      req.user = user;
    } else {
      // Legacy token without tokenId
      const user = await User.findById(decoded.userId).select('-password');
      if (!user || !user.isActive) {
        return res.status(401).json({ error: 'Invalid or inactive user' });
      }
      req.user = user;
    }

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    
    logger.error('JWT authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

// API Key Authentication Middleware
const authenticateApiKey = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'] || req.headers['x-apikey'];
    
    if (!apiKey) {
      return res.status(401).json({ error: 'API key required' });
    }

    const user = await User.findByApiKey(apiKey);
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid API key' });
    }

    // Update API key usage
    user.updateApiKeyUsage(apiKey);
    await user.save();

    req.user = user;
    next();
  } catch (error) {
    logger.error('API key authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

// Basic Authentication Middleware
const authenticateBasic = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Basic ')) {
      return res.status(401).json({ error: 'Basic authentication required' });
    }

    const base64Credentials = authHeader.split(' ')[1];
    const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
    const [username, password] = credentials.split(':');

    if (!username || !password) {
      return res.status(401).json({ error: 'Invalid credentials format' });
    }

    const user = await User.findOne({ 
      $or: [{ username }, { email: username }],
      isActive: true 
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValidPassword = await user.comparePassword(password);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    req.user = user;
    next();
  } catch (error) {
    logger.error('Basic authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

// Combined authentication middleware (tries JWT, then API key, then Basic)
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'] || req.headers['x-apikey'];

    // Try JWT first
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authenticateJWT(req, res, next);
    }

    // Try API key
    if (apiKey) {
      return authenticateApiKey(req, res, next);
    }

    // Try Basic auth
    if (authHeader && authHeader.startsWith('Basic ')) {
      return authenticateBasic(req, res, next);
    }

    return res.status(401).json({ 
      error: 'Authentication required',
      methods: ['Bearer token', 'API key', 'Basic auth']
    });
  } catch (error) {
    logger.error('Authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

// Admin role middleware
const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ error: 'Admin access required' });
  }
};

// Optional authentication (doesn't fail if no auth provided)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'] || req.headers['x-apikey'];

    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authenticateJWT(req, res, next);
    }

    if (apiKey) {
      return authenticateApiKey(req, res, next);
    }

    if (authHeader && authHeader.startsWith('Basic ')) {
      return authenticateBasic(req, res, next);
    }

    // No authentication provided, continue without user
    req.user = null;
    next();
  } catch (error) {
    // If auth fails, continue without user
    req.user = null;
    next();
  }
};

module.exports = {
  authenticate,
  authenticateJWT,
  authenticateApiKey,
  authenticateBasic,
  requireAdmin,
  optionalAuth
};
