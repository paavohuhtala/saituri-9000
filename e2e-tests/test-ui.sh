#!/bin/sh

set -e

# Ensure Chromium is installed
pnpm playwright install chromium

# Start Docker
pnpm db:test:start

tmux \
    new-session 'pnpm frontend:test:watch' \; \
    setw -g mouse on \; \
    split-window 'pnpm playwright test --ui'

finish() {
    # Shutdown Docker
    pnpm db:test:stop
}

trap finish EXIT
