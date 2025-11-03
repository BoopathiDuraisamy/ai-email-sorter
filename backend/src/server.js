import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import cron from 'node-cron';

import db, { userQueries, categoryQueries, emailQueries, gmailAccountQueries } from './db/index.js';
import { getAuthUrl, getTokensFromCode, getUserInfo, setCredentials, deleteEmail as deleteGmailEmail } from './services/gmail.js';
import { processNewEmails } from './services/emailProcessor.js';
import { unsubscribeFromEmail } from './services/unsubscribe.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Trust proxy - required for secure cookies on Render
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['set-cookie']
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
  resave: false,
  saveUninitialized: false,
  proxy: true, // Trust the reverse proxy
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' // Required for cross-domain cookies
    // Note: Don't set domain - let browser handle it with sameSite: 'none'
  }
}));
app.use(passport.initialize());
app.use(passport.session());

// Passport configuration
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_REDIRECT_URI
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      let user = await userQueries.findByGoogleId(profile.id);

      if (user) {
        // Update refresh token if provided
        if (refreshToken) {
          await userQueries.updateRefreshToken(refreshToken, user.id);
          user.refresh_token = refreshToken;
        }
      } else {
        // Create new user
        const result = await userQueries.create(
          profile.id,
          profile.emails[0].value,
          profile.displayName,
          refreshToken
        );
        user = await userQueries.findById(result.lastID);

        // Add primary Gmail account
        await gmailAccountQueries.create(
          user.id,
          profile.emails[0].value,
          refreshToken
        );
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }
));

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await userQueries.findById(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});

// Auth middleware
function requireAuth(req, res, next) {
  console.log('Auth check - Session ID:', req.sessionID);
  console.log('Auth check - Authenticated:', req.isAuthenticated());
  console.log('Auth check - User:', req.user);
  console.log('Auth check - Session:', req.session);
  console.log('Auth check - Cookies:', req.headers.cookie);

  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: 'Not authenticated' });
}

// Routes
app.get('/api/auth/google', passport.authenticate('google', {
  scope: [
    'profile',
    'email',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.readonly'
  ],
  accessType: 'offline',
  prompt: 'consent'
}));

app.get('/api/auth/google/callback',
  passport.authenticate('google', { failureRedirect: process.env.FRONTEND_URL }),
  (req, res) => {
    console.log('Auth callback successful - User:', req.user?.email);
    console.log('Session ID:', req.sessionID);
    console.log('Session:', req.session);
    res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173');
  }
);

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    id: req.user.id,
    email: req.user.email,
    name: req.user.name
  });
});

app.post('/api/auth/logout', (req, res) => {
  req.logout(() => {
    res.json({ success: true });
  });
});

// Gmail account routes
app.get('/api/gmail-accounts', requireAuth, async (req, res) => {
  const accounts = await gmailAccountQueries.getWithEmailCount(req.user.id);
  res.json(accounts);
});

// Get OAuth URL for adding a new account
app.get('/api/gmail-accounts/connect', requireAuth, (req, res) => {
  const state = JSON.stringify({ userId: req.user.id, action: 'add_account' });
  const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/google/add-account/callback`;
  const authUrl = getAuthUrl(state, redirectUri);
  res.json({ url: authUrl });
});

// Handle OAuth callback for adding accounts
app.get('/api/auth/google/add-account/callback', async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=no_code`);
    }

    // Verify and parse state
    let stateData;
    try {
      stateData = JSON.parse(state || '{}');
    } catch (e) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=invalid_state`);
    }

    if (stateData.action !== 'add_account' || !stateData.userId) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=invalid_state`);
    }

    // Verify user exists
    const user = await userQueries.findById(stateData.userId);
    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=user_not_found`);
    }

    // Use the same redirect URI for token exchange
    const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/google/add-account/callback`;
    const tokens = await getTokensFromCode(code, redirectUri);
    const auth = setCredentials(tokens);
    const userInfo = await getUserInfo(auth);

    // Check if this account is already connected
    const existingAccounts = await gmailAccountQueries.findByUser(stateData.userId);
    const accountExists = existingAccounts.some(acc => acc.email === userInfo.email);

    if (accountExists) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=account_exists`);
    }

    // Ensure we have a refresh token
    if (!tokens.refresh_token) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=no_refresh_token`);
    }

    await gmailAccountQueries.create(
      stateData.userId,
      userInfo.email,
      tokens.refresh_token
    );

    res.redirect(`${process.env.FRONTEND_URL}?account_added=true`);
  } catch (error) {
    console.error('Error adding account:', error);
    res.redirect(`${process.env.FRONTEND_URL}?error=auth_failed`);
  }
});

