# PostgreSQL Migration Guide

This guide helps you migrate your AI Email Sorter from SQLite to PostgreSQL.

## Why PostgreSQL?

PostgreSQL is recommended for production deployments because:
- ✅ **Data Persistence**: Render's free tier doesn't lose PostgreSQL data on restarts
- ✅ **Scalability**: Better performance with multiple concurrent users
- ✅ **Production-Ready**: Industry standard for web applications
- ✅ **Backups**: Automatic backups on managed platforms

SQLite is fine for:
- ✅ Development and testing
- ✅ Single-user deployments
- ✅ Local installations

## What's Changed

The application now supports **both SQLite and PostgreSQL** automatically:

1. **With `DATABASE_URL` environment variable** → Uses PostgreSQL
2. **Without `DATABASE_URL`** → Uses SQLite (default for development)

All database queries have been updated to work with both databases using async/await.

## Local Development Setup (PostgreSQL)

### Option 1: Using Docker

```bash
# Start PostgreSQL container
docker run --name email-sorter-db \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=email_sorter \
  -p 5432:5432 \
  -d postgres:15

# Your DATABASE_URL
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/email_sorter
```

### Option 2: Local PostgreSQL Installation

1. Install PostgreSQL for your OS
2. Create database:
   ```sql
   createdb email_sorter
   ```
3. Set environment variable:
   ```bash
   DATABASE_URL=postgresql://username:password@localhost:5432/email_sorter
   ```

## Environment Variables

Add to your `backend/.env`:

```bash
# For PostgreSQL (production)
DATABASE_URL=postgresql://user:password@host:5432/database

# OR leave empty for SQLite (development)
# DATABASE_URL=
```

## Running Migrations

The migration script automatically detects your database type:

### For PostgreSQL
```bash
cd backend
export DATABASE_URL=postgresql://user:password@host:5432/database
npm run db:migrate
```

### For SQLite (default)
```bash
cd backend
npm run db:migrate
```

## Render.com Deployment with PostgreSQL

### Step 1: Create PostgreSQL Database

1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click **"New +"** → **"PostgreSQL"**
3. Configure:
   - **Name**: `email-sorter-db`
   - **Database**: `email_sorter`
   - **User**: `email_sorter_user`
   - **Region**: Same as your backend service
   - **Instance Type**: Free (or paid for better performance)
4. Click **"Create Database"**
5. Wait for deployment (2-3 minutes)
6. **Copy the Internal Database URL** (starts with `postgres://`)

### Step 2: Update Backend Environment Variables

1. Go to your Backend Web Service settings
2. Add/Update environment variable:
   ```bash
   DATABASE_URL=<paste-internal-database-url>
   ```
3. Save changes (triggers automatic redeploy)

### Step 3: Database Will Auto-Migrate

The build command `npm install && npm run db:migrate` automatically runs migrations on deployment.

## Data Migration (SQLite → PostgreSQL)

If you have existing data in SQLite that you want to migrate:

### Option 1: Manual Export/Import

```bash
# Export from SQLite
sqlite3 backend/data/email-sorter.db .dump > data.sql

# Edit data.sql to convert SQLite-specific syntax to PostgreSQL
# - Remove AUTOINCREMENT
# - Change double quotes to single quotes
# - Fix timestamp formats

# Import to PostgreSQL
psql $DATABASE_URL < data.sql
```

### Option 2: Start Fresh

Simply deploy with PostgreSQL and let users re-authenticate. Email history will be rebuilt automatically from Gmail.

## Verifying the Migration

### Check Database Connection

```bash
cd backend
node -e "import('./src/db/index.js').then(db => console.log('Database connected!'))"
```

### Check Tables

**PostgreSQL:**
```bash
psql $DATABASE_URL -c "\dt"
```

**SQLite:**
```bash
sqlite3 backend/data/email-sorter.db ".tables"
```

### Test the Application

```bash
cd backend
npm run dev
```

Visit http://localhost:5173 and test:
1. Sign in with Google
2. Add a category
3. Process emails
4. Verify data persists after restart

## Troubleshooting

### Error: "Cannot find module 'pg'"
**Solution**: Run `npm install` in the backend directory

### Error: "Connection refused"
**Solution**: Check DATABASE_URL is correct and PostgreSQL is running

### Error: "SSL required"
**Solution**: Set `NODE_ENV=production` or update `backend/src/db/index.js` SSL settings

### Tables not created
**Solution**: Run `npm run db:migrate` manually

### Performance issues
**Solution**:
- Check database indexes are created
- Use connection pooling (already configured)
- Upgrade to paid tier for better performance

## Performance Comparison

| Feature | SQLite | PostgreSQL |
|---------|--------|------------|
| Read Performance | Excellent (local) | Very Good |
| Write Performance | Good | Excellent |
| Concurrent Users | Limited | Excellent |
| Data Persistence | ⚠️ May lose on restart (Render free) | ✅ Always persisted |
| Backups | Manual | Automatic |
| Cost | Free | Free tier available ($7/month recommended) |

## Rollback to SQLite

If you need to rollback to SQLite:

1. Remove `DATABASE_URL` from environment variables
2. Redeploy application
3. Application will automatically use SQLite

**Note**: You'll lose data stored in PostgreSQL unless you export it first.

## Production Checklist

- [ ] PostgreSQL database created on Render
- [ ] `DATABASE_URL` environment variable set
- [ ] Migrations run successfully
- [ ] Application starts without errors
- [ ] Test user authentication
- [ ] Test email processing
- [ ] Verify data persists after backend restart
- [ ] Set up database backups (automatic on Render)
- [ ] Monitor database performance in Render dashboard

## Cost Estimation

**PostgreSQL on Render.com:**
- Free tier: $0/month (512MB RAM, 1GB storage, shared CPU)
- Starter: $7/month (1GB RAM, 10GB storage, shared CPU)
- Standard: $20/month (4GB RAM, 50GB storage, dedicated CPU)

**Recommendation**: Start with free tier, upgrade to Starter ($7/month) if you need:
- More storage (>1GB)
- Better performance
- Automatic backups with longer retention

## Support

If you encounter issues:
1. Check [Render PostgreSQL Docs](https://render.com/docs/databases)
2. Verify DATABASE_URL format: `postgresql://user:password@host:port/database`
3. Check logs: `heroku logs --tail` or Render dashboard logs
4. Test locally first before deploying

## Next Steps

After successful migration:
1. Monitor database size in Render dashboard
2. Set up alerts for database issues
3. Configure regular backups (automatic on Render)
4. Consider upgrading to paid tier when ready
5. Implement database query optimization if needed
