#!/bin/bash

# PyJob Setup Script
echo "🚀 Setting up PyJob..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18+ is required. Current version: $(node -v)"
    exit 1
fi

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.7+ first."
    exit 1
fi

# Check if MongoDB is running (optional check)
if ! command -v mongod &> /dev/null; then
    echo "⚠️  MongoDB not found. Make sure MongoDB is installed and running."
    echo "   You can install MongoDB from: https://docs.mongodb.com/manual/installation/"
fi

echo "✅ Prerequisites check passed"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cp env.example .env
    echo "✅ Created .env file. Please review and update the configuration."
else
    echo "✅ .env file already exists"
fi

# Create config.js file if it doesn't exist
if [ ! -f config.js ]; then
    echo "📝 Creating config.js file..."
    cp config.example.js config.js
    echo "✅ Created config.js file. You can customize advanced settings here."
else
    echo "✅ config.js file already exists"
fi

# Create logs directory
echo "📁 Creating logs directory..."
mkdir -p logs

# Create virtual environments directory
echo "📁 Creating virtual environments directory..."
mkdir -p /tmp/pyjob-envs

echo ""
echo "🎉 Setup completed successfully!"
echo ""
echo "Next steps:"
echo "1. Review and update .env file if needed"
echo "2. Review config.js for advanced settings (optional)"
echo "3. Make sure MongoDB is running"
echo "4. Create admin user: npm run create-admin"
echo "5. Start the server: npm run dev"
echo "6. Test the API: curl http://localhost:3000/health"
echo ""
echo "Configuration files created:"
echo "  📄 .env - Environment variables (primary config)"
echo "  📄 config.js - Advanced JavaScript configuration"
echo ""
echo "For more information:"
echo "  📖 README.md - General documentation"
echo "  📖 CONFIG.md - Configuration guide"
echo "  📖 API.md - API documentation"
