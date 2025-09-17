const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  cronPattern: {
    type: String,
    required: true
  },
  pythonScript: {
    type: String,
    required: true
  },
  requirements: {
    type: [String],
    default: []
  },
  environmentVariables: {
    type: Map,
    of: String,
    default: new Map()
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastRun: {
    type: Date
  },
  nextRun: {
    type: Date
  },
  runCount: {
    type: Number,
    default: 0
  },
  successCount: {
    type: Number,
    default: 0
  },
  failureCount: {
    type: Number,
    default: 0
  },
  timeout: {
    type: Number,
    default: 300000, // 5 minutes in milliseconds
    min: 1000,
    max: 3600000 // 1 hour max
  },
  maxRetries: {
    type: Number,
    default: 3,
    min: 0,
    max: 10
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field before saving
jobSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Index for efficient querying
jobSchema.index({ isActive: 1, nextRun: 1 });
jobSchema.index({ name: 1 });

module.exports = mongoose.model('Job', jobSchema);