app.post('/api/gmail-accounts', requireAuth, async (req, res) => {
  try {
    const { code } = req.body;
    const tokens = await getTokensFromCode(code);
    const auth = setCredentials(tokens);
    const userInfo = await getUserInfo(auth);

    const result = await gmailAccountQueries.create(
      req.user.id,
      userInfo.email,
      tokens.refresh_token
    );

    res.json({ id: result.lastID, email: userInfo.email });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/gmail-accounts/:id', requireAuth, async (req, res) => {
  await gmailAccountQueries.delete(parseInt(req.params.id), req.user.id);
  res.json({ success: true });
});

// Category routes
app.get('/api/categories', requireAuth, async (req, res) => {
  const categories = await categoryQueries.findByUser(req.user.id);
  res.json(categories);
});

app.post('/api/categories', requireAuth, async (req, res) => {
  const { name, description } = req.body;

  if (!name || !description) {
    return res.status(400).json({ error: 'Name and description required' });
  }

  try {
    const result = await categoryQueries.create(req.user.id, name, description);
    const category = await categoryQueries.findById(result.lastID, req.user.id);
    res.json(category);
  } catch (error) {
    console.error('Error creating category:', error);
    // Check if it's a unique constraint violation
    if (error.code === '23505' || error.message?.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'Category name must be unique' });
    }
    res.status(500).json({ error: 'Failed to create category: ' + error.message });
  }
});

app.put('/api/categories/:id', requireAuth, async (req, res) => {
  const { name, description } = req.body;
  await categoryQueries.update(name, description, parseInt(req.params.id), req.user.id);
  const category = await categoryQueries.findById(parseInt(req.params.id), req.user.id);
  res.json(category);
});

app.delete('/api/categories/:id', requireAuth, async (req, res) => {
  await categoryQueries.delete(parseInt(req.params.id), req.user.id);
  res.json({ success: true });
});

// Email routes
app.get('/api/categories/:id/emails', requireAuth, async (req, res) => {
  const categoryId = parseInt(req.params.id);
  const accountId = req.query.account_id ? parseInt(req.query.account_id) : null;

  let emails;
  if (accountId) {
    emails = await emailQueries.findByCategoryAndAccount(categoryId, req.user.id, accountId);
  } else {
    emails = await emailQueries.findByCategory(categoryId, req.user.id);
  }

  res.json(emails);
});

app.get('/api/emails/:id', requireAuth, async (req, res) => {
  const email = await emailQueries.findById(parseInt(req.params.id), req.user.id);
  if (!email) {
    return res.status(404).json({ error: 'Email not found' });
  }
  res.json(email);
});

