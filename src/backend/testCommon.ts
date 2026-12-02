import { z } from "zod";

export const TEST_SERVER_HEALTH_CHECK_PORT = 3003;
export const TEST_SERVER_FIRST_PORT = 3004;

export const TestApiCommand = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("database-reset"),
  }),
  z.object({
    kind: z.literal("foo"),
  }),
]);

export type TestApiCommand = z.infer<typeof TestApiCommand>;
export type TestApiCommandKind = TestApiCommand["kind"];

export type TestApiResponse<K extends TestApiCommandKind> = {
  "database-reset": void;
  foo: "bar";
}[K];
