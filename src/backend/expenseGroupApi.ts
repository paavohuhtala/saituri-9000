import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import {
  type AddExpenseGroupResponse,
  CreateExpenseRequest,
  type CreateExpenseResponse,
  CreatePaymentRequest,
  type CreatePaymentResponse,
  type ExpenseGroupResponse,
  type ExpenseGroupWithDetails,
  type ExpenseGroupsResponse,
} from "../common/api.ts";
import { type DbType, NewExpenseGroup, NewExpenseGroupMember } from "../common/domain.ts";
import { calculateBalanceMatrix, calculatePersonalBalances, calculateSettlement } from "../common/share.ts";
import type { BackendContext } from "./context.ts";
import { type AppEnv, jsonBody } from "./hono.ts";

export function createExpenseGroupApi({ db }: BackendContext) {
  const ensureExpenseGroupExists = createMiddleware<AppEnv>(async (c, next) => {
    const expenseGroup = await db.expenseGroup.findUnique({
      where: {
        id: c.req.param("id"),
      },
    });

    if (!expenseGroup) {
      return c.text("Expense group not found", 404);
    }

    await next();
  });

  /** Returns those of `memberIds` that aren't members of the expense group */
  const findNonMembers = async (expenseGroupId: string, memberIds: string[]) => {
    const memberships = await db.expenseGroupMember.findMany({
      where: { expenseGroupId, memberId: { in: memberIds } },
      select: { memberId: true },
    });
    const groupMemberIds = new Set(memberships.map(({ memberId }) => memberId));
    return memberIds.filter((memberId) => !groupMemberIds.has(memberId));
  };

  const nonMembersError = (nonMembers: string[]) =>
    `Not members of the expense group: ${[...new Set(nonMembers)].join(", ")}`;

  return new Hono<AppEnv>()
    .get("/expense-groups", async (c) => {
      const expenseGroups = await db.expenseGroup.findMany({
        include: {
          members: {
            include: {
              member: true,
            },
          },
          _count: {
            select: { expenses: true },
          },
        },
        orderBy: {
          updatedAt: "desc",
        },
      });

      const mappedGroups: DbType<ExpenseGroupWithDetails>[] = expenseGroups.map(({ _count, members, ...rest }) => ({
        ...rest,
        members: members.map(({ member }) => member),
        expenseCount: _count.expenses,
      }));

      return c.json(mappedGroups satisfies DbType<ExpenseGroupsResponse>);
    })

    .get("/expense-groups/:id", async (c) => {
      const expenseGroup = await db.expenseGroup.findUnique({
        where: {
          id: c.req.param("id"),
        },
        include: {
          members: {
            include: {
              member: true,
            },
            orderBy: {
              createdAt: "desc",
            },
          },
          expenses: {
            include: {
              paidBy: true,
              participants: true,
            },
            orderBy: {
              createdAt: "desc",
            },
          },
          payments: {
            include: {
              payer: true,
              payee: true,
            },
            orderBy: {
              createdAt: "desc",
            },
          },
        },
      });

      if (!expenseGroup) {
        return c.text("Expense group not found", 404);
      }

      const mappedGroup = {
        ...expenseGroup,
        members: expenseGroup.members.map(({ member }) => member),
      };

      const balanceMatrix = calculateBalanceMatrix(mappedGroup);
      const response: DbType<ExpenseGroupResponse> = {
        ...mappedGroup,
        balanceMatrix,
        settlement: calculateSettlement(calculatePersonalBalances(balanceMatrix)),
      };

      return c.json(response);
    })

    .post("/expense-groups", jsonBody(NewExpenseGroup), async (c) => {
      const { name } = c.req.valid("json");

      const expenseGroup = await db.expenseGroup.create({
        data: {
          name,
        },
      });

      return c.json({ id: expenseGroup.id } satisfies AddExpenseGroupResponse);
    })

    .post("/expense-groups/:id/members", jsonBody(NewExpenseGroupMember), async (c) => {
      const id = c.req.param("id");
      const { memberId } = c.req.valid("json");

      const expenseGroup = await db.expenseGroup.findUnique({
        where: {
          id,
        },
      });

      if (!expenseGroup) {
        return c.text("Expense group not found", 404);
      }

      await db.expenseGroupMember.create({
        data: {
          expenseGroupId: id,
          memberId,
        },
      });

      return c.body(null, 200);
    })

    .delete("/expense-groups/:id/members/:memberId", ensureExpenseGroupExists, async (c) => {
      const { id, memberId } = c.req.param();

      // Expenses and payments of members outside the group would still count in its balances
      const [paidExpenses, participations, payments] = await Promise.all([
        db.expense.count({ where: { expenseGroupId: id, payerId: memberId } }),
        db.expenseParticipant.count({ where: { memberId, expense: { expenseGroupId: id } } }),
        db.payment.count({ where: { expenseGroupId: id, OR: [{ payerId: memberId }, { payeeId: memberId }] } }),
      ]);

      if (paidExpenses + participations + payments > 0) {
        return c.text("Member has expenses or payments in the expense group", 409);
      }

      await db.expenseGroupMember.delete({
        where: {
          expenseGroupId_memberId: {
            expenseGroupId: id,
            memberId,
          },
        },
      });

      return c.body(null, 200);
    })

    .post("/expense-groups/:id/expenses", ensureExpenseGroupExists, jsonBody(CreateExpenseRequest), async (c) => {
      const expenseGroupId = c.req.param("id");
      const { payerId, name, amount, participants } = c.req.valid("json");

      const nonMembers = await findNonMembers(expenseGroupId, [payerId, ...participants.map((p) => p.memberId)]);
      if (nonMembers.length > 0) {
        return c.text(nonMembersError(nonMembers), 400);
      }

      const { id } = await db.expense.create({
        data: {
          name,
          amount,
          expenseGroupId,
          payerId,
          participants: {
            create: participants.map((participant) => ({
              memberId: participant.memberId,
              weight: participant.weight,
            })),
          },
        },
      });

      return c.json({ id } satisfies CreateExpenseResponse);
    })

    .put(
      "/expense-groups/:id/expenses/:expenseId",
      ensureExpenseGroupExists,
      jsonBody(CreateExpenseRequest),
      async (c) => {
        const { id: expenseGroupId, expenseId } = c.req.param();
        const { payerId, name, amount, participants } = c.req.valid("json");

        const nonMembers = await findNonMembers(expenseGroupId, [payerId, ...participants.map((p) => p.memberId)]);
        if (nonMembers.length > 0) {
          return c.text(nonMembersError(nonMembers), 400);
        }

        const expense = await db.expense.findFirst({
          where: {
            id: expenseId,
            expenseGroupId,
          },
        });

        if (!expense) {
          return c.text("Expense not found", 404);
        }

        await db.expense.update({
          where: {
            id: expenseId,
          },
          data: {
            name,
            amount,
            payerId,
            participants: {
              deleteMany: {},
              create: participants.map((participant) => ({
                memberId: participant.memberId,
                weight: participant.weight,
              })),
            },
          },
        });

        return c.json({ id: expenseId } satisfies CreateExpenseResponse);
      },
    )

    .delete("/expense-groups/:id/expenses/:expenseId", ensureExpenseGroupExists, async (c) => {
      const { id: expenseGroupId, expenseId } = c.req.param();

      // Participants reference the expense with ON DELETE RESTRICT, so they have to go first
      const [, { count }] = await db.$transaction([
        db.expenseParticipant.deleteMany({ where: { expenseId, expense: { expenseGroupId } } }),
        db.expense.deleteMany({ where: { id: expenseId, expenseGroupId } }),
      ]);

      if (count === 0) {
        return c.text("Expense not found", 404);
      }

      return c.body(null, 200);
    })

    .post("/expense-groups/:id/payments", ensureExpenseGroupExists, jsonBody(CreatePaymentRequest), async (c) => {
      const expenseGroupId = c.req.param("id");
      const { payerId, amount, payeeId } = c.req.valid("json");

      const nonMembers = await findNonMembers(expenseGroupId, [payerId, payeeId]);
      if (nonMembers.length > 0) {
        return c.text(nonMembersError(nonMembers), 400);
      }

      const { id } = await db.payment.create({
        data: {
          amount,
          expenseGroupId,
          payerId,
          payeeId,
        },
      });

      return c.json({ id } satisfies CreatePaymentResponse);
    })

    .put(
      "/expense-groups/:id/payments/:paymentId",
      ensureExpenseGroupExists,
      jsonBody(CreatePaymentRequest),
      async (c) => {
        const { id: expenseGroupId, paymentId } = c.req.param();
        const { payerId, amount, payeeId } = c.req.valid("json");

        const nonMembers = await findNonMembers(expenseGroupId, [payerId, payeeId]);
        if (nonMembers.length > 0) {
          return c.text(nonMembersError(nonMembers), 400);
        }

        const payment = await db.payment.findFirst({
          where: {
            id: paymentId,
            expenseGroupId,
          },
        });

        if (!payment) {
          return c.text("Payment not found", 404);
        }

        await db.payment.update({
          where: {
            id: paymentId,
          },
          data: {
            amount,
            payerId,
            payeeId,
          },
        });

        return c.json({ id: paymentId } satisfies CreatePaymentResponse);
      },
    )

    .delete("/expense-groups/:id/payments/:paymentId", ensureExpenseGroupExists, async (c) => {
      const { id: expenseGroupId, paymentId } = c.req.param();

      const { count } = await db.payment.deleteMany({
        where: {
          id: paymentId,
          expenseGroupId,
        },
      });

      if (count === 0) {
        return c.text("Payment not found", 404);
      }

      return c.body(null, 200);
    });
}
