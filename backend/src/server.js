import express from 'express';
import cors from 'cors';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import dotenv from 'dotenv';
import cron from 'node-cron';

import db, { userQueries, categoryQueries, emailQueries, gmailAccountQueries } from './db/index.js';
import { getAuthUrl, getTokensFromCode, getUserInfo, setCredentials } from './services/gmail.js';
import { processNewEmails } from './services/emailProcessor.js';
import { unsubscribeFromEmail } from './services/unsubscribe.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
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
      let user = userQueries.findByGoogleId.get(profile.id);
      
      if (user) {
        // Update refresh token if provided
        if (refreshToken) {
          userQueries.updateRefreshToken.run(refreshToken, user.id);
          user.refresh_token = refreshToken;
        }
      } else {
        // Create new user
        const result = userQueries.create.run(
          profile.id,
          profile.emails[0].value,
          profile.displayName,
          refreshToken
        );
        user = userQueries.findById.get(result.lastInsertRowid);

        // Add primary Gmail account
        gmailAccountQueries.create.run(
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

passport.deserializeUser((id, done) => {
  try {
    const user = userQueries.findById.get(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});

// Auth middleware
function requireAuth(req, res, next) {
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
app.get('/api/gmail-accounts', requireAuth, (req, res) => {
  const accounts = gmailAccountQueries.findByUser.all(req.user.id);
  res.json(accounts.map(a => ({ id: a.id, email: a.email })));
});

app.post('/api/gmail-accounts', requireAuth, async (req, res) => {
  try {
    const { code } = req.body;
    const tokens = await getTokensFromCode(code);
    const auth = setCredentials(tokens);
    const userInfo = await getUserInfo(auth);

    const result = gmailAccountQueries.create.run(
      req.user.id,
      userInfo.email,
      tokens.refresh_token
    );

    res.json({ id: result.lastInsertRowid, email: userInfo.email });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/gmail-accounts/:id', requireAuth, (req, res) => {
  gmailAccountQueries.delete.run(parseInt(req.params.id), req.user.id);
  res.json({ success: true });
});

// Category routes
app.get('/api/categories', requireAuth, (req, res) => {
  const categories = categoryQueries.findByUser.all(req.user.id);
  res.json(categories);
});

app.post('/api/categories', requireAuth, (req, res) => {
  const { name, description } = req.body;
  
  if (!name || !description) {
    return res.status(400).json({ error: 'Name and description required' });
  }

  try {
    const result = categoryQueries.create.run(req.user.id, name, description);
    const category = categoryQueries.findById.get(result.lastInsertRowid, req.user.id);
    res.json(category);
  } catch (error) {
    res.status(400).json({ error: 'Category name must be unique' });
  }
});

app.put('/api/categories/:id', requireAuth, (req, res) => {
  const { name, description } = req.body;
  categoryQueries.update.run(name, description, parseInt(req.params.id), req.user.id);
  const category = categoryQueries.findById.get(parseInt(req.params.id), req.user.id);
  res.json(category);
});

app.delete('/api/categories/:id', requireAuth, (req, res) => {
  categoryQueries.delete.run(parseInt(req.params.id), req.user.id);
  res.json({ success: true });
});

// Email routes
app.get('/api/categories/:id/emails', requireAuth, (req, res) => {
  const emails = emailQueries.findByCategory.all(parseInt(req.params.id), req.user.id);
  res.json(emails);
});

app.get('/api/emails/:id', requireAuth, (req, res) => {
  const email = emailQueries.findById.get(parseInt(req.params.id), req.user.id);
  if (!email) {
    return res.status(404).json({ error: 'Email not found' });
  }
  res.json(email);
});

app.delete('/api/emails/:id', requireAuth, (req, res) => {
  emailQueries.delete.run(parseInt(req.params.id), req.user.id);
  res.json({ success: true });
});

app.post('/api/emails/bulk-delete', requireAuth, (req, res) => {
  const { emailIds } = req.body;
  if (!Array.isArray(emailIds) || emailIds.length === 0) {
    return res.status(400).json({ error: 'Email IDs required' });
  }
  emailQueries.deleteMultiple(emailIds, req.user.id);
  res.json({ success: true });
});

app.post('/api/emails/bulk-unsubscribe', requireAuth, async (req, res) => {
  const { emailIds } = req.body;
  if (!Array.isArray(emailIds) || emailIds.length === 0) {
    return res.status(400).json({ error: 'Email IDs required' });
  }

  const results = [];
  for (const emailId of emailIds) {
    const email = emailQueries.findById.get(emailId, req.user.id);
    if (email && email.body_html) {
      const result = await unsubscribeFromEmail(email.body_html);
      results.push({ emailId, ...result });
    }
  }

  res.json({ results });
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

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Scheduled email processing (every 5 minutes)
cron.schedule('*/5 * * * *', async () => {
  console.log('Running scheduled email processing...');
  const users = db.prepare('SELECT id FROM users').all();
  for (const user of users) {
    try {
      await processNewEmails(user.id);
    } catch (error) {
      console.error(`Error processing emails for user ${user.id}:`, error);
    }
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;