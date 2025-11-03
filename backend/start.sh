#!/bin/bash
set -e

echo "========================================="
echo "Email Sorter Backend - Startup Script"
echo "========================================="

# Check if we're in production
if [ "$NODE_ENV" = "production" ]; then
  echo "Running in PRODUCTION mode"

  # Install Chromium if not present (for puppeteer)
  if ! command -v chromium-browser &> /dev/null; then
    echo "Installing Chromium for Puppeteer..."
    apt-get update && apt-get install -y chromium-browser || echo "Chromium installation failed, continuing..."
  else
    echo "Chromium already installed ✓"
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
