const { spawn, exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');
const config = require('../config/config');

class VirtualEnvironmentManager {
  constructor() {
    this.basePath = config.getPythonBasePath();
    this.maxConcurrentJobs = config.python.maxConcurrentJobs;
    this.pythonExecutable = config.python.pythonExecutable;
    this.pipExecutable = config.python.pipExecutable;
    this.activeEnvironments = new Map();
  }

  async initialize() {
    try {
      // Ensure base directory exists
      await fs.mkdir(this.basePath, { recursive: true });
      logger.info(`Virtual environment base path initialized: ${this.basePath}`);
    } catch (error) {
      logger.error('Failed to initialize virtual environment base path:', error);
      throw error;
    }
  }

  async createEnvironment(jobId, requirements = []) {
    if (this.activeEnvironments.size >= this.maxConcurrentJobs) {
      throw new Error(`Maximum concurrent jobs limit reached (${this.maxConcurrentJobs})`);
    }

    const envId = uuidv4();
    const envPath = path.join(this.basePath, `${jobId}_${envId}`);
    
    try {
      // Create virtual environment
      await this._runCommand(this.pythonExecutable, ['-m', 'venv', envPath]);
      
      // Get the python executable path
      const pythonExecutable = this._getPythonExecutable(envPath);
      
      // Upgrade pip
      await this._runCommand(pythonExecutable, ['-m', 'pip', 'install', '--upgrade', 'pip']);
      
      // Install requirements if any
      if (requirements.length > 0) {
        const requirementsFile = path.join(envPath, 'requirements.txt');
        await fs.writeFile(requirementsFile, requirements.join('\n'));
        await this._runCommand(pythonExecutable, ['-m', 'pip', 'install', '-r', requirementsFile]);
      }

      // Track the environment
      this.activeEnvironments.set(envId, {
        jobId,
        envPath,
        pythonExecutable,
        createdAt: new Date()
      });

      logger.info(`Created virtual environment: ${envId} for job: ${jobId}`);
      return { envId, envPath, pythonExecutable };

    } catch (error) {
      // Clean up on failure
      await this._cleanupEnvironment(envPath);
      logger.error(`Failed to create virtual environment for job ${jobId}:`, error);
      throw error;
    }
  }

  async executeScript(envId, script, environmentVariables = {}, timeout = 300000) {
    const envInfo = this.activeEnvironments.get(envId);
    if (!envInfo) {
      throw new Error(`Virtual environment ${envId} not found`);
    }

    const scriptPath = path.join(envInfo.envPath, 'script.py');
    
    try {
      // Write the script to the environment
      await fs.writeFile(scriptPath, script);

      // Prepare environment variables
      const env = {
        ...process.env,
        ...environmentVariables,
        // Restrict Python path to prevent access to system modules
        PYTHONPATH: path.join(envInfo.envPath, 'lib', 'python3.*', 'site-packages'),
        // Set working directory to the environment
        PWD: envInfo.envPath
      };

      // Execute the script with timeout
      return new Promise((resolve, reject) => {
        const child = spawn(envInfo.pythonExecutable, [scriptPath], {
          env,
          cwd: envInfo.envPath,
          stdio: ['pipe', 'pipe', 'pipe']
        });

        let stdout = '';
        let stderr = '';
        let isCompleted = false;

        // Set timeout
        const timeoutId = setTimeout(() => {
          if (!isCompleted) {
            isCompleted = true;
            child.kill('SIGTERM');
            reject(new Error(`Script execution timeout after ${timeout}ms`));
          }
        }, timeout);

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (!isCompleted) {
            isCompleted = true;
            clearTimeout(timeoutId);
            resolve({
              exitCode: code,
              stdout: stdout.trim(),
              stderr: stderr.trim()
            });
          }
        });

        child.on('error', (error) => {
          if (!isCompleted) {
            isCompleted = true;
            clearTimeout(timeoutId);
            reject(error);
          }
        });
      });

    } catch (error) {
      logger.error(`Failed to execute script in environment ${envId}:`, error);
      throw error;
    }
  }

  async cleanupEnvironment(envId) {
    const envInfo = this.activeEnvironments.get(envId);
    if (!envInfo) {
      logger.warn(`Environment ${envId} not found for cleanup`);
      return;
    }

    try {
      await this._cleanupEnvironment(envInfo.envPath);
      this.activeEnvironments.delete(envId);
      logger.info(`Cleaned up virtual environment: ${envId}`);
    } catch (error) {
      logger.error(`Failed to cleanup environment ${envId}:`, error);
      throw error;
    }
  }

  async _cleanupEnvironment(envPath) {
    try {
      await fs.rm(envPath, { recursive: true, force: true });
    } catch (error) {
      logger.warn(`Failed to remove environment directory ${envPath}:`, error);
    }
  }

  _getPythonExecutable(envPath) {
    const platform = process.platform;
    if (platform === 'win32') {
      return path.join(envPath, 'Scripts', 'python.exe');
    } else {
      return path.join(envPath, 'bin', 'python');
    }
  }

  _runCommand(command, args, options = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: 'pipe',
        ...options
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ stdout, stderr });
        } else {
          reject(new Error(`Command failed with exit code ${code}: ${stderr}`));
        }
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  getActiveEnvironments() {
    return Array.from(this.activeEnvironments.entries()).map(([id, info]) => ({
      id,
      jobId: info.jobId,
      createdAt: info.createdAt
    }));
  }

  async cleanupAllEnvironments() {
    const cleanupPromises = Array.from(this.activeEnvironments.keys()).map(envId => 
      this.cleanupEnvironment(envId)
    );
    await Promise.all(cleanupPromises);
    logger.info('All virtual environments cleaned up');
  }
}

module.exports = new VirtualEnvironmentManager();