app.delete('/api/emails/:id', requireAuth, async (req, res) => {
  try {
    const emailId = parseInt(req.params.id);

    // Get email info to get Gmail message ID and account
    const email = await emailQueries.findById(emailId, req.user.id);
    if (!email) {
      return res.status(404).json({ error: 'Email not found' });
    }

    // Get Gmail account to get refresh token
    const account = await gmailAccountQueries.findById(email.gmail_account_id);

    // Delete from Gmail
    try {
      await deleteGmailEmail(account.refresh_token, email.gmail_message_id);
    } catch (gmailError) {
      console.error('Error deleting from Gmail:', gmailError);
      // Continue to delete from database even if Gmail delete fails
    }

    // Delete from database
    await emailQueries.delete(emailId, req.user.id);

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting email:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/emails/bulk-delete', requireAuth, async (req, res) => {
  const { emailIds } = req.body;
  if (!Array.isArray(emailIds) || emailIds.length === 0) {
    return res.status(400).json({ error: 'Email IDs required' });
  }

  try {
    const errors = [];

    // Delete each email from Gmail first
    for (const emailId of emailIds) {
      try {
        const email = await emailQueries.findById(emailId, req.user.id);
        if (email) {
          const account = await gmailAccountQueries.findById(email.gmail_account_id);
          if (account) {
            await deleteGmailEmail(account.refresh_token, email.gmail_message_id);
          }
        }
      } catch (error) {
        console.error(`Error deleting email ${emailId} from Gmail:`, error);
        errors.push({ emailId, error: error.message });
      }
    }

    // Delete from database
    await emailQueries.deleteMultiple(emailIds, req.user.id);

    res.json({ success: true, errors });
  } catch (error) {
    console.error('Error in bulk delete:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/emails/bulk-unsubscribe', requireAuth, async (req, res) => {
  const { emailIds } = req.body;
  if (!Array.isArray(emailIds) || emailIds.length === 0) {
    return res.status(400).json({ error: 'Email IDs required' });
  }

  // Set longer timeout for this endpoint (5 minutes)
  req.setTimeout(300000);

  const results = [];
  const concurrency = 3; // Process 3 unsubscribes in parallel

  try {
    // Process emails in batches with concurrency limit
    for (let i = 0; i < emailIds.length; i += concurrency) {
      const batch = emailIds.slice(i, i + concurrency);

      const batchPromises = batch.map(async (emailId) => {
        try {
          const email = await emailQueries.findById(emailId, req.user.id);
          if (email && email.body_html) {
            const result = await unsubscribeFromEmail(email.body_html);
            return { emailId, ...result };
          } else {
            return { emailId, success: false, error: 'No email body found' };
          }
        } catch (error) {
          console.error(`Error unsubscribing email ${emailId}:`, error);
          return { emailId, success: false, error: error.message };
        }
      });

      const batchResults = await Promise.allSettled(batchPromises);

      batchResults.forEach((result) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({ success: false, error: result.reason?.message || 'Unknown error' });
        }
      });
    }

    res.json({ results });
  } catch (error) {
    console.error('Error in bulk unsubscribe:', error);
    res.status(500).json({ error: error.message, results });
  }
});

// Email processing
app.post('/api/process-emails', requireAuth, async (req, res) => {
  try {
    const result = await processNewEmails(req.user.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Process emails for a specific account
app.post('/api/gmail-accounts/:id/sync', requireAuth, async (req, res) => {
  try {
    const accountId = parseInt(req.params.id);
    const { processAccountEmails } = await import('./services/emailProcessor.js');
    const result = await processAccountEmails(req.user.id, accountId);
    res.json(result);
  } catch (error) {
    console.error('Error syncing account:', error);
    res.status(500).json({
      error: error.message,
      processed: 0,
      errors: [{ error: error.message }]
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Scheduled email processing (every 5 minutes)
cron.schedule('*/5 * * * *', async () => {
  console.log('Running scheduled email processing...');
  try {
    // Get all users
    const users = await db.query('SELECT id FROM users', []);
    for (const user of users) {
      try {
        await processNewEmails(user.id);
      } catch (error) {
        console.error(`Error processing emails for user ${user.id}:`, error);
      }
    }
  } catch (error) {
    console.error('Error in scheduled email processing:', error);
  }
});

// Only start server if not being imported for testing
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;