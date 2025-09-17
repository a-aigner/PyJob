const cron = require('node-cron');
const cronParser = require('cron-parser');
const Job = require('../models/Job');
const JobExecution = require('../models/JobExecution');
const VirtualEnvironmentManager = require('./VirtualEnvironmentManager');
const logger = require('../config/logger');

class JobScheduler {
  constructor() {
    this.scheduledJobs = new Map();
    this.isRunning = false;
  }

  async initialize() {
    try {
      await VirtualEnvironmentManager.initialize();
      await this._loadActiveJobs();
      this.isRunning = true;
      logger.info('Job scheduler initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize job scheduler:', error);
      throw error;
    }
  }

  async _loadActiveJobs() {
    try {
      const activeJobs = await Job.find({ isActive: true });
      
      for (const job of activeJobs) {
        await this.scheduleJob(job);
      }
      
      logger.info(`Loaded ${activeJobs.length} active jobs`);
    } catch (error) {
      logger.error('Failed to load active jobs:', error);
      throw error;
    }
  }

  async scheduleJob(job) {
    try {
      // Validate CRON pattern
      if (!cron.validate(job.cronPattern)) {
        throw new Error(`Invalid CRON pattern: ${job.cronPattern}`);
      }

      // Stop existing job if it exists
      if (this.scheduledJobs.has(job._id.toString())) {
        await this.unscheduleJob(job._id.toString());
      }

      // Calculate next run time
      const nextRun = this._calculateNextRun(job.cronPattern);
      
      // Update job with next run time
      await Job.findByIdAndUpdate(job._id, { nextRun });

      // Schedule the job
      const task = cron.schedule(job.cronPattern, async () => {
        await this._executeJob(job);
      }, {
        scheduled: false,
        timezone: 'UTC'
      });

      this.scheduledJobs.set(job._id.toString(), {
        task,
        job,
        nextRun
      });

      task.start();
      logger.info(`Scheduled job: ${job.name} with pattern: ${job.cronPattern}`);
      
    } catch (error) {
      logger.error(`Failed to schedule job ${job.name}:`, error);
      throw error;
    }
  }

  async unscheduleJob(jobId) {
    const scheduledJob = this.scheduledJobs.get(jobId);
    if (scheduledJob) {
      scheduledJob.task.stop();
      scheduledJob.task.destroy();
      this.scheduledJobs.delete(jobId);
      logger.info(`Unscheduled job: ${scheduledJob.job.name}`);
    }
  }

  async _executeJob(job) {
    let envId = null;
    let execution = null;

    try {
      // Create job execution record
      execution = new JobExecution({
        jobId: job._id,
        jobName: job.name,
        status: 'running',
        triggeredBy: 'cron'
      });
      await execution.save();

      logger.info(`Starting execution of job: ${job.name}`);

      // Create virtual environment
      const envInfo = await VirtualEnvironmentManager.createEnvironment(
        job._id.toString(),
        job.requirements
      );
      envId = envInfo.envId;

      // Update execution with environment path
      execution.environmentPath = envInfo.envPath;
      await execution.save();

      // Execute the script
      const result = await VirtualEnvironmentManager.executeScript(
        envId,
        job.pythonScript,
        Object.fromEntries(job.environmentVariables),
        job.timeout
      );

      // Update execution with results
      execution.status = result.exitCode === 0 ? 'completed' : 'failed';
      execution.exitCode = result.exitCode;
      execution.stdout = result.stdout;
      execution.stderr = result.stderr;
      execution.completedAt = new Date();
      await execution.save();

      // Update job statistics
      await this._updateJobStats(job._id, execution.status === 'completed');

      logger.info(`Completed execution of job: ${job.name} with exit code: ${result.exitCode}`);

    } catch (error) {
      logger.error(`Failed to execute job ${job.name}:`, error);
      
      if (execution) {
        execution.status = 'failed';
        execution.error = error.message;
        execution.completedAt = new Date();
        await execution.save();
      }

      // Update job statistics
      await this._updateJobStats(job._id, false);
    } finally {
      // Clean up virtual environment
      if (envId) {
        try {
          await VirtualEnvironmentManager.cleanupEnvironment(envId);
        } catch (cleanupError) {
          logger.error(`Failed to cleanup environment for job ${job.name}:`, cleanupError);
        }
      }
    }
  }

