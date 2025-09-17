const winston = require('winston');
const path = require('path');
const fs = require('fs');
const config = require('./config');

// Ensure logs directory exists
const logsDir = config.logging.file.path;
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const transports = [];

// File transports
if (config.logging.file.enabled) {
  transports.push(
    // Write all logs with importance level of `error` or less to `error.log`
    new winston.transports.File({ 
      filename: path.join(logsDir, 'error.log'), 
      level: 'error',
      maxsize: config.logging.file.maxSize,
      maxFiles: config.logging.file.maxFiles
    }),
    // Write all logs with importance level of `info` or less to `combined.log`
    new winston.transports.File({ 
      filename: path.join(logsDir, 'combined.log'),
      maxsize: config.logging.file.maxSize,
      maxFiles: config.logging.file.maxFiles
    })
  );
}

// Console transport
if (config.logging.console.enabled) {
  transports.push(new winston.transports.Console({
    format: winston.format.combine(
      config.logging.console.colorize ? winston.format.colorize() : winston.format.uncolorize(),
      winston.format.simple()
    )
  }));
}

const logger = winston.createLogger({
  level: config.logging.level,
  format: winston.format.combine(
    winston.format.timestamp({
      format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { 
    service: config.app.name,
    version: config.app.version,
    env: config.app.env
  },
  transports
});

module.exports = logger;
