#!/usr/bin/env node
/**
 * Example script to create a sample job in PyJob
 * Run this after starting the PyJob server
 */

const fs = require('fs');
const path = require('path');

const API_BASE_URL = 'http://localhost:3000';

async function createSampleJob() {
    try {
        // Read the sample Python script
        const scriptPath = path.join(__dirname, 'sample-job.py');
        const pythonScript = fs.readFileSync(scriptPath, 'utf8');
        
        // Job configuration
        const jobData = {
            name: 'sample-data-processor',
            description: 'A sample job that demonstrates PyJob capabilities',
            cronPattern: '*/5 * * * *', // Every 5 minutes
            pythonScript: pythonScript,
            requirements: ['requests'],
            environmentVariables: {
                API_URL: 'https://httpbin.org/json',
                DEBUG: 'true'
            },
            isActive: true,
            timeout: 60000, // 1 minute timeout
            maxRetries: 2
        };
        
        // Create the job
        const response = await fetch(`${API_BASE_URL}/api/jobs`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(jobData)
        });
        
        if (response.ok) {
            const job = await response.json();
            console.log('✅ Sample job created successfully!');
            console.log(`Job ID: ${job._id}`);
            console.log(`Job Name: ${job.name}`);
            console.log(`Next Run: ${job.nextRun}`);
            console.log(`\nYou can now:`);
            console.log(`- View the job: GET ${API_BASE_URL}/api/jobs/${job._id}`);
            console.log(`- Execute manually: POST ${API_BASE_URL}/api/jobs/${job._id}/execute`);
            console.log(`- View executions: GET ${API_BASE_URL}/api/jobs/${job._id}/executions`);
        } else {
            const error = await response.json();
            console.error('❌ Failed to create sample job:', error);
        }
        
    } catch (error) {
        console.error('❌ Error creating sample job:', error.message);
        console.log('\nMake sure the PyJob server is running on', API_BASE_URL);
    }
}

// Check if fetch is available (Node.js 18+)
if (typeof fetch === 'undefined') {
    console.error('❌ This script requires Node.js 18+ with built-in fetch support');
    console.log('Alternatively, you can use curl:');
    console.log(`
curl -X POST ${API_BASE_URL}/api/jobs \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "sample-data-processor",
    "description": "A sample job that demonstrates PyJob capabilities",
    "cronPattern": "*/5 * * * *",
    "pythonScript": "import requests\\nprint('Hello from PyJob!')",
    "requirements": ["requests"],
    "environmentVariables": {
      "API_URL": "https://httpbin.org/json",
      "DEBUG": "true"
    },
    "isActive": true
  }'
    `);
    process.exit(1);
}

createSampleJob();
