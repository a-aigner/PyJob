#!/usr/bin/env node
/**
 * Script to create an admin user for PyJob
 * Run this after setting up the database
 */

const mongoose = require('mongoose');
const User = require('../src/models/User');
require('dotenv').config();

async function createAdmin() {
  try {
    // Connect to database
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/pyjob';
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Check if admin already exists
    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      console.log('⚠️  Admin user already exists:', existingAdmin.username);
      console.log('   If you want to create a new admin, delete the existing one first.');
      process.exit(0);
    }

    // Get admin credentials from command line or prompt
    const args = process.argv.slice(2);
    let username, email, password;

    if (args.length >= 3) {
      [username, email, password] = args;
    } else {
      // Use defaults for quick setup
      username = 'admin';
      email = 'admin@pyjob.local';
      password = 'admin123';
      console.log('🔧 Using default admin credentials:');
      console.log(`   Username: ${username}`);
      console.log(`   Email: ${email}`);
      console.log(`   Password: ${password}`);
      console.log('   ⚠️  Please change these credentials after first login!');
    }

    // Create admin user
    const admin = new User({
      username,
      email,
      password,
      role: 'admin'
    });

    await admin.save();
    console.log('✅ Admin user created successfully!');
    console.log(`   Username: ${admin.username}`);
    console.log(`   Email: ${admin.email}`);
    console.log(`   Role: ${admin.role}`);

    // Generate an API key for the admin
    const apiKey = admin.generateApiKey('Admin API Key');
    await admin.save();
    console.log(`   API Key: ${apiKey}`);

    console.log('\n🚀 You can now:');
    console.log('1. Login via API: POST /api/auth/login');
    console.log('2. Use the API key for programmatic access');
    console.log('3. Access admin-only endpoints like /api/jobs/export');

  } catch (error) {
    console.error('❌ Failed to create admin user:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('📡 Disconnected from MongoDB');
  }
}

// Check if running directly
if (require.main === module) {
  createAdmin();
}

module.exports = createAdmin;
