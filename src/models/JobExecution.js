const mongoose = require('mongoose');

const jobExecutionSchema = new mongoose.Schema({
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true
  },
  jobName: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'running', 'completed', 'failed', 'timeout', 'cancelled'],
    default: 'pending'
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  completedAt: {
    type: Date
  },
  duration: {
    type: Number // in milliseconds
  },
  exitCode: {
    type: Number
  },
  stdout: {
    type: String
  },
  stderr: {
    type: String
  },
  error: {
    type: String
  },
  retryCount: {
    type: Number,
    default: 0
  },
  environmentPath: {
    type: String // Path to the temporary virtual environment
  },
  triggeredBy: {
    type: String,
    enum: ['cron', 'manual', 'api'],
    default: 'cron'
  }
});

// Calculate duration when job completes
jobExecutionSchema.pre('save', function(next) {
  if (this.completedAt && this.startedAt) {
    this.duration = this.completedAt.getTime() - this.startedAt.getTime();
  }
  next();
});

// Index for efficient querying
jobExecutionSchema.index({ jobId: 1, startedAt: -1 });
jobExecutionSchema.index({ status: 1, startedAt: -1 });

module.exports = mongoose.model('JobExecution', jobExecutionSchema);
