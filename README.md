# AI Email Sorter

An intelligent email management application that uses AI to automatically categorize, summarize, and organize your Gmail messages.

## Features

- **Google OAuth Authentication**: Sign in with your Google account
- **Multiple Gmail Accounts**: Connect and manage multiple Gmail inboxes
- **Custom Categories**: Define your own email categories with AI-powered descriptions
- **AI Categorization**: Automatically sorts incoming emails into your categories using GPT-4
- **AI Summaries**: Each email gets a concise, actionable summary
- **Auto-Archive**: Processed emails are automatically archived in Gmail
- **Bulk Actions**: Select multiple emails to delete (moves to Gmail Trash) or unsubscribe at once
- **Smart Unsubscribe**: AI agent automatically finds and clicks unsubscribe links, fills forms, and handles multi-step flows
- **Automatic Processing**: Emails are processed every 5 minutes automatically
- **Account Filtering**: Filter emails by specific Gmail account in category views

## Tech Stack

### Backend
- Node.js + Express
- SQLite database
- Google Gmail API
- OpenAI API (GPT-4)
- Puppeteer (for unsubscribe automation)
- Jest (testing)

### Frontend
- React + Vite
- React Router
- Axios
- Vitest + Testing Library

## Prerequisites

- Node.js 18+
- Google Cloud Project with Gmail API enabled
- OpenAI API key

## Setup Instructions

### 1. Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable Gmail API:
   - Go to "APIs & Services" > "Library"
   - Search for "Gmail API" and enable it
4. Create OAuth 2.0 credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Application type: "Web application"
   - Authorized redirect URIs (add BOTH):
     - `http://localhost:3001/api/auth/google/callback` (for initial login)
     - `http://localhost:3001/api/auth/google/add-account/callback` (for adding additional accounts)
   - Copy the Client ID and Client Secret
5. Configure OAuth consent screen:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Set it to "External" for testing
   - Add your Gmail address as a test user
   - Add required scopes:
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
     - `.../auth/gmail.modify`
     - `.../auth/gmail.readonly`

### 2. Backend Setup

```bash
cd backend
npm install

# Create .env file
cp .env.example .env

# Edit .env with your credentials:
# - GOOGLE_CLIENT_ID
# - GOOGLE_CLIENT_SECRET
# - OPENAI_API_KEY
# - SESSION_SECRET (generate a random string)

# Run database migrations
npm run db:migrate

# Start the server
npm run dev
```

The backend will run on `http://localhost:3001`

### 3. Frontend Setup

```bash
cd frontend
npm install

# Start the development server
npm run dev
```

The frontend will run on `http://localhost:5173`

### 4. First Time Usage

1. Navigate to `http://localhost:5173`
2. Click "Sign in with Google"
3. Authorize the application
4. Add email categories with descriptions (e.g., "Newsletters: Marketing emails and updates")
5. Click "Process New Emails" to import and categorize emails
6. Emails will be processed automatically every 5 minutes

## Testing

### Backend Tests
```bash
cd backend
npm test
```

### Frontend Tests
```bash
cd frontend
npm test
```

## API Endpoints

### Authentication
- `GET /api/auth/google` - Initiate Google OAuth
- `GET /api/auth/google/callback` - OAuth callback
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout

### Gmail Accounts
- `GET /api/gmail-accounts` - List connected accounts with email counts
- `GET /api/gmail-accounts/connect` - Get OAuth URL for adding new account
- `POST /api/gmail-accounts/:id/sync` - Manually sync specific account
- `DELETE /api/gmail-accounts/:id` - Remove account

### Categories
- `GET /api/categories` - List categories
- `POST /api/categories` - Create category
- `PUT /api/categories/:id` - Update category
- `DELETE /api/categories/:id` - Delete category

### Emails
- `GET /api/categories/:id/emails?account_id=X` - List emails in category (optionally filter by account)
- `GET /api/emails/:id` - Get email details
- `DELETE /api/emails/:id` - Delete email (moves to Gmail Trash, removes from database)
- `POST /api/emails/bulk-delete` - Delete multiple emails (moves to Gmail Trash, removes from database)
- `POST /api/emails/bulk-unsubscribe` - AI-powered unsubscribe from multiple emails
- `POST /api/process-emails` - Manually trigger email processing for all accounts

