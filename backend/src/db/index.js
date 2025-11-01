import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Ensure data directory exists
const dataDir = join(__dirname, '../../data');
mkdirSync(dataDir, { recursive: true });

const db = new Database(join(dataDir, 'email-sorter.db'));
db.pragma('journal_mode = WAL');

export default db;

// User queries
export const userQueries = {
  findByGoogleId: db.prepare('SELECT * FROM users WHERE google_id = ?'),
  findById: db.prepare('SELECT * FROM users WHERE id = ?'),
  create: db.prepare('INSERT INTO users (google_id, email, name, refresh_token) VALUES (?, ?, ?, ?)'),
  updateRefreshToken: db.prepare('UPDATE users SET refresh_token = ? WHERE id = ?'),
};

// Gmail account queries
export const gmailAccountQueries = {
  findByUser: db.prepare('SELECT * FROM gmail_accounts WHERE user_id = ?'),
  findById: db.prepare('SELECT * FROM gmail_accounts WHERE id = ?'),
  create: db.prepare('INSERT INTO gmail_accounts (user_id, email, refresh_token) VALUES (?, ?, ?)'),
  delete: db.prepare('DELETE FROM gmail_accounts WHERE id = ? AND user_id = ?'),
  updateSyncStatus: db.prepare('UPDATE gmail_accounts SET last_sync_at = ?, last_error = ?, status = ? WHERE id = ?'),
  getWithEmailCount: db.prepare(`
    SELECT ga.*, COUNT(e.id) as email_count
    FROM gmail_accounts ga
    LEFT JOIN emails e ON ga.id = e.gmail_account_id
    WHERE ga.user_id = ?
    GROUP BY ga.id
    ORDER BY ga.created_at ASC
  `),
};

// Category queries
export const categoryQueries = {
  findByUser: db.prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY created_at DESC'),
  findById: db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?'),
  create: db.prepare('INSERT INTO categories (user_id, name, description) VALUES (?, ?, ?)'),
  update: db.prepare('UPDATE categories SET name = ?, description = ? WHERE id = ? AND user_id = ?'),
  delete: db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?'),
};

// Email queries
export const emailQueries = {
  findByCategory: db.prepare(`
    SELECT e.*, ga.email as account_email
    FROM emails e
    JOIN gmail_accounts ga ON e.gmail_account_id = ga.id
    WHERE e.category_id = ? AND e.user_id = ?
    ORDER BY e.received_at DESC
  `),
  findByCategoryAndAccount: db.prepare(`
    SELECT e.*, ga.email as account_email
    FROM emails e
    JOIN gmail_accounts ga ON e.gmail_account_id = ga.id
    WHERE e.category_id = ? AND e.user_id = ? AND e.gmail_account_id = ?
    ORDER BY e.received_at DESC
  `),
  findById: db.prepare('SELECT * FROM emails WHERE id = ? AND user_id = ?'),
  findByGmailMessageId: db.prepare('SELECT * FROM emails WHERE gmail_message_id = ?'),
  create: db.prepare(`
    INSERT INTO emails (
      user_id, gmail_account_id, category_id, gmail_message_id,
      thread_id, subject, from_email, from_name, body_text,
      body_html, summary, received_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  delete: db.prepare('DELETE FROM emails WHERE id = ? AND user_id = ?'),
  deleteMultiple: (ids, userId) => {
    const placeholders = ids.map(() => '?').join(',');
    return db.prepare(`DELETE FROM emails WHERE id IN (${placeholders}) AND user_id = ?`)
      .run(...ids, userId);
  },
};