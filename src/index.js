const app = require('./app');
const config = require('./config/config');
const database = require('./config/database');
const RedisService = require('./services/RedisService');
const JobScheduler = require('./services/JobScheduler');
const logger = require('./config/logger');

const PORT = config.app.port;

async function startServer() {
  try {
    // Connect to database
    await database.connect();
    
    // Initialize and connect to Redis (optional)
    RedisService.initialize();
    await RedisService.connect();
    
    // Initialize job scheduler
    await JobScheduler.initialize();
    
    // Start the server
    const server = app.listen(PORT, () => {
      logger.info(`${config.app.name} server running on port ${PORT}`);
      logger.info(`Environment: ${config.app.env}`);
      logger.info(`Version: ${config.app.version}`);
      
      // Log Redis status
      const redisStatus = RedisService.getConnectionStatus();
      if (redisStatus.enabled) {
        logger.info(`Redis: ${redisStatus.connected ? 'Connected' : 'Disconnected'}`);
      } else {
        logger.info('Redis: Disabled');
      }
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);
      
      server.close(async () => {
        try {
          await JobScheduler.stop();
          await RedisService.disconnect();
          await database.disconnect();
          logger.info('Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          logger.error('Error during graceful shutdown:', error);
          process.exit(1);
        }
      });
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
