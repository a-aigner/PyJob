const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config();

const config = require('./config/config');
const logger = require('./config/logger');
const jobRoutes = require('./routes/jobs');
const authRoutes = require('./routes/auth');
const { generalRateLimit, authRateLimit } = require('./middleware/redisRateLimit');

// Validate configuration
config.validate();

const app = express();

// Security middleware
app.use(helmet(config.security.helmet));

// Rate limiting (Redis-based with fallback)
app.use(generalRateLimit);

// CORS configuration
app.use(cors(config.cors));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0'
  });
});

// API routes
app.use('/api/auth', authRateLimit, authRoutes);
app.use('/api/jobs', jobRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: `${config.app.name} - Python Job Scheduler API`,
    version: config.app.version,
    environment: config.app.env,
    authentication: {
      methods: ['JWT Bearer Token', 'API Key', 'Basic Auth'],
      endpoints: {
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        token: 'POST /api/auth/token',
        me: 'GET /api/auth/me'
      }
    },
    endpoints: {
      health: '/health',
      jobs: '/api/jobs',
      auth: '/api/auth',
      stats: '/api/jobs/stats/overview',
      search: '/api/jobs/search',
      export: '/api/jobs/export (admin only)'
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  
    res.status(500).json({ 
      error: config.isProduction() 
        ? 'Internal server error' 
        : err.message 
    });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

module.exports = app;
