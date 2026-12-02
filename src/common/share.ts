import type { ExpenseGroupWithFullDetails } from "./api.ts";
import _ from "lodash";
import type { DbType } from "./domain.ts";

export type SharesByMemberId = Partial<Record<string, number>>;

export interface ParticipantWithWeight {
  memberId: string;
  weight: number;
}

export type WeightByMemberId = Partial<Record<string, number>>;

/**
 * Splits an amount of cents between the participants in proportion to their weights. Every share is a whole number
 * of cents and the shares add up to the amount: the cents left over after rounding down go to the participants with
 * the largest fractional parts, ties broken by member id so the result doesn't depend on the order of participants.
 * Participants with a weight of zero or less get no share.
 */
export function calculateShares(amount: number, participants: ParticipantWithWeight[]): SharesByMemberId {
  const weighted = participants.filter(({ weight }) => weight > 0);
  const totalWeight = weighted.reduce((acc, { weight }) => acc + weight, 0);

  if (totalWeight <= 0) {
    return {};
  }

  const exactShares = weighted.map(({ memberId, weight }) => ({ memberId, exact: (amount * weight) / totalWeight }));
  const shares: SharesByMemberId = {};
  let leftover = amount;

  for (const { memberId, exact } of exactShares) {
    const share = Math.floor(exact);
    shares[memberId] = share;
    leftover -= share;
  }

  const byFraction = _.sortBy(exactShares, [({ exact }) => Math.floor(exact) - exact, ({ memberId }) => memberId]);
  for (let i = 0; i < leftover; i++) {
    const { memberId } = byFraction[i % byFraction.length];
    shares[memberId] = (shares[memberId] ?? 0) + 1;
  }

  return shares;
}

export interface BalanceMatrix {
  [payerId: string]: {
    [payeeId: string]: number;
  };
}

/**
 * Given an expense group, calculate the balance matrix.
 * The balance matrix tells how much each member owes to each other member: `matrix[a][b]` is what `b` owes `a`, and
 * `matrix[b][a]` is always its negation. Members who are no longer in the group but still have expenses or payments
 * in it get rows too.
 */
export function calculateBalanceMatrix(group: DbType<ExpenseGroupWithFullDetails>): BalanceMatrix {
  const { expenses, payments, members } = group;
  const balanceMatrix: BalanceMatrix = {};

  const addDebt = (creditorId: string, debtorId: string, amount: number) => {
    const creditorRow = (balanceMatrix[creditorId] ??= {});
    const debtorRow = (balanceMatrix[debtorId] ??= {});
    creditorRow[debtorId] = (creditorRow[debtorId] ?? 0) + amount;
    debtorRow[creditorId] = (debtorRow[creditorId] ?? 0) - amount;
  };

  for (const member of members) {
    balanceMatrix[member.id] = {};
  }

  for (const { payerId, payeeId, amount } of payments) {
    addDebt(payerId, payeeId, amount);
  }

  for (const { amount, payerId, participants } of expenses) {
    const shares = calculateShares(amount, participants);

    for (const [participantId, share] of Object.entries(shares)) {
      // People do not owe themselves
      if (participantId !== payerId && share) {
        addDebt(payerId, participantId, share);
      }
    }
  }

  return balanceMatrix;
}

/**
 * Suggests who should pay the next expense: the participant whose balance is the lowest, i.e. who owes the group the
 * most. Paying the expense evens out the balances.
 */
export function calculateSuggestedPayerId(balances: BalancePerMember, participantIds: string[]): string {
  return _.sortBy(participantIds, (id) => balances[id] ?? 0)[0];
}

export type BalancePerMember = Partial<Record<string, number>>;

export function calculatePersonalBalances(matrix: BalanceMatrix): BalancePerMember {
  return Object.entries(matrix).reduce(
    (acc, [memberId, balances]) => {
      acc[memberId] = Object.values(balances).reduce((acc, balance) => acc + balance, 0);
      return acc;
    },
    {} as Partial<Record<string, number>>,
  );
}

export interface Transfer {
  payerId: string;
  payeeId: string;
  amount: number;
}

/**
 * Plans payments that settle everyone's balance with few transfers, at most one fewer than there are members with a
 * nonzero balance. Only the balances matter, not who owes whom in the balance matrix: someone who owes money may pay
 * a member they never shared an expense with.
 *
 * Debtors and creditors whose amounts match exactly are paired first, then the largest debts go to the largest
 * credits. Ties are broken by member id, so the same balances always give the same plan.
 */
export function calculateSettlement(balances: BalancePerMember): Transfer[] {
  const byAmountThenId = <T extends { id: string; amount: number }>(entries: T[]) =>
    _.sortBy(entries, [({ amount }) => -amount, ({ id }) => id]);

  const entries = Object.entries(balances).map(([id, balance]) => ({ id, balance: balance ?? 0 }));
  const debtors = byAmountThenId(
    entries.filter(({ balance }) => balance < 0).map(({ id, balance }) => ({ id, amount: -balance })),
  );
  const creditors = byAmountThenId(
    entries.filter(({ balance }) => balance > 0).map(({ id, balance }) => ({ id, amount: balance })),
  );

  const transfers: Transfer[] = [];
  const pay = (debtor: { id: string; amount: number }, creditor: { id: string; amount: number }, amount: number) => {
    transfers.push({ payerId: debtor.id, payeeId: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
  };

  // An exact match settles two balances with one transfer
  for (const debtor of debtors) {
    const creditor = creditors.find(({ amount }) => amount === debtor.amount);
    if (creditor) {
      pay(debtor, creditor, debtor.amount);
    }
  }

  // Pair the largest remaining debts and credits. Each transfer settles the debtor or the creditor, or both.
  const remainingDebtors = debtors.filter(({ amount }) => amount > 0);
  const remainingCreditors = creditors.filter(({ amount }) => amount > 0);
  let i = 0;
  let j = 0;
  while (i < remainingDebtors.length && j < remainingCreditors.length) {
    const debtor = remainingDebtors[i];
    const creditor = remainingCreditors[j];
    pay(debtor, creditor, Math.min(debtor.amount, creditor.amount));

    if (debtor.amount === 0) {
      i++;
    }
    if (creditor.amount === 0) {
      j++;
    }
  }

  return transfers;
}

/** Turns transfers into a balance matrix, where `matrix[payee][payer]` is the amount the payer should pay the payee */
export function transfersToMatrix(transfers: Transfer[]): BalanceMatrix {
  const matrix: BalanceMatrix = {};

  for (const { payerId, payeeId, amount } of transfers) {
    const payeeRow = (matrix[payeeId] ??= {});
    const payerRow = (matrix[payerId] ??= {});
    payeeRow[payerId] = (payeeRow[payerId] ?? 0) + amount;
    payerRow[payeeId] = (payerRow[payeeId] ?? 0) - amount;
  }

  return matrix;
}
