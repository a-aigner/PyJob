# PyJob Configuration Guide

This guide explains how to configure PyJob for different environments and use cases.

## Configuration Methods

PyJob supports multiple configuration methods in order of precedence:

1. **Environment Variables** (highest priority)
2. **config.js file** (if present)
3. **Default values** (lowest priority)

## Quick Start

1. **Copy the example configuration:**
   ```bash
   cp env.example .env
   cp config.example.js config.js
   ```

2. **Modify the files as needed for your environment**

3. **Start the application:**
   ```bash
   npm start
   ```

## Configuration Files

### Environment Variables (.env)

The primary configuration method. Copy `env.example` to `.env` and modify:

```bash
# Database
MONGODB_URI=mongodb://localhost:27017/pyjob

# Authentication
JWT_SECRET=your-secret-key-here

# Python
PYTHON_BASE_PATH=/tmp/pyjob-envs
MAX_CONCURRENT_JOBS=5
```

### JavaScript Configuration (config.js)

For complex configurations or programmatic setup. Copy `config.example.js` to `config.js`:

```javascript
module.exports = {
  database: {
    mongodb: {
      uri: 'mongodb://localhost:27017/pyjob',
      options: {
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 10000
      }
    }
  }
};
```

## Configuration Categories

### Application Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `development` |
| `PORT` | Server port | `3000` |

### Database Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/pyjob` |
| `DB_MAX_POOL_SIZE` | Connection pool size | `10` |
| `DB_SERVER_SELECTION_TIMEOUT` | Connection timeout (ms) | `5000` |
| `DB_SOCKET_TIMEOUT` | Socket timeout (ms) | `45000` |
| `REDIS_ENABLED` | Enable Redis caching | `false` |
| `REDIS_URI` | Redis connection string | `redis://localhost:6379` |

### Authentication Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `JWT_SECRET` | JWT signing secret | `your-super-secret-jwt-key-change-in-production` |
| `JWT_EXPIRES_IN` | Token expiration | `24h` |
| `JWT_ISSUER` | Token issuer | `pyjob` |
| `JWT_AUDIENCE` | Token audience | `pyjob-users` |
| `BCRYPT_SALT_ROUNDS` | Password hashing rounds | `12` |
| `API_KEY_PREFIX` | API key prefix | `pyjob_` |
| `API_KEY_LENGTH` | API key length | `32` |

### Python Environment Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `PYTHON_BASE_PATH` | Virtual env base path | `/tmp/pyjob-envs` |
| `PYTHON_EXECUTABLE` | Python executable | `python3` |
| `PIP_EXECUTABLE` | Pip executable | `pip3` |
| `MAX_CONCURRENT_JOBS` | Max concurrent jobs | `5` |
| `PYTHON_DEFAULT_TIMEOUT` | Default job timeout (ms) | `300000` |
| `PYTHON_MAX_TIMEOUT` | Max job timeout (ms) | `3600000` |

### Rate Limiting Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `RATE_LIMIT_WINDOW_MS` | Rate limit window (ms) | `900000` (15 min) |
| `RATE_LIMIT_MAX` | Max requests per window | `100` |
| `RATE_LIMIT_AUTH_WINDOW_MS` | Auth rate limit window (ms) | `900000` (15 min) |
| `RATE_LIMIT_AUTH_MAX` | Max auth requests per window | `5` |
| `RATE_LIMIT_JOB_WINDOW_MS` | Job execution rate limit window (ms) | `60000` (1 min) |
| `RATE_LIMIT_JOB_MAX` | Max job executions per window | `10` |

### CORS Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `CORS_ORIGIN` | Allowed origins (comma-separated) | `true` (all in dev) |

### Logging Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `LOG_LEVEL` | Log level | `info` |
| `LOG_FILE_ENABLED` | Enable file logging | `true` |
| `LOG_FILE_PATH` | Log file directory | `./logs` |
| `LOG_FILE_MAX_SIZE` | Max log file size | `20m` |
| `LOG_FILE_MAX_FILES` | Max log files to keep | `5` |
| `LOG_CONSOLE_ENABLED` | Enable console logging | `true` |

