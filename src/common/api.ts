import { z } from "zod";
import {
  type Expense,
  type ExpenseGroup,
  type ExpenseParticipant,
  type Member,
  NewExpense,
  type NewExpenseGroup,
  NewPayment,
  type Payment,
} from "./domain.ts";
import type { BalanceMatrix, Transfer } from "./share.ts";

export interface ExpenseGroupWithDetails extends ExpenseGroup {
  members: Member[];
  expenseCount: number;
}

export type ExpenseGroupsResponse = ExpenseGroupWithDetails[];

export interface PaymentWithDetails extends Payment {
  payer: Member;
  payee: Member;
}

export interface ExpenseWithDetails extends Expense {
  paidBy: Member;
  participants: ExpenseParticipant[];
}

export interface ExpenseGroupWithFullDetails extends ExpenseGroup {
  members: Member[];
  expenses: ExpenseWithDetails[];
  payments: PaymentWithDetails[];
}

export interface ExpenseGroupResponse extends ExpenseGroupWithFullDetails {
  balanceMatrix: BalanceMatrix;
  /** Payments that settle all balances with few transfers */
  settlement: Transfer[];
}

export type MembersResponse = Member[];

export type AddExpenseGroupRequest = NewExpenseGroup;
export type AddExpenseGroupResponse = { id: string };

export type AddExpenseGroupMemberRequest = { memberId: string };

// expenseGroupId is passed in the URL
export const CreateExpenseRequest = NewExpense.omit({ expenseGroupId: true })
  .extend({
    participants: z
      .array(
        z.object({
          memberId: z.string(),
          weight: z.number().positive(),
        }),
      )
      .min(1),
  })
  .refine(({ participants }) => new Set(participants.map(({ memberId }) => memberId)).size === participants.length, {
    message: "Each member can participate only once",
    path: ["participants"],
  });
export type CreateExpenseRequest = z.infer<typeof CreateExpenseRequest>;
export type CreateExpenseResponse = { id: string };

export const CreatePaymentRequest = NewPayment.omit({ expenseGroupId: true }).refine(
  ({ payerId, payeeId }) => payerId !== payeeId,
  { message: "Payer and payee must be different members", path: ["payeeId"] },
);
export type CreatePaymentRequest = z.infer<typeof CreatePaymentRequest>;
export type CreatePaymentResponse = { id: string };
