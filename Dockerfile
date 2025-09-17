# Use Node.js 18 Alpine image
FROM node:18-alpine

# Install Python and build tools
RUN apk add --no-cache \
    python3 \
    py3-pip \
    build-base \
    python3-dev

# Create app directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/

# Create necessary directories
RUN mkdir -p logs /tmp/pyjob-envs

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S pyjob -u 1001

# Change ownership of app directory
RUN chown -R pyjob:nodejs /app /tmp/pyjob-envs

# Switch to non-root user
USER pyjob

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Start the application
CMD ["node", "src/index.js"]
