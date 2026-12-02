#!/bin/sh

set -e

# Start Docker
pnpm db:test:start

# Build frontend
pnpm frontend:test:build

# Run Playwright
pnpm playwright test

# Shutdown Docker
pnpm db:test:stop