### Job Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `JOB_MAX_RETRIES` | Max job retries | `3` |
| `JOB_RETRY_DELAY` | Retry delay (ms) | `5000` |
| `JOB_CLEANUP_DELAY` | Cleanup delay (ms) | `30000` |
| `JOB_MAX_HISTORY_DAYS` | Max history retention (days) | `30` |

## Environment-Specific Configurations

### Development

```bash
NODE_ENV=development
LOG_LEVEL=debug
LOG_CONSOLE_ENABLED=true
CORS_ORIGIN=true
```

### Production

```bash
NODE_ENV=production
LOG_LEVEL=warn
LOG_CONSOLE_ENABLED=false
CORS_ORIGIN=https://yourdomain.com,https://api.yourdomain.com
JWT_SECRET=your-production-secret-here
MONGODB_URI=mongodb://your-production-db:27017/pyjob
```

### Testing

```bash
NODE_ENV=test
MONGODB_URI=mongodb://localhost:27017/pyjob-test
PYTHON_BASE_PATH=/tmp/pyjob-test-envs
LOG_LEVEL=error
LOG_FILE_ENABLED=false
```

## Docker Configuration

For Docker deployments, use environment variables in your `docker-compose.yml`:

```yaml
services:
  pyjob:
    environment:
      - NODE_ENV=production
      - MONGODB_URI=mongodb://mongodb:27017/pyjob
      - JWT_SECRET=your-production-secret
      - LOG_LEVEL=info
      - LOG_CONSOLE_ENABLED=false
```

## Configuration Validation

The application validates configuration on startup and will fail with helpful error messages if:

- Required production settings are missing
- Invalid values are provided
- Database connection fails

## Security Considerations

### Production Checklist

- [ ] Change `JWT_SECRET` to a strong, random value
- [ ] Set `NODE_ENV=production`
- [ ] Configure proper `CORS_ORIGIN` values
- [ ] Use a secure MongoDB connection string
- [ ] Set appropriate log levels
- [ ] Configure rate limiting for your use case
- [ ] Use HTTPS in production
- [ ] Set up proper firewall rules

### Secrets Management

For production, consider using:

- **Environment variables** from your deployment platform
- **Secret management services** (AWS Secrets Manager, Azure Key Vault, etc.)
- **Configuration management tools** (Ansible, Chef, etc.)

## Troubleshooting

### Common Issues

1. **Database Connection Failed**
   - Check `MONGODB_URI` is correct
   - Ensure MongoDB is running
   - Verify network connectivity

2. **Permission Denied for Python Path**
   - Check `PYTHON_BASE_PATH` permissions
   - Ensure the directory exists and is writable

3. **Rate Limit Exceeded**
   - Adjust `RATE_LIMIT_*` settings
   - Check if multiple instances are running

4. **JWT Token Issues**
   - Verify `JWT_SECRET` is set correctly
   - Check token expiration settings

### Debug Mode

Enable debug logging:

```bash
LOG_LEVEL=debug npm run dev
```

This will show detailed information about:
- Configuration loading
- Database connections
- Job execution
- Authentication flows

## Configuration Examples

### High-Performance Setup

```bash
# Database
DB_MAX_POOL_SIZE=50
DB_SERVER_SELECTION_TIMEOUT=10000

# Python
MAX_CONCURRENT_JOBS=20
PYTHON_DEFAULT_TIMEOUT=600000

# Rate Limiting
RATE_LIMIT_MAX=1000
RATE_LIMIT_JOB_MAX=50
```

### Low-Resource Setup

```bash
# Database
DB_MAX_POOL_SIZE=5

# Python
MAX_CONCURRENT_JOBS=2
PYTHON_DEFAULT_TIMEOUT=120000

# Rate Limiting
RATE_LIMIT_MAX=50
RATE_LIMIT_JOB_MAX=5
```

### Multi-Instance Setup

```bash
# Each instance should have unique identifiers
NODE_ENV=production
PYTHON_BASE_PATH=/tmp/pyjob-envs-instance-1

# Shared database
MONGODB_URI=mongodb://shared-db:27017/pyjob
```
