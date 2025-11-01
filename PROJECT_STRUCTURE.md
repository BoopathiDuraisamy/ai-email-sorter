# Project Structure

```
email-sorter/
├── README.md                    # Main documentation
├── QUICKSTART.md               # Quick setup guide
├── DEPLOYMENT.md               # Production deployment guide
│
├── backend/                    # Node.js/Express backend
│   ├── package.json           # Dependencies and scripts
│   ├── jest.config.js         # Jest test configuration
│   ├── .env.example           # Environment variables template
│   ├── .gitignore
│   │
│   └── src/
│       ├── server.js          # Main Express server
│       │
│       ├── db/
│       │   ├── index.js       # Database queries and connection
│       │   └── migrate.js     # Database schema setup
│       │
│       ├── services/
│       │   ├── gmail.js       # Gmail API integration
│       │   ├── ai.js          # OpenAI categorization & summarization
│       │   ├── emailProcessor.js   # Email import orchestration
│       │   └── unsubscribe.js # Puppeteer unsubscribe automation
│       │
│       └── __tests__/
│           ├── ai.test.js
│           ├── api.test.js
│           └── unsubscribe.test.js
│
└── frontend/                   # React frontend
    ├── package.json           # Dependencies and scripts
    ├── vite.config.js         # Vite configuration
    ├── index.html             # HTML entry point
    ├── .gitignore
    │
    └── src/
        ├── main.jsx           # React entry point
        ├── App.jsx            # Main app with routing
        ├── index.css          # Global styles
        │
        ├── pages/
        │   ├── LoginPage.jsx         # Google OAuth login
        │   ├── DashboardPage.jsx     # Main dashboard
        │   ├── CategoryPage.jsx      # Email list per category
        │   └── EmailDetailPage.jsx   # Individual email view
        │
        ├── components/
        │   ├── Header.jsx            # App header
        │   └── CategoryModal.jsx     # Category add/edit modal
        │
        ├── hooks/
        │   └── useAuth.jsx           # Authentication context
        │
        ├── utils/
        │   └── api.js                # API client functions
        │
        ├── test/
        │   └── setup.js              # Test configuration
        │
        └── __tests__/
            ├── LoginPage.test.jsx
            └── CategoryModal.test.jsx
```

## Key Files Explained

### Backend

**server.js**
- Express server setup
- All API routes
- Passport OAuth configuration
- Cron job for automatic email processing (every 5 minutes)

**db/index.js**
- SQLite database connection
- Prepared statements for all queries
- Database helper functions

**db/migrate.js**
- Creates database schema
- Defines tables: users, gmail_accounts, categories, emails

**services/gmail.js**
- Gmail API authentication
- Fetch new emails
- Archive emails
- Parse email content

**services/ai.js**
- OpenAI GPT-4 integration
- Email categorization
- Email summarization

**services/emailProcessor.js**
- Orchestrates email import flow
- Fetches → Parses → Categorizes → Summarizes → Archives

**services/unsubscribe.js**
- Finds unsubscribe links in emails
- AI-powered Puppeteer automation (GPT-4 analyzes pages and decides actions)
- Handles forms, dropdowns, checkboxes, and multi-step confirmations
- Falls back to basic pattern matching without OpenAI API key

### Frontend

**App.jsx**
- React Router setup
- Private route protection
- Authentication provider

**pages/LoginPage.jsx**
- Google OAuth sign-in button
- Redirects to Google auth flow

**pages/DashboardPage.jsx**
- Category management (create, view, delete)
- Gmail account management
- Manual email processing trigger

**pages/CategoryPage.jsx**
- Display emails in a category
- Bulk select functionality
- Bulk delete and unsubscribe actions

**pages/EmailDetailPage.jsx**
- Full email content view
- AI summary display
- HTML and plain text toggle

**hooks/useAuth.jsx**
- Authentication state management
- User session handling
- Login/logout functions

**utils/api.js**
- Axios instance with credentials
- All API endpoint functions
- Centralized API communication

## Data Flow

### Email Import Flow
1. Cron job runs every 5 minutes (or manual trigger)
2. Fetch emails from Gmail API for all connected accounts
3. For each new email:
   - Parse email content (subject, body, sender)
   - Send to OpenAI for categorization
   - Send to OpenAI for summarization
   - Store in database
   - Archive in Gmail (remove from inbox)

### Authentication Flow
1. User clicks "Sign in with Google"
2. Redirected to Google OAuth consent screen
3. User authorizes app
4. Google redirects back with auth code
5. Backend exchanges code for tokens
6. User and tokens stored in database
7. Session created for user
8. Frontend receives user info

### Bulk Action Flow
1. User selects multiple emails in category view
2. Clicks "Delete" or "Unsubscribe"
3. Backend processes each selected email:
   - Delete: Remove from database
   - Unsubscribe: Parse HTML → Launch Puppeteer → Click unsubscribe
4. Results returned to frontend
5. Email list refreshed

## Database Schema

### users
- id, google_id, email, name, refresh_token, created_at

### gmail_accounts
- id, user_id (FK), email, refresh_token, created_at
- last_sync_at, last_error, status (for error tracking)

### categories
- id, user_id (FK), name, description, created_at

### emails
- id, user_id (FK), gmail_account_id (FK), category_id (FK)
- gmail_message_id, thread_id, subject, from_email, from_name
- body_text, body_html, summary
- received_at, archived_at, created_at

## API Endpoints

### Auth
- GET /api/auth/google - Initiate OAuth
- GET /api/auth/google/callback - OAuth callback
- GET /api/auth/me - Current user
- POST /api/auth/logout - Logout

### Gmail Accounts
- GET /api/gmail-accounts - List with email counts
- GET /api/gmail-accounts/connect - Get OAuth URL for adding account
- POST /api/gmail-accounts/:id/sync - Manually sync account
- DELETE /api/gmail-accounts/:id - Remove

### Categories
- GET /api/categories - List
- POST /api/categories - Create
- PUT /api/categories/:id - Update
- DELETE /api/categories/:id - Delete

### Emails
- GET /api/categories/:id/emails?account_id=X - List by category (with optional account filter)
- GET /api/emails/:id - Get details
- DELETE /api/emails/:id - Delete (moves to Gmail Trash, removes from database)
- POST /api/emails/bulk-delete - Delete multiple (moves to Gmail Trash, removes from database)
- POST /api/emails/bulk-unsubscribe - AI-powered unsubscribe from multiple emails
- POST /api/process-emails - Manual import for all accounts

## Testing

### Backend Tests
- AI service: Categorization and summarization
- Unsubscribe service: Link finding
- API routes: Authentication and authorization

### Frontend Tests
- LoginPage: Rendering and button presence
- CategoryModal: Form submission and data handling

## Environment Variables

### Backend Required
- GOOGLE_CLIENT_ID - From Google Cloud Console
- GOOGLE_CLIENT_SECRET - From Google Cloud Console
- OPENAI_API_KEY - From OpenAI
- SESSION_SECRET - Random string for session encryption
- GOOGLE_REDIRECT_URI - OAuth callback URL
- FRONTEND_URL - For CORS

### Defaults
- PORT - 3001
- NODE_ENV - development