import { fetchNewEmails, parseEmail, archiveEmail } from './gmail.js';
import { categorizeEmail, summarizeEmail } from './ai.js';
import { categoryQueries, emailQueries, gmailAccountQueries } from '../db/index.js';

export async function processNewEmails(userId) {
  const accounts = gmailAccountQueries.findByUser.all(userId);
  const categories = categoryQueries.findByUser.all(userId);

  if (categories.length === 0) {
    console.log('No categories defined for user', userId);
    return { processed: 0, errors: [] };
  }

  let totalProcessed = 0;
  const errors = [];

  for (const account of accounts) {
    try {
      const messages = await fetchNewEmails(account.refresh_token);

      for (const message of messages) {
        try {
          // Check if we already have this email
          const existing = emailQueries.findByGmailMessageId.get(message.id);
          if (existing) {
            continue;
          }

          const parsed = parseEmail(message);

          // Categorize email
          const category = await categorizeEmail(parsed, categories);

          // Summarize email
          const summary = await summarizeEmail(parsed);

          // Save to database
          emailQueries.create.run(
            userId,
            account.id,
            category?.id || null,
            parsed.messageId,
            parsed.threadId,
            parsed.subject,
            parsed.fromEmail,
            parsed.fromName,
            parsed.bodyText,
            parsed.bodyHtml,
            summary,
            parsed.receivedAt
          );

          // Archive the email in Gmail
          await archiveEmail(account.refresh_token, message.id);

          totalProcessed++;
        } catch (error) {
          console.error('Error processing message:', error);
          errors.push({ messageId: message.id, error: error.message });
        }
      }

      // Update account sync status on success
      gmailAccountQueries.updateSyncStatus.run(
        new Date().toISOString(),
        null,
        'active',
        account.id
      );
    } catch (error) {
      console.error('Error processing account:', error);
      errors.push({ accountId: account.id, accountEmail: account.email, error: error.message });

      // Update account sync status on error
      gmailAccountQueries.updateSyncStatus.run(
        new Date().toISOString(),
        error.message,
        'error',
        account.id
      );
    }
  }

  return { processed: totalProcessed, errors };
}

export async function processAccountEmails(userId, accountId) {
  const account = gmailAccountQueries.findById.get(accountId);

  if (!account || account.user_id !== userId) {
    throw new Error('Account not found or unauthorized');
  }

  const categories = categoryQueries.findByUser.all(userId);

  if (categories.length === 0) {
    throw new Error('No categories defined');
  }

  let processedCount = 0;
  const errors = [];

  try {
    const messages = await fetchNewEmails(account.refresh_token);

    for (const message of messages) {
      try {
        // Check if we already have this email
        const existing = emailQueries.findByGmailMessageId.get(message.id);
        if (existing) {
          continue;
        }

        const parsed = parseEmail(message);

        // Categorize email
        const category = await categorizeEmail(parsed, categories);

        // Summarize email
        const summary = await summarizeEmail(parsed);

        // Save to database
        emailQueries.create.run(
          userId,
          account.id,
          category?.id || null,
          parsed.messageId,
          parsed.threadId,
          parsed.subject,
          parsed.fromEmail,
          parsed.fromName,
          parsed.bodyText,
          parsed.bodyHtml,
          summary,
          parsed.receivedAt
        );

        // Archive the email in Gmail
        await archiveEmail(account.refresh_token, message.id);

        processedCount++;
      } catch (error) {
        console.error('Error processing message:', error);
        errors.push({ messageId: message.id, error: error.message });
      }
    }

    // Update account sync status on success
    gmailAccountQueries.updateSyncStatus.run(
      new Date().toISOString(),
      null,
      'active',
      account.id
    );

    return { processed: processedCount, errors };
  } catch (error) {
    console.error('Error processing account:', error);

    // Update account sync status on error
    gmailAccountQueries.updateSyncStatus.run(
      new Date().toISOString(),
      error.message,
      'error',
      account.id
    );

    throw error;
  }
}