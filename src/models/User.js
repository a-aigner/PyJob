const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  role: {
    type: String,
    enum: ['admin', 'user'],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  apiKeys: [{
    name: {
      type: String,
      required: true
    },
    key: {
      type: String,
      required: true
    },
    description: {
      type: String,
      default: ''
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    lastUsed: {
      type: Date
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  jwtTokens: [{
    tokenId: {
      type: String,
      required: true,
      unique: true
    },
    description: {
      type: String,
      default: ''
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    lastUsed: {
      type: Date
    },
    expiresAt: {
      type: Date,
      required: true
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Update the updatedAt field before saving
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Generate API key method
userSchema.methods.generateApiKey = function(name, description = '') {
  const { v4: uuidv4 } = require('uuid');
  const key = `pyjob_${uuidv4().replace(/-/g, '')}`;
  
  this.apiKeys.push({
    name,
    description,
    key,
    createdAt: new Date()
  });
  
  return key;
};

// Find user by API key
userSchema.statics.findByApiKey = function(apiKey) {
  return this.findOne({
    'apiKeys.key': apiKey,
    'apiKeys.isActive': true,
    isActive: true
  });
};

// Update API key last used
userSchema.methods.updateApiKeyUsage = function(apiKey) {
  const keyObj = this.apiKeys.find(k => k.key === apiKey);
  if (keyObj) {
    keyObj.lastUsed = new Date();
  }
};

// Generate JWT token method
userSchema.methods.generateJWTToken = function(description = '') {
  const { v4: uuidv4 } = require('uuid');
  const config = require('../config/config');
  const jwt = require('jsonwebtoken');
  
  const tokenId = uuidv4();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
  
  const token = jwt.sign(
    { 
      userId: this._id, 
      username: this.username, 
      role: this.role,
      tokenId: tokenId
    },
    config.getJWTSecret(),
    { 
      expiresIn: config.auth.jwt.expiresIn,
      issuer: config.auth.jwt.issuer,
      audience: config.auth.jwt.audience
    }
  );
  
  this.jwtTokens.push({
    tokenId,
    description,
    expiresAt,
    createdAt: new Date()
  });
  
  return { token, tokenId, expiresAt };
};

// Find user by JWT token ID
userSchema.statics.findByTokenId = function(tokenId) {
  return this.findOne({
    'jwtTokens.tokenId': tokenId,
    'jwtTokens.isActive': true,
    isActive: true
  });
};

// Update JWT token last used
userSchema.methods.updateJWTTokenUsage = function(tokenId) {
  const tokenObj = this.jwtTokens.find(t => t.tokenId === tokenId);
  if (tokenObj) {
    tokenObj.lastUsed = new Date();
  }
};

// Revoke JWT token
userSchema.methods.revokeJWTToken = function(tokenId) {
  const tokenObj = this.jwtTokens.find(t => t.tokenId === tokenId);
  if (tokenObj) {
    tokenObj.isActive = false;
    return true;
  }
  return false;
};

// Extend JWT token expiration
userSchema.methods.extendJWTToken = function(tokenId, additionalHours = 24) {
  const tokenObj = this.jwtTokens.find(t => t.tokenId === tokenId && t.isActive);
  if (tokenObj) {
    tokenObj.expiresAt = new Date(tokenObj.expiresAt.getTime() + (additionalHours * 60 * 60 * 1000));
    return tokenObj.expiresAt;
  }
  return null;
};

// Update JWT token description
userSchema.methods.updateJWTTokenDescription = function(tokenId, description) {
  const tokenObj = this.jwtTokens.find(t => t.tokenId === tokenId && t.isActive);
  if (tokenObj) {
    tokenObj.description = description;
    return true;
  }
  return false;
};

// Clean up expired tokens
userSchema.methods.cleanupExpiredTokens = function() {
  const now = new Date();
  this.jwtTokens = this.jwtTokens.filter(token => token.expiresAt > now);
};

// Index for efficient querying
userSchema.index({ username: 1 });
userSchema.index({ email: 1 });
userSchema.index({ 'apiKeys.key': 1 });

module.exports = mongoose.model('User', userSchema);
