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

# Install Chrome for Puppeteer in background if not already installed
echo ""
echo "Checking Chrome installation..."
if [ ! -d "/opt/render/.cache/puppeteer/chrome" ]; then
  echo "Chrome not found. Starting background installation..."

  # Run Chrome installation in background with timeout
  (
    timeout 90s npx @puppeteer/browsers install chrome@stable --path /opt/render/.cache/puppeteer 2>&1 | \
    while IFS= read -r line; do
      echo "[Chrome Install] $line"
    done

    if [ $? -eq 0 ]; then
      echo "[Chrome Install] ✓ Chrome installed successfully"
    else
      echo "[Chrome Install] ✗ Installation timed out or failed - will retry on first unsubscribe"
    fi
  ) &

  echo "✓ Chrome installation started in background (PID: $!)"
  echo "Server will start immediately - unsubscribe will work once Chrome is ready"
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
