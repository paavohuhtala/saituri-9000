import { createMiddleware } from "hono/factory";
import { validator } from "hono/validator";
import type pino from "pino";
import { z } from "zod";

/** Hono environment shared by all routes of the app */
export interface AppEnv {
  Variables: {
    /** Request-scoped logger */
    logger: pino.Logger;
  };
}

/**
 * Validates the JSON request body with a Zod schema. Responds with 400 and a description of the errors when the body
 * is invalid. The parsed body is available as `c.req.valid("json")`.
 */
export const jsonBody = <S extends z.ZodType>(schema: S) =>
  validator("json", (value, c): z.infer<S> | Response => {
    const result = schema.safeParse(value);
    if (!result.success) {
      return c.text(`Invalid body:\n${z.prettifyError(result.error)}`, 400);
    }
    return result.data;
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
