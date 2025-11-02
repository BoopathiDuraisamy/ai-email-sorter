import { spawn } from 'child_process';

console.log('Starting Email Sorter Backend...');

// Run migration first
console.log('Running database migrations...');
const migrate = spawn('node', ['src/db/migrate.js'], {
  stdio: 'inherit',
  env: process.env
});

migrate.on('close', (code) => {
  if (code !== 0) {
    console.error(`Migration failed with code ${code}`);
    console.log('Starting server anyway (migrations might have partially succeeded)...');
  } else {
    console.log('Migration completed successfully!');
  }

  // Start the server
  console.log('Starting Express server...');
  const server = spawn('node', ['src/server.js'], {
    stdio: 'inherit',
    env: process.env
  });

  server.on('close', (serverCode) => {
    console.log(`Server exited with code ${serverCode}`);
    process.exit(serverCode);
  });
});

// Handle termination signals
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...');
  process.exit(0);
});
