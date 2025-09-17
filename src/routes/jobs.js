const express = require('express');
const Joi = require('joi');
const Job = require('../models/Job');
const JobExecution = require('../models/JobExecution');
const JobScheduler = require('../services/JobScheduler');
const RedisService = require('../services/RedisService');
const JobCacheService = require('../services/JobCacheService');
const { authenticate, optionalAuth, requireAdmin } = require('../middleware/auth');
const logger = require('../config/logger');

const router = express.Router();

// Validation schemas
const jobSchema = Joi.object({
  name: Joi.string().required().trim().min(1).max(100),
  description: Joi.string().trim().max(500).allow(''),
  cronPattern: Joi.string().required(),
  pythonScript: Joi.string().required().min(1),
  requirements: Joi.array().items(Joi.string()).default([]),
  environmentVariables: Joi.object().pattern(Joi.string(), Joi.string()).default({}),
  isActive: Joi.boolean().default(true),
  timeout: Joi.number().integer().min(1000).max(3600000).default(300000),
  maxRetries: Joi.number().integer().min(0).max(10).default(3)
});

// GET /api/jobs - Get all jobs (public read, auth required for sensitive info)
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { page = 1, limit = 10, active } = req.query;
    const query = { page: parseInt(page), limit: parseInt(limit), active };
    
    // Check cache first
    const cachedResults = await JobCacheService.getCachedJobList(query);
    if (cachedResults) {
      return res.json(cachedResults);
    }

    // Build MongoDB query
    const mongoQuery = {};
    if (active !== undefined) {
      mongoQuery.isActive = active === 'true';
    }

    const jobs = await Job.find(mongoQuery)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Job.countDocuments(mongoQuery);

    // Filter sensitive information for non-authenticated users
    const filteredJobs = req.user ? jobs : jobs.map(job => ({
      _id: job._id,
      name: job.name,
      description: job.description,
      cronPattern: job.cronPattern,
      isActive: job.isActive,
      lastRun: job.lastRun,
      nextRun: job.nextRun,
      runCount: job.runCount,
      successCount: job.successCount,
      failureCount: job.failureCount,
      createdAt: job.createdAt
    }));

    const result = {
      jobs: filteredJobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    };

    // Cache the results
    await JobCacheService.cacheJobList(query, result, 300); // 5 minutes

    res.json(result);
  } catch (error) {
    logger.error('Failed to fetch jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

// GET /api/jobs/:id - Get job by ID (public read, auth required for sensitive info)
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Filter sensitive information for non-authenticated users
    if (!req.user) {
      const filteredJob = {
        _id: job._id,
        name: job.name,
        description: job.description,
        cronPattern: job.cronPattern,
        isActive: job.isActive,
        lastRun: job.lastRun,
        nextRun: job.nextRun,
        runCount: job.runCount,
        successCount: job.successCount,
        failureCount: job.failureCount,
        createdAt: job.createdAt
      };
      return res.json(filteredJob);
    }

    res.json(job);
  } catch (error) {
    logger.error(`Failed to fetch job ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job' });
  }
});

// GET /api/jobs/:id/details - Get complete job details including sensitive info (requires authentication)
router.get('/:id/details', authenticate, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Return complete job details for authenticated users
    res.json({
      _id: job._id,
      name: job.name,
      description: job.description,
      cronPattern: job.cronPattern,
      pythonScript: job.pythonScript,
      requirements: job.requirements,
      environmentVariables: job.environmentVariables,
      isActive: job.isActive,
      lastRun: job.lastRun,
      nextRun: job.nextRun,
      runCount: job.runCount,
      successCount: job.successCount,
      failureCount: job.failureCount,
      timeout: job.timeout,
      maxRetries: job.maxRetries,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt
    });
  } catch (error) {
    logger.error(`Failed to fetch job details ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job details' });
  }
});

// GET /api/jobs/:id/script - Get job Python script only (requires authentication)
router.get('/:id/script', authenticate, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).select('name pythonScript');
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json({
      jobId: job._id,
      jobName: job.name,
      pythonScript: job.pythonScript
    });
  } catch (error) {
    logger.error(`Failed to fetch job script ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job script' });
  }
});

// GET /api/jobs/:id/requirements - Get job requirements only (requires authentication)
router.get('/:id/requirements', authenticate, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).select('name requirements');
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json({
      jobId: job._id,
      jobName: job.name,
      requirements: job.requirements
    });
  } catch (error) {
    logger.error(`Failed to fetch job requirements ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job requirements' });
  }
});

