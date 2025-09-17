const path = require('path');
require('dotenv').config();

// Environment detection
const NODE_ENV = process.env.NODE_ENV || 'development';
const isDevelopment = NODE_ENV === 'development';
const isProduction = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

// Base configuration
const baseConfig = {
  // Application settings
  app: {
    name: 'PyJob',
    version: process.env.npm_package_version || '1.0.0',
    port: parseInt(process.env.PORT) || 3000,
    env: NODE_ENV,
    isDevelopment,
    isProduction,
    isTest
  },

  // Database configuration
  database: {
    mongodb: {
      uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/pyjob',
      options: {
        maxPoolSize: parseInt(process.env.DB_MAX_POOL_SIZE) || 10,
        serverSelectionTimeoutMS: parseInt(process.env.DB_SERVER_SELECTION_TIMEOUT) || 5000,
        socketTimeoutMS: parseInt(process.env.DB_SOCKET_TIMEOUT) || 45000
      }
    },
    redis: {
      enabled: process.env.REDIS_ENABLED === 'true',
      uri: process.env.REDIS_URI || 'redis://localhost:6379',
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
      secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
      issuer: process.env.JWT_ISSUER || 'pyjob',
      audience: process.env.JWT_AUDIENCE || 'pyjob-users'
    },
    bcrypt: {
      saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12
    },
    apiKey: {
      prefix: process.env.API_KEY_PREFIX || 'pyjob_',
      length: parseInt(process.env.API_KEY_LENGTH) || 32
    }
  },

  // Python environment configuration
  python: {
    basePath: process.env.PYTHON_BASE_PATH || '/tmp/pyjob-envs',
    maxConcurrentJobs: parseInt(process.env.MAX_CONCURRENT_JOBS) || 5,
    defaultTimeout: parseInt(process.env.PYTHON_DEFAULT_TIMEOUT) || 300000, // 5 minutes
    maxTimeout: parseInt(process.env.PYTHON_MAX_TIMEOUT) || 3600000, // 1 hour
    pythonExecutable: process.env.PYTHON_EXECUTABLE || 'python3',
    pipExecutable: process.env.PIP_EXECUTABLE || 'pip3'
  },

  // Rate limiting configuration
  rateLimit: {
    general: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
      max: parseInt(process.env.RATE_LIMIT_MAX) || (isDevelopment ? 1000 : 100) // More lenient in development
    },
    auth: {
      windowMs: parseInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
      max: parseInt(process.env.RATE_LIMIT_AUTH_MAX) || (isDevelopment ? 50 : 10) // More lenient in development
    },
    jobExecution: {
      windowMs: parseInt(process.env.RATE_LIMIT_JOB_WINDOW_MS) || 60 * 1000, // 1 minute
      max: parseInt(process.env.RATE_LIMIT_JOB_MAX) || (isDevelopment ? 100 : 10) // More lenient in development
    }
  },

  // CORS configuration
  cors: {
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : (isDevelopment ? true : false),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Requested-With']
  },

  // Logging configuration
  logging: {
    level: process.env.LOG_LEVEL || (isDevelopment ? 'debug' : 'info'),
    file: {
      enabled: process.env.LOG_FILE_ENABLED !== 'false',
      path: process.env.LOG_FILE_PATH || path.join(process.cwd(), 'logs'),
      maxSize: process.env.LOG_FILE_MAX_SIZE || '20m',
      maxFiles: parseInt(process.env.LOG_FILE_MAX_FILES) || 5
    },
    console: {
      enabled: process.env.LOG_CONSOLE_ENABLED !== 'false',
      colorize: isDevelopment
    }
  },

  // Security configuration
  security: {
    helmet: {
      contentSecurityPolicy: isProduction,
      crossOriginEmbedderPolicy: isProduction
    },
    session: {
      secret: process.env.SESSION_SECRET || 'your-session-secret-change-in-production',
      maxAge: parseInt(process.env.SESSION_MAX_AGE) || 24 * 60 * 60 * 1000 // 24 hours
    }
  },

  // Job execution configuration
  jobs: {
    maxRetries: parseInt(process.env.JOB_MAX_RETRIES) || 3,
    retryDelay: parseInt(process.env.JOB_RETRY_DELAY) || 5000, // 5 seconds
    cleanupDelay: parseInt(process.env.JOB_CLEANUP_DELAY) || 30000, // 30 seconds
    maxHistoryDays: parseInt(process.env.JOB_MAX_HISTORY_DAYS) || 30
  },

  // File upload configuration
  upload: {
    maxFileSize: parseInt(process.env.UPLOAD_MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
    allowedTypes: (process.env.UPLOAD_ALLOWED_TYPES || 'txt,py,json').split(','),
    tempDir: process.env.UPLOAD_TEMP_DIR || '/tmp/pyjob-uploads'
  }
};

// Environment-specific overrides
const environmentConfigs = {
  development: {
    database: {
      mongodb: {
        ...baseConfig.database.mongodb,
        options: {
          ...baseConfig.database.mongodb.options
        }
      },
      redis: {
        ...baseConfig.database.redis
      }
    },
    logging: {
      ...baseConfig.logging,
      level: 'debug'
    }
  },

  production: {
    database: {
      mongodb: {
        ...baseConfig.database.mongodb,
        options: {
          ...baseConfig.database.mongodb.options,
          // Production optimizations
          maxPoolSize: 20,
          serverSelectionTimeoutMS: 10000,
          socketTimeoutMS: 60000
        }
      },
      redis: {
        ...baseConfig.database.redis
      }
    },
    logging: {
      ...baseConfig.logging,
      level: 'info',
      console: {
        enabled: false
      }
    },
    security: {
      ...baseConfig.security,
      helmet: {
        contentSecurityPolicy: true,
        crossOriginEmbedderPolicy: true
      }
    }
  },

  test: {
    database: {
      mongodb: {
        ...baseConfig.database.mongodb,
        uri: process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/pyjob-test'
      },
      redis: {
        ...baseConfig.database.redis
      }
    },
    python: {
      ...baseConfig.python,
      basePath: '/tmp/pyjob-test-envs'
    },
    logging: {
      ...baseConfig.logging,
      level: 'error',
      file: {
        enabled: false
      }
    }
  }
};

// Merge base config with environment-specific config
const config = {
  ...baseConfig,
  ...(environmentConfigs[NODE_ENV] || {})
};

// Validation function
const validateConfig = () => {
  const errors = [];

  // Required environment variables
  if (isProduction) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-super-secret-jwt-key-change-in-production') {
      errors.push('JWT_SECRET must be set in production');
    }
    if (!process.env.MONGODB_URI) {
      errors.push('MONGODB_URI must be set in production');
    }
  }

  // Validate numeric values
  if (config.app.port < 1 || config.app.port > 65535) {
    errors.push('PORT must be between 1 and 65535');
  }

  if (config.python.maxConcurrentJobs < 1) {
    errors.push('MAX_CONCURRENT_JOBS must be at least 1');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
};

// Export configuration
module.exports = {
  ...config,
  validate: validateConfig,
  // Helper functions
  isDevelopment: () => config.app.isDevelopment,
  isProduction: () => config.app.isProduction,
  isTest: () => config.app.isTest,
  getDatabaseUri: () => config.database.mongodb.uri,
  getJWTSecret: () => config.auth.jwt.secret,
  getPythonBasePath: () => config.python.basePath
};
