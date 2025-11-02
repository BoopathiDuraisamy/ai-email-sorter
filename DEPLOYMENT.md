# Deployment Checklist

## Pre-Deployment

### Google Cloud Console
- [ ] Submit app for OAuth verification (required for production Gmail access)
- [ ] Move from "Testing" to "Production" in OAuth consent screen
- [ ] Update authorized redirect URIs for production domain (both URIs required):
  - `https://yourdomain.com/api/auth/google/callback` (initial login)
  - `https://yourdomain.com/api/auth/google/add-account/callback` (adding accounts)
- [ ] Set up proper billing and quotas

### Security
- [ ] Generate strong SESSION_SECRET (use: `openssl rand -hex 32`)
- [ ] Enable HTTPS/SSL certificates
- [ ] Set up proper CORS configuration
- [ ] Implement rate limiting on API endpoints
- [ ] Add input validation and sanitization
- [ ] Set up proper error logging (e.g., Sentry)
- [ ] Implement CSP headers

### Database
- [ ] Migrate from SQLite to PostgreSQL for production (see [POSTGRES_MIGRATION.md](./POSTGRES_MIGRATION.md))
- [ ] Set up database backups (automatic with managed PostgreSQL)
- [ ] Connection pooling is already configured
- [ ] Database indexes are already configured
- [ ] Database migrations system is already set up

### Environment
- [ ] Set NODE_ENV=production
- [ ] Use environment-specific .env files
- [ ] Set secure cookie options (secure: true, sameSite: 'strict')
- [ ] Configure proper session storage (Redis)

## Backend Deployment

### Options
1. **Cloud Platforms**: AWS (EC2/ECS), Google Cloud (Cloud Run), Azure
2. **PaaS**: Heroku, Railway, Render
3. **Serverless**: AWS Lambda, Google Cloud Functions

### Steps
- [ ] Build optimized Docker image (optional)
- [ ] Set up process manager (PM2)
- [ ] Configure environment variables
- [ ] Set up health checks
- [ ] Configure logging and monitoring
- [ ] Set up CI/CD pipeline

### Example PM2 Configuration
```javascript
// ecosystem.config.js
module.exports = {
  apps: [{
    name: 'email-sorter-api',
    script: './src/server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    }
  }]
}
```

## Frontend Deployment

### Options
1. **Static Hosting**: Vercel, Netlify, Cloudflare Pages
2. **Cloud Storage**: AWS S3 + CloudFront, Google Cloud Storage
3. **Traditional**: Nginx, Apache

### Steps
- [ ] Build production bundle: `npm run build`
- [ ] Update API endpoint URLs
- [ ] Configure proper caching headers
- [ ] Set up CDN
- [ ] Enable gzip/brotli compression
- [ ] Configure redirects (SPA routing)

### Nginx Configuration Example
```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        root /var/www/email-sorter/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Monitoring

### Essential Metrics
- [ ] API response times
- [ ] Error rates
- [ ] Email processing success rate
- [ ] Database query performance
- [ ] Memory and CPU usage
- [ ] Disk space (for database)

### Tools
- Application monitoring: New Relic, Datadog
- Error tracking: Sentry, Rollbar
- Uptime monitoring: Pingdom, UptimeRobot
- Log aggregation: Loggly, Papertrail

## Performance Optimization

### Backend
- [ ] Implement caching (Redis)
- [ ] Add request batching for Gmail API
- [ ] Optimize database queries
- [ ] Implement job queue for email processing (Bull, Agenda)
- [ ] Add pagination for large result sets

### Frontend
- [ ] Code splitting and lazy loading
- [ ] Optimize images
- [ ] Implement virtual scrolling for large lists
- [ ] Add service worker for offline support
- [ ] Minimize bundle size

## Security Hardening

- [ ] Implement CSRF protection
- [ ] Add XSS protection headers
- [ ] Set up API authentication tokens (JWT)
- [ ] Implement OAuth token refresh
- [ ] Add brute force protection
- [ ] Regular security audits
- [ ] Dependency vulnerability scanning

## Backup Strategy

- [ ] Daily database backups
- [ ] Store backups in different region
- [ ] Test backup restoration regularly
- [ ] Document recovery procedures

## Documentation

- [ ] API documentation (Swagger/OpenAPI)
- [ ] Deployment runbook
- [ ] Incident response plan
- [ ] User guide
- [ ] Privacy policy
- [ ] Terms of service

## Legal Compliance

- [ ] Privacy policy (GDPR, CCPA)
- [ ] Terms of service
- [ ] Data retention policy
- [ ] User data export functionality
- [ ] Account deletion functionality

## Cost Optimization

- [ ] Set up billing alerts
- [ ] Optimize Gmail API usage (batch requests)
- [ ] Optimize OpenAI API usage (caching, prompt optimization)
  - **Note**: OpenAI is optional for unsubscribe feature (falls back to pattern matching)
  - Required for email categorization and summarization
- [ ] Right-size server resources
- [ ] Implement auto-scaling

## Post-Deployment

- [ ] Monitor error logs for 24 hours
- [ ] Test all critical user flows
- [ ] Set up alerting for critical errors
- [ ] Prepare rollback plan
- [ ] Document any issues encountered

## Gmail API Production Approval

**Important**: Google requires a security assessment for apps that access Gmail data in production. This process can take several weeks.

### Requirements
- Privacy policy URL
- Terms of service URL
- YouTube video demonstrating the app
- Detailed explanation of Gmail data usage
- Security assessment by third party (if applicable)

### Process
1. Submit OAuth verification request in Google Cloud Console
2. Complete security questionnaire
3. Provide all required documentation
4. Wait for review (2-6 weeks typically)
5. Address any concerns raised by reviewers
6. Receive approval

Until approved, you can only add test users manually in the OAuth consent screen.