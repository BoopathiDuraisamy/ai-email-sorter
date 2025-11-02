# Deploying to Render.com

This guide walks you through deploying the AI Email Sorter to Render.com.

## Overview

The app consists of two services:
1. **Backend** (Node.js/Express API) - Web Service
2. **Frontend** (React/Vite) - Static Site

## Prerequisites

- [ ] GitHub account (to connect repository)
- [ ] Render.com account (free tier available)
- [ ] Google OAuth credentials configured for production URLs
- [ ] OpenAI API key

## Deployment Options

You have two ways to deploy this application to Render:

### Option A: Automated Deployment (Using render.yaml) ⭐ Recommended

The repository includes a `render.yaml` file that automatically configures both services. Simply:

1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click **"New +"** → **"Blueprint"**
3. Connect your GitHub repository
4. Render will detect the `render.yaml` and create both services automatically
5. Set the required environment variables in each service after creation:

**Backend Environment Variables:**
```bash
SESSION_SECRET=<generate-with-command-below>
FRONTEND_URL=https://your-frontend-app.onrender.com
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=https://your-backend-app.onrender.com/api/auth/google/callback
OPENAI_API_KEY=your-openai-api-key
```

**Frontend Environment Variables:**
```bash
VITE_API_URL=https://your-backend-app.onrender.com
```

**Generate SESSION_SECRET:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Then follow Step 1.2 below to update Google OAuth settings.

### Option B: Manual Deployment

Follow the detailed step-by-step instructions below.

## Step 1: Prepare Your Repository

### 1.1 Push to GitHub

```bash
git add .
git commit -m "Prepare for Render deployment"
git push origin main
```

### 1.2 Important: Update Google OAuth Settings

