import { z } from "zod";

const Name = z.string().trim().min(1);

export const NewMember = z.object({
  name: Name,
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
});
export type NewMember = z.infer<typeof NewMember>;

export const Member = NewMember.extend({
  id: z.string(),
  createdAt: z.string(),
});
export type Member = z.infer<typeof Member>;

export const NewExpenseGroup = z.object({
  name: Name,
});
export type NewExpenseGroup = z.infer<typeof NewExpenseGroup>;

export const ExpenseGroup = NewExpenseGroup.extend({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ExpenseGroup = z.infer<typeof ExpenseGroup>;

export const NewExpenseGroupMember = z.object({
  memberId: z.string(),
});
export type NewExpenseGroupMember = z.infer<typeof NewExpenseGroupMember>;

export const NewExpense = z.object({
  name: Name,
  // In cents
  amount: z.int().positive(),
  expenseGroupId: z.string(),
  payerId: z.string(),
});
export type NewExpense = z.infer<typeof NewExpense>;

export const Expense = NewExpense.extend({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Expense = z.infer<typeof Expense>;

export const NewExpenseParticipant = z.object({
  expenseId: z.string(),
  memberId: z.string(),
  weight: z.number(),
});
export type NewExpenseParticipant = z.infer<typeof NewExpenseParticipant>;

export const ExpenseParticipant = NewExpenseParticipant.extend({
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ExpenseParticipant = z.infer<typeof ExpenseParticipant>;

export const NewPayment = z.object({
  // In cents
  amount: z.int().positive(),
  payerId: z.string(),
  payeeId: z.string(),
  expenseGroupId: z.string(),
});
export type NewPayment = z.infer<typeof NewPayment>;

export const Payment = NewPayment.extend({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Payment = z.infer<typeof Payment>;

// Recursively convert updatedAt and createdAt to Date objects
// Hack because Prisma returns Date objects but our API returns ISO strings
export type DbType<T> = {
  [P in keyof T]: P extends "createdAt" | "updatedAt" ? Date : DbType<T[P]>;
};
