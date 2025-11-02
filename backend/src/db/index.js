import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { mkdirSync } from 'fs';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config();

// Detect database type from environment
const DATABASE_URL = process.env.DATABASE_URL;
const isPostgres = DATABASE_URL && DATABASE_URL.startsWith('postgres');

let db, pool;

if (isPostgres) {
  // PostgreSQL setup
  const pkg = await import('pg');
  const { Pool } = pkg.default;

  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });

  db = {
    query: async (text, params) => {
      const result = await pool.query(text, params);
      return result.rows;
    },
    get: async (text, params) => {
      const result = await pool.query(text, params);
      return result.rows[0] || null;
    },
    run: async (text, params) => {
      const result = await pool.query(text, params);
      return {
        lastID: result.rows[0]?.id,
        changes: result.rowCount
      };
    },
    close: async () => {
      await pool.end();
    }
  };
} else {
  // SQLite setup
  const Database = (await import('better-sqlite3')).default;

  // Ensure data directory exists
  const dataDir = join(__dirname, '../../data');
  mkdirSync(dataDir, { recursive: true });

  const sqlite = new Database(join(dataDir, 'email-sorter.db'));
  sqlite.pragma('journal_mode = WAL');

  db = {
    query: (text, params = []) => {
      return sqlite.prepare(text).all(...params);
    },
    get: (text, params = []) => {
      return sqlite.prepare(text).get(...params) || null;
    },
    run: (text, params = []) => {
      return sqlite.prepare(text).run(...params);
    },
    close: () => {
      sqlite.close();
    }
  };
}

export default db;
export { isPostgres };

// User queries
export const userQueries = {
  findByGoogleId: async (googleId) => {
    const query = 'SELECT * FROM users WHERE google_id = $1';
    return isPostgres
      ? await db.get(query, [googleId])
      : db.get('SELECT * FROM users WHERE google_id = ?', [googleId]);
  },

  findById: async (id) => {
    const query = isPostgres
      ? 'SELECT * FROM users WHERE id = $1'
      : 'SELECT * FROM users WHERE id = ?';
    return isPostgres
      ? await db.get(query, [id])
      : db.get(query, [id]);
  },

  create: async (googleId, email, name, refreshToken) => {
    if (isPostgres) {
      const query = 'INSERT INTO users (google_id, email, name, refresh_token) VALUES ($1, $2, $3, $4) RETURNING id';
      const result = await db.get(query, [googleId, email, name, refreshToken]);
      return { lastID: result.id };
    } else {
      return db.run('INSERT INTO users (google_id, email, name, refresh_token) VALUES (?, ?, ?, ?)',
        [googleId, email, name, refreshToken]);
    }
  },

  updateRefreshToken: async (refreshToken, id) => {
    const query = isPostgres
      ? 'UPDATE users SET refresh_token = $1 WHERE id = $2'
      : 'UPDATE users SET refresh_token = ? WHERE id = ?';
    return isPostgres
      ? await db.run(query, [refreshToken, id])
      : db.run(query, [refreshToken, id]);
  },
};

// Gmail account queries
export const gmailAccountQueries = {
  findByUser: async (userId) => {
    const query = isPostgres
      ? 'SELECT * FROM gmail_accounts WHERE user_id = $1'
      : 'SELECT * FROM gmail_accounts WHERE user_id = ?';
    return isPostgres
      ? await db.query(query, [userId])
      : db.query(query, [userId]);
  },

  findById: async (id) => {
    const query = isPostgres
      ? 'SELECT * FROM gmail_accounts WHERE id = $1'
      : 'SELECT * FROM gmail_accounts WHERE id = ?';
    return isPostgres
      ? await db.get(query, [id])
      : db.get(query, [id]);
  },

  create: async (userId, email, refreshToken) => {
    if (isPostgres) {
      const query = 'INSERT INTO gmail_accounts (user_id, email, refresh_token) VALUES ($1, $2, $3) RETURNING id';
      const result = await db.get(query, [userId, email, refreshToken]);
      return { lastID: result.id };
    } else {
      return db.run('INSERT INTO gmail_accounts (user_id, email, refresh_token) VALUES (?, ?, ?)',
        [userId, email, refreshToken]);
    }
  },

  delete: async (id, userId) => {
    const query = isPostgres
      ? 'DELETE FROM gmail_accounts WHERE id = $1 AND user_id = $2'
      : 'DELETE FROM gmail_accounts WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.run(query, [id, userId])
      : db.run(query, [id, userId]);
  },

  updateSyncStatus: async (lastSyncAt, lastError, status, id) => {
    const query = isPostgres
      ? 'UPDATE gmail_accounts SET last_sync_at = $1, last_error = $2, status = $3 WHERE id = $4'
      : 'UPDATE gmail_accounts SET last_sync_at = ?, last_error = ?, status = ? WHERE id = ?';
    return isPostgres
      ? await db.run(query, [lastSyncAt, lastError, status, id])
      : db.run(query, [lastSyncAt, lastError, status, id]);
  },

  getWithEmailCount: async (userId) => {
    const query = `
      SELECT ga.*, COUNT(e.id) as email_count
      FROM gmail_accounts ga
      LEFT JOIN emails e ON ga.id = e.gmail_account_id
      WHERE ga.user_id = ${isPostgres ? '$1' : '?'}
      GROUP BY ga.id
      ORDER BY ga.created_at ASC
    `;
    const results = isPostgres
      ? await db.query(query, [userId])
      : db.query(query, [userId]);

    // Convert email_count from string to number (PostgreSQL returns bigint as string)
    return results.map(row => ({
      ...row,
      email_count: Number(row.email_count) || 0
    }));
  },
};

