# Quick Start Guide

## Prerequisites
- Node.js 18 or higher
- A Google account
- An OpenAI API key

## Setup Steps

### 1. Google Cloud Console Setup (5 minutes)

1. Go to https://console.cloud.google.com/
2. Create a new project
3. Enable Gmail API:
   - Navigate to "APIs & Services" > "Library"
   - Search "Gmail API" and click Enable
4. Create OAuth credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Choose "Web application"
   - Add authorized redirect URIs (add BOTH):
     - `http://localhost:3001/api/auth/google/callback`
     - `http://localhost:3001/api/auth/google/add-account/callback`
   - Save the Client ID and Client Secret
5. Configure OAuth consent:
   - Go to "OAuth consent screen"
   - Choose "External" for testing
   - Fill in app name and your email
   - Add scopes: email, profile, gmail.modify, gmail.readonly
   - Add your Gmail address as a test user

### 2. Install Backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env`:
```
GOOGLE_CLIENT_ID=your-client-id-here
GOOGLE_CLIENT_SECRET=your-client-secret-here
OPENAI_API_KEY=your-openai-key-here
SESSION_SECRET=random-string-here
```

Initialize database and start:
```bash
npm run db:migrate
npm run dev
```

### 3. Install Frontend

```bash
cd frontend
npm install
npm run dev
```

### 4. Use the App

1. Open http://localhost:5173
2. Click "Sign in with Google"
3. Add categories (e.g., "Newsletters", "Receipts", "Work Emails")
4. Click "Process New Emails" to start importing

## Tips

- Be specific with category descriptions - this helps the AI categorize better
- The app automatically processes new emails every 5 minutes
- Test with a small number of emails first
- **Multiple Accounts**: Add multiple Gmail accounts - all use the same categories
- **Deleting Emails**: Moves emails to Gmail Trash (recoverable for 30 days)
- **AI Unsubscribe**: Works best with OpenAI API key configured, falls back to basic pattern matching without it
- The unsubscribe feature works best-effort (some sites block automation)

## Common Issues

**"Access blocked" error**: Add your Gmail as a test user in Google Cloud Console

**No emails importing**: Check your Google credentials and API is enabled

**Tests failing**: Make sure you have all dependencies installed

## Next Steps

Once running, you can:
- Add multiple Gmail accounts
- Create custom categories for your workflow
- Use bulk actions to clean up your inbox
- View AI summaries of each email
- Automatically unsubscribe from unwanted emails

For detailed documentation, see README.md