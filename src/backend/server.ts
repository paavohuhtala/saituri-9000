import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { BackendContext } from "./context.ts";
import { createExpenseGroupApi } from "./expenseGroupApi.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { type AppEnv, requestLogger } from "./hono.ts";
import { createMemberApi } from "./memberApi.ts";

/** Database errors caused by the request rather than the server, by Prisma error code */
const clientErrors: Partial<Record<string, { status: ContentfulStatusCode; message: string }>> = {
  // Unique constraint failed, e.g. adding a member to the same group twice
  P2002: { status: 409, message: "Already exists" },
  // Foreign key constraint failed, e.g. referring to a member that doesn't exist
  P2003: { status: 400, message: "Refers to a record that doesn't exist" },
  // Record to update or delete not found
  P2025: { status: 404, message: "Not found" },
};

export async function createServer(context: BackendContext, injectRoutes?: (app: Hono<AppEnv>) => void) {
  const { env, config, logger } = context;
  const { port, basicAuth: basicAuthConfig } = config;

  const app = new Hono<AppEnv>();
  app.use(requestLogger(logger));

  if (basicAuthConfig) {
    const { user, password } = basicAuthConfig;
    logger.info(`Basic auth enabled for user ${user}`);
    app.use(basicAuth({ username: user, password }));
  } else if (env === "production") {
    logger.warn(
      "Basic auth is not enabled. Please set BASIC_AUTH_USER and BASIC_AUTH_PASSWORD environment variables to prevent unauthorized access.",
    );
  }

  if (injectRoutes) {
    injectRoutes(app);
  }

  // Serve the frontend bundles built by Vite
  app.use(
    "/assets/*",
    serveStatic({ root: config.assetPath, rewriteRequestPath: (path) => path.replace(/^\/assets/, "") }),
  );
  app.use("/favicon.ico", serveStatic({ path: "public/favicon.ico" }));

  app.get("/api/health", (c) => c.text("OK"));

  app.route("/api", createExpenseGroupApi(context));
  app.route("/api", createMemberApi(context));

  // For any other GET request, serve the frontend's index.html and let the client-side router handle it
  app.get("*", serveStatic({ path: `${config.assetPath}/index.html` }));

  app.onError((err, c) => {
    // Intentional HTTP errors, e.g. 401 from basic auth
    if (err instanceof HTTPException) {
      return err.getResponse();
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      const clientError = clientErrors[err.code];
      if (clientError) {
        logger.info({ code: err.code, meta: err.meta, url: c.req.path }, "Database rejected request");
        return c.text(clientError.message, clientError.status);
      }
    }

    logger.error({ err, url: c.req.path }, "Error handling request");
    return c.text("Internal Server Error", 500);
  });

  return new Promise((resolve) => {
    serve({ fetch: app.fetch, port }, () => {
      logger.info(`Server is running at http://localhost:${port}`);
      resolve(app);
    });
  });
}
