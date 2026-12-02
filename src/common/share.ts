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

export function calculateSuggestedPayerId(matrix: BalanceMatrix, participantIds: string[]): string {
  const sortedBalanceAndId = _.sortBy(
    participantIds.map((payerId): [number, string] => [
      participantIds.reduce((acc, payeeId) => acc + (matrix[payerId]?.[payeeId] ?? 0), 0),
      payerId,
    ]),
    (e) => e[0],
  );
  return sortedBalanceAndId[0][1];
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
