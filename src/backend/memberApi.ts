import { Hono } from "hono";
import { type DbType, type Member, NewMember } from "../common/domain.ts";
import type { BackendContext } from "./context.ts";
import { type AppEnv, jsonBody } from "./hono.ts";

export function createMemberApi({ db }: BackendContext) {
  return new Hono<AppEnv>()
    .get("/members", async (c) => {
      const members = await db.member.findMany({
        orderBy: {
          updatedAt: "desc",
        },
      });

      return c.json(members satisfies DbType<Member[]>);
    })
    .get("/members/:id", async (c) => {
      const member = await db.member.findUnique({
        where: {
          id: c.req.param("id"),
        },
      });

      if (!member) {
        return c.text("Member not found", 404);
      }

      return c.json(member satisfies DbType<Member>);
    })
    .post("/members", jsonBody(NewMember), async (c) => {
      const { name, email, phone } = c.req.valid("json");

      const member = await db.member.create({
        data: {
          name,
          email,
          phone,
        },
      });

      return c.json(member satisfies DbType<Member>);
    })
    .put("/members/:id", jsonBody(NewMember), async (c) => {
      const { name, email, phone } = c.req.valid("json");

      await db.member.update({
        where: {
          id: c.req.param("id"),
        },
        data: {
          name,
          email,
          phone,
        },
      });

      return c.body(null, 200);
    });
}
