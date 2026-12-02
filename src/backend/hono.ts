import type * as t from "io-ts";
import { isLeft } from "fp-ts/lib/Either.js";
import { PathReporter } from "io-ts/lib/PathReporter.js";
import { createMiddleware } from "hono/factory";
import { validator } from "hono/validator";
import type pino from "pino";

/** Hono environment shared by all routes of the app */
export interface AppEnv {
  Variables: {
    /** Request-scoped logger */
    logger: pino.Logger;
  };
}

/**
 * Validates the JSON request body with an io-ts codec. Responds with 400 and a description of the errors when the body
 * is invalid. The decoded body is available as `c.req.valid("json")`.
 */
export const jsonBody = <C extends t.Mixed>(codec: C) =>
  validator("json", (value, c): t.TypeOf<C> | Response => {
    const result = codec.decode(value);
    if (isLeft(result)) {
      return c.text(`Invalid body: ${PathReporter.report(result).join("\n")}`, 400);
    }
    return result.right;
  });

/** Logs every request and provides a request-scoped child logger as `c.var.logger` */
export const requestLogger = (logger: pino.Logger) => {
  let nextRequestId = 1;

  return createMiddleware<AppEnv>(async (c, next) => {
    const start = performance.now();
    const requestLogger = logger.child({ reqId: nextRequestId++ });
    c.set("logger", requestLogger);

    await next();

    const status = c.res.status;
    requestLogger[status >= 500 ? "error" : "info"](
      {
        req: { method: c.req.method, url: c.req.path },
        res: { statusCode: status },
        responseTime: Math.round(performance.now() - start),
      },
      "request completed",
    );
  });
};
