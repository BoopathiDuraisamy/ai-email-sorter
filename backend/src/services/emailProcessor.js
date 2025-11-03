import { fetchNewEmails, parseEmail, archiveEmail } from './gmail.js';
import { categorizeEmail, summarizeEmail } from './ai.js';
import { categoryQueries, emailQueries, gmailAccountQueries } from '../db/index.js';

// Helper function to process items in parallel with concurrency limit
async function processWithConcurrency(items, processFn, concurrency = 5) {
  const results = [];
  const errors = [];

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const batchResults = await Promise.allSettled(
      batch.map(item => processFn(item))
    );

    batchResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        errors.push({
          item: batch[index],
          error: result.reason?.message || 'Unknown error'
        });
      }
    });
  }

  return { results, errors };
}

export async function processNewEmails(userId) {
  const accounts = await gmailAccountQueries.findByUser(userId);
  const categories = await categoryQueries.findByUser(userId);

  if (categories.length === 0) {
    console.log('No categories defined for user', userId);
    return { processed: 0, errors: [] };
  }

  let totalProcessed = 0;
  const errors = [];

  for (const account of accounts) {
    try {
      const messages = await fetchNewEmails(account.refresh_token);

      // Process messages in parallel with concurrency limit of 5
      const { results, errors: messageErrors } = await processWithConcurrency(
        messages,
        async (message) => {
          // Check if we already have this email
          const existing = await emailQueries.findByGmailMessageId(message.id);
          if (existing) {
            return { skipped: true };
          }

          const parsed = parseEmail(message);

          // Run categorization and summarization in parallel
          const [category, summary] = await Promise.all([
            categorizeEmail(parsed, categories),
            summarizeEmail(parsed)
          ]);

          // Save to database
          await emailQueries.create(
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

          return { success: true, messageId: message.id };
        },
        5 // Process 5 emails concurrently
      );

      // Count successfully processed emails
      const processed = results.filter(r => r?.success).length;
      totalProcessed += processed;

      // Add message-level errors
      messageErrors.forEach(err => {
        errors.push({ messageId: err.item?.id, error: err.error });
      });

      // Update account sync status on success
      await gmailAccountQueries.updateSyncStatus(
        new Date().toISOString(),
        null,
        'active',
        account.id
      );
    } catch (error) {
      console.error('Error processing account:', error);
      errors.push({ accountId: account.id, accountEmail: account.email, error: error.message });

      // Update account sync status on error
      await gmailAccountQueries.updateSyncStatus(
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
  const account = await gmailAccountQueries.findById(accountId);

  if (!account || account.user_id !== userId) {
    throw new Error('Account not found or unauthorized');
  }

  const categories = await categoryQueries.findByUser(userId);

  if (categories.length === 0) {
    throw new Error('No categories defined');
  }

  let processedCount = 0;
  const errors = [];

  try {
    const messages = await fetchNewEmails(account.refresh_token);

    // Process messages in parallel with concurrency limit of 5
    const { results, errors: messageErrors } = await processWithConcurrency(
      messages,
      async (message) => {
        // Check if we already have this email
        const existing = await emailQueries.findByGmailMessageId(message.id);
        if (existing) {
          return { skipped: true };
        }

        const parsed = parseEmail(message);

        // Run categorization and summarization in parallel
        const [category, summary] = await Promise.all([
          categorizeEmail(parsed, categories),
          summarizeEmail(parsed)
        ]);

        // Save to database
        await emailQueries.create(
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

        return { success: true, messageId: message.id };
      },
      5 // Process 5 emails concurrently
    );

    // Count successfully processed emails
    processedCount = results.filter(r => r?.success).length;

    // Add message-level errors
    messageErrors.forEach(err => {
      errors.push({ messageId: err.item?.id, error: err.error });
    });

    // Update account sync status on success
    await gmailAccountQueries.updateSyncStatus(
      new Date().toISOString(),
      null,
      'active',
      account.id
    );

    return { processed: processedCount, errors };
  } catch (error) {
    console.error('Error processing account:', error);

    // Update account sync status on error
    await gmailAccountQueries.updateSyncStatus(
      new Date().toISOString(),
      error.message,
      'error',
      account.id
    );

    throw error;
  }
}