In [Google Cloud Console](https://console.cloud.google.com/):
1. Go to "APIs & Services" > "Credentials"
2. Edit your OAuth 2.0 Client ID
3. Add authorized redirect URIs:
   - `https://your-backend-app.onrender.com/api/auth/google/callback`
   - `https://your-backend-app.onrender.com/api/auth/google/add-account/callback`
   - Replace `your-backend-app` with your actual Render backend service name

## Step 2: Deploy Backend (Web Service)

### 2.1 Create Backend Service

1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click **"New +"** → **"Web Service"**
3. Connect your GitHub repository
4. Configure:

**Basic Settings:**
- **Name**: `email-sorter-backend` (or your preferred name)
- **Region**: Choose closest to you
- **Branch**: `main`
- **Root Directory**: `backend`
- **Runtime**: `Node`
- **Build Command**: `npm install && npm run db:migrate`
- **Start Command**: `npm start`
- **Instance Type**: Free (or paid for better performance)

### 2.2 Set Environment Variables

In the **Environment** section, add:

```bash
NODE_ENV=production
PORT=10000
SESSION_SECRET=<generate-strong-random-string>
FRONTEND_URL=https://your-frontend-app.onrender.com
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=https://your-backend-app.onrender.com/api/auth/google/callback
OPENAI_API_KEY=your-openai-api-key
```

**Generate SESSION_SECRET:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Important Notes:**
- Replace `your-frontend-app` and `your-backend-app` with your actual Render service names
- You'll update `FRONTEND_URL` after deploying frontend in Step 3

### 2.3 Deploy

1. Click **"Create Web Service"**
2. Wait for deployment (5-10 minutes)
3. Note your backend URL: `https://your-backend-app.onrender.com`

## Step 3: Deploy Frontend (Static Site)

### 3.1 Create Frontend Service

1. Click **"New +"** → **"Static Site"**
2. Connect your GitHub repository
3. Configure:

**Basic Settings:**
- **Name**: `email-sorter-frontend` (or your preferred name)
- **Region**: Choose closest to you
- **Branch**: `main`
- **Root Directory**: `frontend`
- **Build Command**: `npm install && npm run build`
- **Publish Directory**: `dist`

### 3.2 Set Environment Variables

In the **Environment** section, add:

```bash
VITE_API_URL=https://your-backend-app.onrender.com
```

Replace `your-backend-app` with your actual backend service name.

### 3.3 Configure Redirects

The `frontend/public/_redirects` file is already included in the repository:

```
/*    /index.html   200
```

This ensures React Router works properly on Render's static hosting.

### 3.4 Deploy

1. Click **"Create Static Site"**
2. Wait for deployment (3-5 minutes)
3. Note your frontend URL: `https://your-frontend-app.onrender.com`

## Step 4: Update Backend Environment

1. Go back to your **Backend Web Service** settings
2. Update environment variable:
   ```bash
   FRONTEND_URL=https://your-frontend-app.onrender.com
   ```
3. Save changes (triggers automatic redeploy)

## Step 5: Update Frontend API URL

### Option A: Using Environment Variable (Recommended)

Update `frontend/src/utils/api.js`:

```javascript
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});
```

Then set `VITE_API_URL` in Render frontend environment variables.

### Option B: Using Production Check

```javascript
const API_URL = import.meta.env.PROD
  ? 'https://your-backend-app.onrender.com'
  : '/api';

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});
```

## Step 6: Database Considerations

⚠️ **Important**: Render's free tier may clear SQLite database on restart.

### Option A: Accept Data Loss (Free Tier - SQLite)
- SQLite works but data may be lost on container restart
- Good for testing/demo
- No additional configuration needed

### Option B: Use PostgreSQL (Recommended for Production) ⭐

The application now supports PostgreSQL out of the box! Simply:

1. **Create PostgreSQL Database on Render:**
   - Click **"New +"** → **"PostgreSQL"**
   - Name: `email-sorter-db`
   - Region: Same as backend service
   - Instance Type: Free (or paid for better performance)

2. **Add DATABASE_URL to Backend Environment Variables:**
   ```bash
   DATABASE_URL=<internal-database-url-from-render>
   ```

3. **Redeploy** - The migration will run automatically!

**No code changes needed!** The application automatically detects PostgreSQL and uses it instead of SQLite.

**See [POSTGRES_MIGRATION.md](./POSTGRES_MIGRATION.md) for detailed PostgreSQL setup guide.**

## Step 7: CORS Configuration

Ensure backend CORS allows frontend:

Update `backend/src/server.js`:
```javascript
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
```

## Step 8: Test Deployment

1. Visit your frontend URL: `https://your-frontend-app.onrender.com`
2. Click "Sign in with Google"
3. Verify OAuth flow works
4. Add a category
5. Click "Add Account" to test multi-account setup
6. Test email processing

## Common Issues

### Issue: "Unauthorized" on login
**Solution**: Check `FRONTEND_URL` and `GOOGLE_REDIRECT_URI` are correct

### Issue: CORS errors
**Solution**: Verify CORS origin matches frontend URL exactly

### Issue: Database resets
**Solution**: Migrate to PostgreSQL or use paid tier with persistent disk

### Issue: "Cannot connect to server"
**Solution**: Check `VITE_API_URL` in frontend environment variables

### Issue: OAuth redirect fails
**Solution**: Verify both redirect URIs are added in Google Cloud Console

## Free Tier Limitations

Render.com free tier:
- ✅ 750 hours/month (enough for one service)
- ⚠️ Spins down after 15 minutes of inactivity (cold starts)
- ⚠️ No persistent disk (data may be lost)
- ⚠️ Limited build minutes

**Recommendations:**
- Use paid tier ($7/month) for persistent data
- Or migrate to PostgreSQL database ($7/month)

## Cost Estimate

**Free Tier:**
- Backend: Free (with limitations)
- Frontend: Free
- **Total: $0/month**

**Production Setup:**
- Backend: $7/month (Starter)
- Frontend: Free
- PostgreSQL: $7/month (optional but recommended)
- **Total: $7-14/month**

## Monitoring

1. **Logs**: View in Render Dashboard → Service → Logs
2. **Metrics**: View in Render Dashboard → Service → Metrics
3. **Alerts**: Set up in Settings → Notifications

## Updating Your App

Render auto-deploys when you push to GitHub:

```bash
git add .
git commit -m "Update feature"
git push origin main
```

Render will automatically rebuild and deploy both services.

## Manual Deploy

If auto-deploy is disabled:
1. Go to Render Dashboard
2. Select your service
3. Click "Manual Deploy" → "Deploy latest commit"

## Environment-Specific Features

**Production checklist:**
- [ ] Strong SESSION_SECRET generated
- [ ] CORS configured correctly
- [ ] Both Google OAuth redirect URIs added
- [ ] HTTPS enabled (automatic on Render)
- [ ] Database persistence (PostgreSQL recommended)
- [ ] Error logging configured
- [ ] API rate limiting enabled

## Rollback

To rollback to previous version:
1. Go to Render Dashboard
2. Select service
3. Click "Rollback" → Choose previous deploy
4. Confirm rollback

## Support

- [Render Documentation](https://render.com/docs)
- [Render Community](https://community.render.com/)
- [GitHub Issues](https://github.com/your-repo/issues)

## Next Steps

After successful deployment:
1. Set up custom domain (optional)
2. Configure SSL certificate (automatic with custom domain)
3. Set up monitoring and alerts
4. Submit Google OAuth for verification (for production use)
5. Implement database backups
6. Add error tracking (Sentry, etc.)
