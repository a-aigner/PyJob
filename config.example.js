/**
 * PyJob Configuration Example
 * 
 * This file shows all available configuration options.
 * Copy this to config.js and modify as needed for your environment.
 * 
 * You can also use environment variables to override any setting.
 * Environment variables use the same structure but in UPPER_CASE with underscores.
 * 
 * Example: database.mongodb.uri -> DATABASE_MONGODB_URI
 */

module.exports = {
  // Application settings
  app: {
    name: 'PyJob',
    version: '1.0.0',
    port: 3000,
    env: 'development' // development, production, test
  },

  // Database configuration
  database: {
    mongodb: {
      uri: 'mongodb://localhost:27017/pyjob',
      options: {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        bufferMaxEntries: 0,
        bufferCommands: false
      }
    },
    redis: {
      enabled: false,
      uri: 'redis://localhost:6379',
      options: {
        retryDelayOnFailover: 100,
        enableReadyCheck: false,
        maxRetriesPerRequest: null
      }
    }
  },

  // Authentication configuration
  auth: {
    jwt: {
      secret: 'your-super-secret-jwt-key-change-in-production',
      expiresIn: '24h',
      issuer: 'pyjob',
      audience: 'pyjob-users'
    },
    bcrypt: {
      saltRounds: 12
    },
    apiKey: {
      prefix: 'pyjob_',
      length: 32
    }
  },

  // Python environment configuration
  python: {
    basePath: '/tmp/pyjob-envs',
    maxConcurrentJobs: 5,
    defaultTimeout: 300000, // 5 minutes in milliseconds
    maxTimeout: 3600000, // 1 hour in milliseconds
    pythonExecutable: 'python3',
    pipExecutable: 'pip3'
  },

  // Rate limiting configuration
  rateLimit: {
    general: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100 // requests per window
    },
    auth: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5 // auth requests per window
    },
    jobExecution: {
      windowMs: 60 * 1000, // 1 minute
      max: 10 // job executions per window
    }
  },

  // CORS configuration
  cors: {
    origin: true, // or array of allowed origins
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Requested-With']
  },

  // Logging configuration
  logging: {
    level: 'info', // error, warn, info, debug
    file: {
      enabled: true,
      path: './logs',
      maxSize: '20m',
      maxFiles: 5
    },
    console: {
      enabled: true,
      colorize: true
    }
  },

  // Security configuration
  security: {
    helmet: {
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    },
    session: {
      secret: 'your-session-secret-change-in-production',
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  },

  // Job execution configuration
  jobs: {
    maxRetries: 3,
    retryDelay: 5000, // 5 seconds
    cleanupDelay: 30000, // 30 seconds
    maxHistoryDays: 30
  },

  // File upload configuration
  upload: {
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: ['txt', 'py', 'json'],
    tempDir: '/tmp/pyjob-uploads'
  }
};
