# Saituri 9000

Expense tracking for small groups AKA self-hosted WeShare replacement.

## Requirements

- Node.js (version specified in `.nvmrc`)
  - Use [`fnm`](https://github.com/Schniz/fnm) for Node.js version management. It will automatically use the
    correct version of Node.js when you `cd` into the project directory.
- [pnpm](https://pnpm.io/installation) (version specified in `packageManager` in `package.json`)
- Docker and Docker Compose 2+ (for local Postgres database)
  - Compatible alternative (e.g. Podman) might work
- tmux is required for running integration tests in UI mode

## First run

1. Copy `.env.sample` to `.env` and fill in the values. The defaults should work for local development.
2. Install dependencies: `pnpm install`
3. Start local PostgreSQL: `pnpm infra:dev:up`
4. Run migrations: `pnpm db:dev:migrate`
5. Generate the database client: `pnpm db:generate-client`

Remember to run migrations and generate the database client when the database schema changes.

## Development

1. Start local PostgreSQL and run backend and frontend in a (mouse enabled 🤯) tmux session: `pnpm dev:start`
2. Open http://localhost:1234 in your browser

Or, if you want to run the backend and frontend in separate terminals:

1. Start local PostgreSQL: `pnpm infra:dev:up`
2. Start the backend server: `pnpm backend:dev:start`
3. Start the frontend dev server: `pnpm frontend:dev:start`
4. Open http://localhost:1234 in your browser

Backend is automatically restarted on changes. Frontend will hot reload on changes.

### Testing

Saituri supports integration / browser tests using Playwright. Tests require Docker Compose, because they run against a real PostgreSQL instance. Test scripts build, start and stop the necessary infrastructure automatically.

Running tests requires installing a Playwright-specific version of Chromium, which can be accomplished with `pnpm playwright install chromium`. This needs to be run after each notable release

There are two different ways to run the tests:

- `pnpm test:e2e:ci`
  - This runs the tests once and prints the results to the terminal. There is some overhead in starting and stopping the infrastructure, so this is better suited for CI than for local development.
- `pnpm test:e2e:ui`
  - This command starts the necessary infrastructure and then Playwright in [UI mode](https://playwright.dev/docs/test-ui-mode). The UI makes it easy to create and debug tests, and it supports running tests in watch mode. Backend, frontend and test code is automatically reloaded on changes, though tests are only re-run on changes to test code. The UI starts as a separate Chromium instance.

Tests are run in GitHub Actions as a part of the CI pipeline. Error traces are uploaded as artifacts, and after downloading they can be viewed using `pnpm playwright show-trace [filename]`.

## Production

- Saituri doesn't support HTTPS by itself, so it's highly recommended to run it behind a reverse proxy that handles HTTPS, like Nginx.
- Make sure to create a separate `.env` file for production use, and set `HOST` and `PORT` to the correct values.
- Run `pnpm infra:prod:up` (or `docker compose -f saituri-compose.yaml up` if you don't have pnpm installed on the server)
  - Pass `--build` to rebuild the images.
- The server should now be running on http://localhost:3001 (or whatever you set `PORT` to in `.env`).

You can use `/api/health` for health checks.

### Upgrading

Database migrations are applied automatically when the container starts. Back up the database first, and keep the
previous image around so you can roll back. Run these in the directory with `saituri-compose.yaml` and `.env`:

```sh
set -a; . ./.env; set +a
COMPOSE="docker compose -f saituri-compose.yaml"

# 1. Back up the database
$COMPOSE exec -T db pg_dump -p "$DB_PORT" -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "saituri-$(date +%F).dump"

# 2. Tag the current image (`$COMPOSE images app` shows its name, e.g. saituri-9000-app)
docker tag saituri-9000-app saituri-9000-app:previous

# 3. Rebuild and restart
git pull
$COMPOSE up -d --build
```

To roll back, restore the backup and start the previous image:

```sh
docker tag saituri-9000-app:previous saituri-9000-app
$COMPOSE exec -T db pg_restore -p "$DB_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < saituri-YYYY-MM-DD.dump
$COMPOSE up -d --no-build
```
