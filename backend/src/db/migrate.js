import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { mkdirSync, existsSync } from 'fs';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config();

// Detect database type from environment
const DATABASE_URL = process.env.DATABASE_URL;
const isPostgres = DATABASE_URL && DATABASE_URL.startsWith('postgres');

// Helper function to wait
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function migratePostgres() {
  const pkg = await import('pg');
  const { Client } = pkg.default;

  console.log('Connecting to PostgreSQL database...');
  console.log('Database URL:', DATABASE_URL ? 'Set' : 'Not set');

  // On Render, the database is already created, so connect directly
  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 15000, // 15 second timeout
  });

  // Retry connection up to 5 times (database might not be ready yet)
  let retries = 5;
  let connected = false;

  while (retries > 0 && !connected) {
    try {
      await client.connect();
      console.log('Connected to PostgreSQL successfully!');
      connected = true;
    } catch (error) {
      retries--;
      console.log(`Connection failed. Retries remaining: ${retries}`);
      if (retries === 0) {
        console.error('Failed to connect to database after 5 attempts:', error.message);
        throw error;
      }
      console.log('Waiting 5 seconds before retry...');
      await sleep(5000);
    }
  }

  try {
    console.log('Running database migrations...');

    // Create tables with PostgreSQL syntax
    console.log('Creating users table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        google_id TEXT UNIQUE NOT NULL,
        email TEXT NOT NULL,
        name TEXT,
        refresh_token TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Creating gmail_accounts table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS gmail_accounts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        email TEXT NOT NULL,
        refresh_token TEXT NOT NULL,
        last_sync_at TIMESTAMP,
        last_error TEXT,
        status TEXT DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, email)
      );
    `);

    console.log('Creating categories table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, name)
      );
    `);

    console.log('Creating emails table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS emails (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        gmail_account_id INTEGER NOT NULL,
        category_id INTEGER,
        gmail_message_id TEXT NOT NULL,
        thread_id TEXT,
        subject TEXT,
        from_email TEXT,
        from_name TEXT,
        body_text TEXT,
        body_html TEXT,
        summary TEXT,
        received_at TIMESTAMP,
        archived_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (gmail_account_id) REFERENCES gmail_accounts(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
        UNIQUE(gmail_message_id)
      );
    `);

    // Create indexes
    console.log('Creating indexes...');
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_emails_user_category ON emails(user_id, category_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_emails_gmail_account ON emails(gmail_account_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_gmail_accounts_user ON gmail_accounts(user_id);
    `);

    console.log('PostgreSQL database migrated successfully!');
  } catch (error) {
    console.error('Migration error:', error);
    throw error;
  } finally {
    await client.end();
  }
}

async function migrateSqlite() {
  const Database = (await import('better-sqlite3')).default;

  // Create data directory if it doesn't exist
  const dataDir = join(__dirname, '../../data');
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }

  const db = Database(join(dataDir, 'email-sorter.db'));

  // Create tables with SQLite syntax
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_id TEXT UNIQUE NOT NULL,
      email TEXT NOT NULL,
      name TEXT,
      refresh_token TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gmail_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      last_sync_at DATETIME,
      last_error TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(user_id, email)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(user_id, name)
    );

    CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      gmail_account_id INTEGER NOT NULL,
      category_id INTEGER,
      gmail_message_id TEXT NOT NULL,
      thread_id TEXT,
      subject TEXT,
      from_email TEXT,
      from_name TEXT,
      body_text TEXT,
      body_html TEXT,
      summary TEXT,
      received_at DATETIME,
      archived_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (gmail_account_id) REFERENCES gmail_accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      UNIQUE(gmail_message_id)
    );

    CREATE INDEX IF NOT EXISTS idx_emails_user_category ON emails(user_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_emails_gmail_account ON emails(gmail_account_id);
    CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);
    CREATE INDEX IF NOT EXISTS idx_gmail_accounts_user ON gmail_accounts(user_id);
  `);

  // Add new columns to gmail_accounts if they don't exist (for existing databases)
  try {
    db.exec(`ALTER TABLE gmail_accounts ADD COLUMN last_sync_at DATETIME`);
  } catch (e) {
    // Column already exists, ignore
  }

  try {
    db.exec(`ALTER TABLE gmail_accounts ADD COLUMN last_error TEXT`);
  } catch (e) {
    // Column already exists, ignore
  }

  try {
    db.exec(`ALTER TABLE gmail_accounts ADD COLUMN status TEXT DEFAULT 'active'`);
  } catch (e) {
    // Column already exists, ignore
  }

  console.log('SQLite database migrated successfully!');
  db.close();
}

// Run migration based on database type
console.log('========================================');
console.log('Database Migration Script');
console.log('========================================');
console.log('Environment:', process.env.NODE_ENV || 'development');
console.log('Database type:', isPostgres ? 'PostgreSQL' : 'SQLite');

if (isPostgres) {
  console.log('Starting PostgreSQL migration...');
  migratePostgres()
    .then(() => {
      console.log('✓ PostgreSQL migration completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('✗ Failed to migrate PostgreSQL database:', error);
      console.error('Error details:', error.message);
      process.exit(1);
    });
} else {
  console.log('Starting SQLite migration...');
  migrateSqlite()
    .then(() => {
      console.log('✓ SQLite migration completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('✗ Failed to migrate SQLite database:', error);
      console.error('Error details:', error.message);
      process.exit(1);
    });
}