// GET /api/jobs/:id/env - Get job environment variables only (requires authentication)
router.get('/:id/env', authenticate, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).select('name environmentVariables');
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json({
      jobId: job._id,
      jobName: job.name,
      environmentVariables: job.environmentVariables
    });
  } catch (error) {
    logger.error(`Failed to fetch job environment variables ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job environment variables' });
  }
});

// POST /api/jobs - Create new job (requires authentication)
router.post('/', authenticate, async (req, res) => {
  try {
    const { error, value } = jobSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const job = await JobScheduler.createJob(value);
    
    // Invalidate job list cache
    await JobCacheService.clearAllCache();
    
    res.status(201).json(job);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Job name already exists' });
    }
    logger.error('Failed to create job:', error);
    res.status(500).json({ error: 'Failed to create job' });
  }
});

// PUT /api/jobs/:id - Update job (requires authentication)
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { error, value } = jobSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const job = await JobScheduler.updateJob(req.params.id, value);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Invalidate caches
    await JobCacheService.invalidateJobCache(req.params.id);
    await JobCacheService.clearAllCache(); // Clear job list cache

    res.json(job);
  } catch (error) {
    logger.error(`Failed to update job ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to update job' });
  }
});

// DELETE /api/jobs/:id - Delete job (requires authentication)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const success = await JobScheduler.deleteJob(req.params.id);
    if (!success) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Invalidate caches
    await JobCacheService.invalidateJobCache(req.params.id);
    await JobCacheService.clearAllCache(); // Clear job list cache

    res.json({ message: 'Job deleted successfully' });
  } catch (error) {
    logger.error(`Failed to delete job ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to delete job' });
  }
});

// POST /api/jobs/:id/execute - Execute job manually (requires authentication)
router.post('/:id/execute', authenticate, async (req, res) => {
  try {
    const execution = await JobScheduler.executeJob(req.params.id);
    if (!execution) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json({
      message: 'Job execution started',
      executionId: execution._id,
      status: execution.status
    });
  } catch (error) {
    logger.error(`Failed to execute job ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to execute job' });
  }
});

// POST /api/jobs/:id/toggle - Toggle job active status (requires authentication)
router.post('/:id/toggle', authenticate, async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    job.isActive = !job.isActive;
    await job.save();

    // Update scheduler
    if (job.isActive) {
      await JobScheduler.scheduleJob(job);
    } else {
      await JobScheduler.unscheduleJob(job._id);
    }

    // Invalidate caches
    await JobCacheService.invalidateJobCache(req.params.id);
    await JobCacheService.clearAllCache(); // Clear job list cache

    res.json({
      message: `Job ${job.isActive ? 'activated' : 'deactivated'} successfully`,
      isActive: job.isActive
    });
  } catch (error) {
    logger.error(`Failed to toggle job ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to toggle job status' });
  }
});

// GET /api/jobs/:id/executions - Get job executions (requires authentication)
router.get('/:id/executions', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const query = { jobId: req.params.id };
    
    if (status) {
      query.status = status;
    }

    const executions = await JobExecution.find(query)
      .sort({ startedAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await JobExecution.countDocuments(query);

    res.json({
      executions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error(`Failed to fetch job executions for ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job executions' });
  }
});

// GET /api/jobs/scheduled - Get scheduled jobs (requires authentication)
router.get('/scheduled/status', authenticate, async (req, res) => {
  try {
    const scheduledJobs = JobScheduler.getScheduledJobs();
    res.json({ scheduledJobs });
  } catch (error) {
    logger.error('Failed to fetch scheduled jobs:', error);
    res.status(500).json({ error: 'Failed to fetch scheduled jobs' });
  }
});

// GET /api/jobs/stats/overview - Get job statistics overview
router.get('/stats/overview', optionalAuth, async (req, res) => {
  try {
    // Check cache first
    const cachedStats = await JobCacheService.getCachedSystemStats();
    if (cachedStats) {
      return res.json(cachedStats);
    }

    const totalJobs = await Job.countDocuments();
    const activeJobs = await Job.countDocuments({ isActive: true });
    const inactiveJobs = totalJobs - activeJobs;
    
    const totalExecutions = await JobExecution.countDocuments();
    const successfulExecutions = await JobExecution.countDocuments({ status: 'completed' });
    const failedExecutions = await JobExecution.countDocuments({ status: 'failed' });
    
    const recentExecutions = await JobExecution.find()
      .sort({ startedAt: -1 })
      .limit(10)
      .select('jobName status startedAt completedAt duration')
      .populate('jobId', 'name');

    const stats = {
      jobs: {
        total: totalJobs,
        active: activeJobs,
        inactive: inactiveJobs
      },
      executions: {
        total: totalExecutions,
        successful: successfulExecutions,
        failed: failedExecutions,
        successRate: totalExecutions > 0 ? ((successfulExecutions / totalExecutions) * 100).toFixed(2) : 0
      },
      recentExecutions: recentExecutions.map(exec => ({
        id: exec._id,
        jobName: exec.jobName,
        status: exec.status,
        startedAt: exec.startedAt,
        completedAt: exec.completedAt,
        duration: exec.duration
      }))
    };

    // Cache the stats
    await JobCacheService.cacheSystemStats(stats, 60); // 1 minute

    res.json(stats);
  } catch (error) {
    logger.error('Failed to fetch job statistics:', error);
    res.status(500).json({ error: 'Failed to fetch job statistics' });
  }
});