## Architecture

### Email Processing Flow

1. **Fetch**: Gmail API fetches new emails from all connected accounts
2. **Parse**: Extract subject, body, sender info
3. **Categorize**: OpenAI API determines best category based on descriptions
4. **Summarize**: OpenAI API generates concise summary
5. **Store**: Save to SQLite database
6. **Archive**: Remove from Gmail inbox (keeps in All Mail)

### AI-Powered Unsubscribe Automation

1. Parse email HTML for unsubscribe links
2. Launch headless browser (Puppeteer)
3. Navigate to unsubscribe page
4. **AI Analysis**: GPT-4 analyzes page content and interactive elements
5. **Smart Decision**: AI decides which buttons to click, forms to fill, dropdowns to select
6. **Multi-Step Support**: Handles confirmation pages and complex flows
7. **Fallback**: Uses basic pattern matching if AI is not available
8. Completes unsubscribe process automatically

**Features:**
- ✅ Clicks "Unsubscribe", "Confirm", "Yes" buttons
- ✅ Avoids "Cancel" or "Keep subscribed" options
- ✅ Selects "Unsubscribe from all" in dropdowns
- ✅ Fills email confirmation fields
- ✅ Checks opt-out checkboxes

## Environment Variables

### Backend (.env)
```
PORT=3001
NODE_ENV=development
SESSION_SECRET=your-session-secret
FRONTEND_URL=http://localhost:5173
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3001/api/auth/google/callback
OPENAI_API_KEY=your-openai-key
# DATABASE_URL=postgresql://user:password@localhost:5432/database (optional, defaults to SQLite)
```

**Database Options:**
- **SQLite (default)**: No configuration needed - works out of the box for development
- **PostgreSQL**: Set `DATABASE_URL` environment variable (recommended for production)
- See [POSTGRES_MIGRATION.md](./POSTGRES_MIGRATION.md) for PostgreSQL setup guide

## Database Schema

### Tables
- **users**: User accounts from Google OAuth
- **gmail_accounts**: Connected Gmail accounts (with sync status and error tracking)
- **categories**: User-defined email categories
- **emails**: Imported and categorized emails (linked to specific Gmail accounts)

## Security Notes

- This is a development application for testing
- Google requires security review for production apps with Gmail scopes
- Store credentials securely and never commit .env files
- Use HTTPS in production
- Implement rate limiting for API endpoints

## Deployment

### Quick Deploy to Render.com ⭐ Recommended

This repository includes a `render.yaml` Blueprint for automated deployment:

1. Push your code to GitHub
2. Go to [Render Dashboard](https://dashboard.render.com/)
3. Click **"New +"** → **"Blueprint"**
4. Connect your GitHub repository
5. Render will automatically create both backend and frontend services
6. Set environment variables for both services (see RENDER_DEPLOYMENT.md)
7. Update Google OAuth redirect URIs for production URLs

**Documentation:**
- See [RENDER_DEPLOYMENT.md](./RENDER_DEPLOYMENT.md) for complete deployment guide
- See [DEPLOYMENT.md](./DEPLOYMENT.md) for production checklist and other hosting options

**Key Files:**
- `render.yaml` - Automated Render.com configuration
- `frontend/public/_redirects` - SPA routing for static hosting
- Build commands are pre-configured in package.json files

### Other Deployment Options

- **Vercel/Netlify** - Frontend static hosting
- **AWS/Google Cloud/Azure** - Full control with VMs or containers
- **Heroku/Railway** - Alternative PaaS platforms

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed production deployment checklist including database migration, security hardening, and monitoring setup.

## Troubleshooting

**Issue**: "Access blocked" when signing in with Google
- **Solution**: Add your Gmail as a test user in Google Cloud Console OAuth consent screen

**Issue**: Emails not being imported
- **Solution**: Check that Gmail API is enabled and credentials are correct

**Issue**: Unsubscribe not working
- **Solution**: Some websites block automated unsubscribe attempts. This is a best-effort feature.

## Future Enhancements

- Email search and filtering
- Custom rules and automation
- Email templates and quick replies
- Mobile app
- Advanced analytics and insights
- Integration with other email providers

## License

MIT