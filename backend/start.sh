#!/bin/bash
set -e

echo "========================================="
echo "Email Sorter Backend - Startup Script"
echo "========================================="

# Check if we're in production
if [ "$NODE_ENV" = "production" ]; then
  echo "Running in PRODUCTION mode"
else
  echo "Running in DEVELOPMENT mode"
fi

# Install Chrome for Puppeteer if not already installed
echo ""
echo "Checking Chrome installation..."
if [ ! -d "/opt/render/.cache/puppeteer/chrome" ]; then
  echo "Chrome not found. Installing Chrome for Puppeteer..."
  echo "This will take 30-60 seconds on first deploy..."

  # Temporarily disable exit on error for Chrome installation
  set +e
  npx @puppeteer/browsers install chrome@stable --path /opt/render/.cache/puppeteer
  CHROME_INSTALL_STATUS=$?
  set -e

  if [ $CHROME_INSTALL_STATUS -eq 0 ]; then
    echo "✓ Chrome installed successfully"
  else
    echo "✗ Chrome installation failed (exit code: $CHROME_INSTALL_STATUS)"
    echo "Warning: Unsubscribe feature may not work until Chrome is installed"
  fi
else
  echo "✓ Chrome already installed (cached from previous deployment)"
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