// GET /api/jobs/search - Search jobs by name or description
router.get('/search', optionalAuth, async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;
    
    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'Search query must be at least 2 characters' });
    }

    const query = {
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } }
      ]
    };

    const jobs = await Job.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Job.countDocuments(query);

    // Filter sensitive information for non-authenticated users
    const filteredJobs = req.user ? jobs : jobs.map(job => ({
      _id: job._id,
      name: job.name,
      description: job.description,
      cronPattern: job.cronPattern,
      isActive: job.isActive,
      lastRun: job.lastRun,
      nextRun: job.nextRun,
      runCount: job.runCount,
      successCount: job.successCount,
      failureCount: job.failureCount,
      createdAt: job.createdAt
    }));

    res.json({
      jobs: filteredJobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      query: q
    });
  } catch (error) {
    logger.error('Failed to search jobs:', error);
    res.status(500).json({ error: 'Failed to search jobs' });
  }
});

// GET /api/jobs/:id/logs - Get job execution logs
router.get('/:id/logs', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const query = { jobId: req.params.id };
    
    if (status) {
      query.status = status;
    }

    const executions = await JobExecution.find(query)
      .sort({ startedAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .select('status startedAt completedAt duration exitCode stdout stderr error');

    const total = await JobExecution.countDocuments(query);

    res.json({
      executions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error(`Failed to fetch job logs for ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to fetch job logs' });
  }
});

// GET /api/jobs/export - Export jobs data (admin only)
router.get('/export', authenticate, requireAdmin, async (req, res) => {
  try {
    const { format = 'json' } = req.query;
    
    if (format !== 'json') {
      return res.status(400).json({ error: 'Only JSON export is supported' });
    }

    const jobs = await Job.find().sort({ createdAt: -1 });
    const executions = await JobExecution.find().sort({ startedAt: -1 }).limit(1000);

    const exportData = {
      exportDate: new Date().toISOString(),
      jobs,
      recentExecutions: executions
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="pyjob-export-${new Date().toISOString().split('T')[0]}.json"`);
    res.json(exportData);
  } catch (error) {
    logger.error('Failed to export jobs:', error);
    res.status(500).json({ error: 'Failed to export jobs' });
  }
});

// GET /api/jobs/health - Get system health status
router.get('/health/status', optionalAuth, async (req, res) => {
  try {
    const scheduledJobs = JobScheduler.getScheduledJobs();
    const activeEnvironments = require('../services/VirtualEnvironmentManager').getActiveEnvironments();
    const redisStatus = RedisService.getConnectionStatus();
    const cacheStats = await JobCacheService.getCacheStats();
    
    const healthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      scheduler: {
        isRunning: true,
        scheduledJobs: scheduledJobs.length
      },
      environments: {
        active: activeEnvironments.length,
        maxConcurrent: 5
      },
      database: {
        connected: true
      },
      redis: redisStatus,
      cache: cacheStats
    };

    res.json(healthStatus);
  } catch (error) {
    logger.error('Failed to get health status:', error);
    res.status(500).json({ error: 'Failed to get health status' });
  }
});

// GET /api/jobs/cache/stats - Get cache statistics (admin only)
router.get('/cache/stats', authenticate, requireAdmin, async (req, res) => {
  try {
    const cacheStats = await JobCacheService.getCacheStats();
    const redisStatus = RedisService.getConnectionStatus();
    
    res.json({
      redis: redisStatus,
      cache: cacheStats
    });
  } catch (error) {
    logger.error('Failed to get cache stats:', error);
    res.status(500).json({ error: 'Failed to get cache statistics' });
  }
});

// DELETE /api/jobs/cache/clear - Clear all cache (admin only)
router.delete('/cache/clear', authenticate, requireAdmin, async (req, res) => {
  try {
    const success = await JobCacheService.clearAllCache();
    
    if (success) {
      res.json({ message: 'Cache cleared successfully' });
    } else {
      res.status(500).json({ error: 'Failed to clear cache' });
    }
  } catch (error) {
    logger.error('Failed to clear cache:', error);
    res.status(500).json({ error: 'Failed to clear cache' });
  }
});

// DELETE /api/jobs/:id/cache - Clear job-specific cache (admin only)
router.delete('/:id/cache', authenticate, requireAdmin, async (req, res) => {
  try {
    const success = await JobCacheService.invalidateJobCache(req.params.id);
    
    if (success) {
      res.json({ message: 'Job cache cleared successfully' });
    } else {
      res.status(500).json({ error: 'Failed to clear job cache' });
    }
  } catch (error) {
    logger.error(`Failed to clear job cache for ${req.params.id}:`, error);
    res.status(500).json({ error: 'Failed to clear job cache' });
  }
});

module.exports = router;