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

async function migratePostgres() {
  const pkg = await import('pg');
  const { Client } = pkg.default;

  // Parse the database URL to extract the database name
  const dbUrl = new URL(DATABASE_URL);
  const dbName = dbUrl.pathname.slice(1); // Remove leading '/'

  // First, connect to the default 'postgres' database to create our database if needed
  const defaultDbUrl = new URL(DATABASE_URL);
  defaultDbUrl.pathname = '/postgres';

  const adminClient = new Client({
    connectionString: defaultDbUrl.toString(),
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });

  await adminClient.connect();

  try {
    // Check if database exists
    const result = await adminClient.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbName]
    );

    if (result.rows.length === 0) {
      console.log(`Creating database '${dbName}'...`);
      await adminClient.query(`CREATE DATABASE ${dbName}`);
      console.log(`Database '${dbName}' created successfully!`);
    } else {
      console.log(`Database '${dbName}' already exists.`);
    }
  } finally {
    await adminClient.end();
  }

  // Now connect to the actual database to run migrations
  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });

  await client.connect();

  try {
    // Create tables with PostgreSQL syntax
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
if (isPostgres) {
  console.log('Running PostgreSQL migration...');
  migratePostgres().catch((error) => {
    console.error('Failed to migrate PostgreSQL database:', error);
    process.exit(1);
  });
} else {
  console.log('Running SQLite migration...');
  migrateSqlite().catch((error) => {
    console.error('Failed to migrate SQLite database:', error);
    process.exit(1);
  });
}
