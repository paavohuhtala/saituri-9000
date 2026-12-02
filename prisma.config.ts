import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer loads .env automatically. Variables already set in the environment take precedence.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  schema: "db/schema.prisma",
  migrations: {
    path: "db/migrations",
  },
  datasource: {
    // Not required by `prisma generate`, so don't fail when it's missing (e.g. Docker build)
    url: process.env.DATABASE_URL,
  },
});
