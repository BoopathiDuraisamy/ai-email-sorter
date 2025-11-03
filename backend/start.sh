#!/bin/bash
set -e

echo "========================================="
echo "Email Sorter Backend - Startup Script"
echo "========================================="

# Check if we're in production
if [ "$NODE_ENV" = "production" ]; then
  echo "Running in PRODUCTION mode"

  # Install Chrome if not already installed (during first startup)
  CHROME_PATH="/opt/render/.cache/puppeteer/chrome"
  if [ ! -d "$CHROME_PATH" ]; then
    echo "Installing Chrome for Puppeteer (first time only)..."
    npx puppeteer browsers install chrome --path /opt/render/.cache/puppeteer || echo "Chrome installation had issues, continuing..."
  else
    echo "Chrome already installed ✓"
  fi
else
  echo "Running in DEVELOPMENT mode"
fi

# Run database migrations
echo ""
echo "Running database migrations..."
node src/db/migrate.js

if [ $? -eq 0 ]; then
  echo "✓ Database migrations completed successfully"
else
  echo "✗ Database migrations failed"
  exit 1
fi

# Start the application
echo ""
echo "Starting application server..."
echo "========================================="
node src/server.js