// Category queries
export const categoryQueries = {
  findByUser: async (userId) => {
    const query = isPostgres
      ? 'SELECT * FROM categories WHERE user_id = $1 ORDER BY created_at DESC'
      : 'SELECT * FROM categories WHERE user_id = ? ORDER BY created_at DESC';
    return isPostgres
      ? await db.query(query, [userId])
      : db.query(query, [userId]);
  },

  findById: async (id, userId) => {
    const query = isPostgres
      ? 'SELECT * FROM categories WHERE id = $1 AND user_id = $2'
      : 'SELECT * FROM categories WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.get(query, [id, userId])
      : db.get(query, [id, userId]);
  },

  create: async (userId, name, description) => {
    if (isPostgres) {
      const query = 'INSERT INTO categories (user_id, name, description) VALUES ($1, $2, $3) RETURNING id';
      const result = await db.get(query, [userId, name, description]);
      return { lastID: result.id };
    } else {
      return db.run('INSERT INTO categories (user_id, name, description) VALUES (?, ?, ?)',
        [userId, name, description]);
    }
  },

  update: async (name, description, id, userId) => {
    const query = isPostgres
      ? 'UPDATE categories SET name = $1, description = $2 WHERE id = $3 AND user_id = $4'
      : 'UPDATE categories SET name = ?, description = ? WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.run(query, [name, description, id, userId])
      : db.run(query, [name, description, id, userId]);
  },

  delete: async (id, userId) => {
    const query = isPostgres
      ? 'DELETE FROM categories WHERE id = $1 AND user_id = $2'
      : 'DELETE FROM categories WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.run(query, [id, userId])
      : db.run(query, [id, userId]);
  },
};

// Email queries
export const emailQueries = {
  findByCategory: async (categoryId, userId) => {
    const query = `
      SELECT e.*, ga.email as account_email
      FROM emails e
      JOIN gmail_accounts ga ON e.gmail_account_id = ga.id
      WHERE e.category_id = ${isPostgres ? '$1' : '?'} AND e.user_id = ${isPostgres ? '$2' : '?'}
      ORDER BY e.received_at DESC
    `;
    return isPostgres
      ? await db.query(query, [categoryId, userId])
      : db.query(query, [categoryId, userId]);
  },

  findByCategoryAndAccount: async (categoryId, userId, accountId) => {
    const query = `
      SELECT e.*, ga.email as account_email
      FROM emails e
      JOIN gmail_accounts ga ON e.gmail_account_id = ga.id
      WHERE e.category_id = ${isPostgres ? '$1' : '?'}
        AND e.user_id = ${isPostgres ? '$2' : '?'}
        AND e.gmail_account_id = ${isPostgres ? '$3' : '?'}
      ORDER BY e.received_at DESC
    `;
    return isPostgres
      ? await db.query(query, [categoryId, userId, accountId])
      : db.query(query, [categoryId, userId, accountId]);
  },

  findById: async (id, userId) => {
    const query = isPostgres
      ? 'SELECT * FROM emails WHERE id = $1 AND user_id = $2'
      : 'SELECT * FROM emails WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.get(query, [id, userId])
      : db.get(query, [id, userId]);
  },

  findByGmailMessageId: async (gmailMessageId) => {
    const query = isPostgres
      ? 'SELECT * FROM emails WHERE gmail_message_id = $1'
      : 'SELECT * FROM emails WHERE gmail_message_id = ?';
    return isPostgres
      ? await db.get(query, [gmailMessageId])
      : db.get(query, [gmailMessageId]);
  },

  create: async (userId, gmailAccountId, categoryId, gmailMessageId, threadId,
                 subject, fromEmail, fromName, bodyText, bodyHtml, summary, receivedAt) => {
    if (isPostgres) {
      const query = `
        INSERT INTO emails (
          user_id, gmail_account_id, category_id, gmail_message_id,
          thread_id, subject, from_email, from_name, body_text,
          body_html, summary, received_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
      `;
      const result = await db.get(query, [userId, gmailAccountId, categoryId, gmailMessageId,
        threadId, subject, fromEmail, fromName, bodyText, bodyHtml, summary, receivedAt]);
      return { lastID: result.id };
    } else {
      return db.run(`
        INSERT INTO emails (
          user_id, gmail_account_id, category_id, gmail_message_id,
          thread_id, subject, from_email, from_name, body_text,
          body_html, summary, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [userId, gmailAccountId, categoryId, gmailMessageId, threadId, subject,
          fromEmail, fromName, bodyText, bodyHtml, summary, receivedAt]);
    }
  },

  delete: async (id, userId) => {
    const query = isPostgres
      ? 'DELETE FROM emails WHERE id = $1 AND user_id = $2'
      : 'DELETE FROM emails WHERE id = ? AND user_id = ?';
    return isPostgres
      ? await db.run(query, [id, userId])
      : db.run(query, [id, userId]);
  },

  deleteMultiple: async (ids, userId) => {
    if (isPostgres) {
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
      const query = `DELETE FROM emails WHERE id IN (${placeholders}) AND user_id = $${ids.length + 1}`;
      return await db.run(query, [...ids, userId]);
    } else {
      const placeholders = ids.map(() => '?').join(',');
      return db.run(`DELETE FROM emails WHERE id IN (${placeholders}) AND user_id = ?`, [...ids, userId]);
    }
  },
};