  async _updateJobStats(jobId, success) {
    try {
      const updateFields = {
        lastRun: new Date(),
        runCount: { $inc: 1 }
      };

      if (success) {
        updateFields.successCount = { $inc: 1 };
      } else {
        updateFields.failureCount = { $inc: 1 };
      }

      await Job.findByIdAndUpdate(jobId, updateFields);

      // Calculate and update next run time
      const job = await Job.findById(jobId);
      if (job && job.isActive) {
        const nextRun = this._calculateNextRun(job.cronPattern);
        await Job.findByIdAndUpdate(jobId, { nextRun });
      }
    } catch (error) {
      logger.error(`Failed to update job stats for ${jobId}:`, error);
    }
  }

  _calculateNextRun(cronPattern) {
    try {
      const interval = cronParser.parseExpression(cronPattern);
      return interval.next().toDate();
    } catch (error) {
      logger.error(`Failed to calculate next run time for pattern ${cronPattern}:`, error);
      return null;
    }
  }

  async createJob(jobData) {
    try {
      const job = new Job(jobData);
      await job.save();

      if (job.isActive) {
        await this.scheduleJob(job);
      }

      logger.info(`Created new job: ${job.name}`);
      return job;
    } catch (error) {
      logger.error('Failed to create job:', error);
      throw error;
    }
  }

  async updateJob(jobId, updateData) {
    try {
      const job = await Job.findByIdAndUpdate(jobId, updateData, { new: true });
      if (!job) {
        throw new Error('Job not found');
      }

      // Reschedule if active
      if (job.isActive) {
        await this.scheduleJob(job);
      } else {
        await this.unscheduleJob(jobId);
      }

      logger.info(`Updated job: ${job.name}`);
      return job;
    } catch (error) {
      logger.error(`Failed to update job ${jobId}:`, error);
      throw error;
    }
  }

  async deleteJob(jobId) {
    try {
      await this.unscheduleJob(jobId);
      const job = await Job.findByIdAndDelete(jobId);
      
      if (job) {
        logger.info(`Deleted job: ${job.name}`);
      }
      
      return job;
    } catch (error) {
      logger.error(`Failed to delete job ${jobId}:`, error);
      throw error;
    }
  }

  async executeJobManually(jobId) {
    try {
      const job = await Job.findById(jobId);
      if (!job) {
        throw new Error('Job not found');
      }

      // Execute job immediately
      await this._executeJob(job);
      
      logger.info(`Manually executed job: ${job.name}`);
    } catch (error) {
      logger.error(`Failed to manually execute job ${jobId}:`, error);
      throw error;
    }
  }

  getScheduledJobs() {
    return Array.from(this.scheduledJobs.entries()).map(([id, scheduledJob]) => ({
      jobId: id,
      jobName: scheduledJob.job.name,
      cronPattern: scheduledJob.job.cronPattern,
      nextRun: scheduledJob.nextRun,
      isActive: scheduledJob.job.isActive
    }));
  }

  async stop() {
    try {
      // Stop all scheduled jobs
      for (const [jobId, scheduledJob] of this.scheduledJobs) {
        scheduledJob.task.stop();
      }
      
      this.scheduledJobs.clear();
      this.isRunning = false;
      
      // Clean up all virtual environments
      await VirtualEnvironmentManager.cleanupAllEnvironments();
      
      logger.info('Job scheduler stopped');
    } catch (error) {
      logger.error('Failed to stop job scheduler:', error);
      throw error;
    }
  }
}

module.exports = new JobScheduler();
