import { google } from 'googleapis';
import { Buffer } from 'buffer';

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

export function getAuthUrl(state = null, redirectUri = null) {
  // Create a new OAuth client if custom redirect URI is provided
  const client = redirectUri
    ? new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        redirectUri
      )
    : oauth2Client;

  const options = {
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/gmail.readonly'
    ],
    prompt: 'consent'
  };

  if (state) {
    options.state = state;
  }

  return client.generateAuthUrl(options);
}

export async function getTokensFromCode(code, redirectUri = null) {
  const client = redirectUri
    ? new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        redirectUri
      )
    : oauth2Client;

  const { tokens } = await client.getToken(code);
  return tokens;
}

export function setCredentials(tokens) {
  oauth2Client.setCredentials(tokens);
  return oauth2Client;
}

export async function getUserInfo(auth) {
  const oauth2 = google.oauth2({ version: 'v2', auth });
  const { data } = await oauth2.userinfo.get();
  return data;
}

export async function fetchNewEmails(refreshToken, lastHistoryId = null) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  auth.setCredentials({ refresh_token: refreshToken });

  const gmail = google.gmail({ version: 'v1', auth });

  try {
    // Get recent messages (last 24 hours if no history ID)
    const query = lastHistoryId 
      ? undefined 
      : `after:${Math.floor(Date.now() / 1000) - 86400}`;
    
    const response = await gmail.users.messages.list({
      userId: 'me',
      q: query,
      maxResults: 50
    });

    const messages = response.data.messages || [];

    // Fetch all messages in parallel for faster processing
    const fullMessages = await Promise.all(
      messages.map(message =>
        gmail.users.messages.get({
          userId: 'me',
          id: message.id,
          format: 'full'
        }).then(response => response.data)
      )
    );

    return fullMessages;
  } catch (error) {
    console.error('Error fetching emails:', error);
    throw error;
  }
}

export async function archiveEmail(refreshToken, messageId) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  auth.setCredentials({ refresh_token: refreshToken });

  const gmail = google.gmail({ version: 'v1', auth });

  try {
    await gmail.users.messages.modify({
      userId: 'me',
      id: messageId,
      requestBody: {
        removeLabelIds: ['INBOX']
      }
    });
  } catch (error) {
    console.error('Error archiving email:', error);
    throw error;
  }
}

export async function deleteEmail(refreshToken, messageId) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  auth.setCredentials({ refresh_token: refreshToken });

  const gmail = google.gmail({ version: 'v1', auth });

  try {
    // Move to trash instead of permanently deleting (requires only gmail.modify scope)
    await gmail.users.messages.trash({
      userId: 'me',
      id: messageId
    });
  } catch (error) {
    console.error('Error moving email to trash in Gmail:', error);
    throw error;
  }
}

export function parseEmail(message) {
  const headers = message.payload.headers;
  const subject = headers.find(h => h.name === 'Subject')?.value || '';
  const from = headers.find(h => h.name === 'From')?.value || '';
  const date = headers.find(h => h.name === 'Date')?.value || '';
  
  // Parse from field
  const fromMatch = from.match(/^(.*?)\s*<(.+?)>$/) || from.match(/^(.+)$/);
  const fromName = fromMatch?.[1]?.trim() || '';
  const fromEmail = fromMatch?.[2]?.trim() || from;

  // Get body
  let bodyText = '';
  let bodyHtml = '';

  function getBody(part) {
    if (part.mimeType === 'text/plain' && part.body.data) {
      bodyText = Buffer.from(part.body.data, 'base64').toString('utf-8');
    } else if (part.mimeType === 'text/html' && part.body.data) {
      bodyHtml = Buffer.from(part.body.data, 'base64').toString('utf-8');
    }

    if (part.parts) {
      part.parts.forEach(getBody);
    }
  }

  getBody(message.payload);

  return {
    messageId: message.id,
    threadId: message.threadId,
    subject,
    fromEmail,
    fromName,
    bodyText,
    bodyHtml,
    receivedAt: new Date(parseInt(message.internalDate)).toISOString(),
  };
}