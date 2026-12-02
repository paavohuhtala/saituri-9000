import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { ExpenseGroupWithFullDetails } from "./api.ts";
import type { DbType } from "./domain.ts";
import {
  calculateBalanceMatrix,
  calculatePersonalBalances,
  calculateSettlement,
  calculateShares,
  calculateSuggestedPayerId,
  type ParticipantWithWeight,
  type Transfer,
  transfersToMatrix,
} from "./share.ts";

const participants = (...weights: [string, number][]): ParticipantWithWeight[] =>
  weights.map(([memberId, weight]) => ({ memberId, weight }));

const sum = (values: (number | undefined)[]) => values.reduce<number>((acc, value) => acc + (value ?? 0), 0);

interface TestExpense {
  amount: number;
  payerId: string;
  participants: ParticipantWithWeight[];
}

interface TestPayment {
  amount: number;
  payerId: string;
  payeeId: string;
}

/** Builds a group with only the fields the balance calculation reads */
function group(memberIds: string[], expenses: TestExpense[], payments: TestPayment[] = []) {
  return {
    members: memberIds.map((id) => ({ id })),
    expenses,
    payments,
  } as unknown as DbType<ExpenseGroupWithFullDetails>;
}

describe("calculateShares", () => {
  test("splits evenly divisible amounts exactly", () => {
    assert.deepEqual(calculateShares(900, participants(["a", 1], ["b", 1], ["c", 1])), { a: 300, b: 300, c: 300 });
  });

  test("respects weights", () => {
    assert.deepEqual(calculateShares(1000, participants(["a", 3], ["b", 1])), { a: 750, b: 250 });
  });

  test("gives whole cents that add up to the amount", () => {
    for (const amount of [1, 2, 100, 1001, 9999, 123457]) {
      const shares = calculateShares(amount, participants(["a", 1], ["b", 1.5], ["c", 0.3], ["d", 2]));
      assert.equal(sum(Object.values(shares)), amount, `amount ${amount}`);
      for (const share of Object.values(shares)) {
        assert.ok(Number.isInteger(share), `share ${share} of ${amount}`);
      }
    }
  });

  test("gives leftover cents to the largest fractions", () => {
    // Exact shares are 33.33…, 33.33… and 33.33…: one cent left over, tie broken by member id
    assert.deepEqual(calculateShares(100, participants(["c", 1], ["b", 1], ["a", 1])), { a: 34, b: 33, c: 33 });
    // Exact shares are 66.66… and 33.33…
    assert.deepEqual(calculateShares(100, participants(["a", 1], ["b", 2])), { a: 33, b: 67 });
  });

  test("does not depend on the order of participants", () => {
    const forward = calculateShares(1001, participants(["a", 1], ["b", 1]));
    const backward = calculateShares(1001, participants(["b", 1], ["a", 1]));
    assert.deepEqual(forward, backward);
  });

  test("ignores participants without a positive weight", () => {
    assert.deepEqual(calculateShares(100, participants(["a", 1], ["b", 0], ["c", -1])), { a: 100 });
  });

  test("returns no shares when nobody has weight", () => {
    assert.deepEqual(calculateShares(100, []), {});
    assert.deepEqual(calculateShares(100, participants(["a", 0])), {});
  });
});

describe("calculateBalanceMatrix", () => {
  test("records what participants owe the payer", () => {
    const matrix = calculateBalanceMatrix(
      group(["a", "b", "c"], [{ amount: 900, payerId: "a", participants: participants(["a", 1], ["b", 1], ["c", 1]) }]),
    );
    assert.deepEqual(matrix, { a: { b: 300, c: 300 }, b: { a: -300 }, c: { a: -300 } });
  });

  test("is antisymmetric when an expense splits into half cents", () => {
    const matrix = calculateBalanceMatrix(
      group(["a", "b"], [{ amount: 1001, payerId: "a", participants: participants(["a", 1], ["b", 1]) }]),
    );
    assert.equal(matrix.a.b, -matrix.b.a);
  });

  test("settles to zero after paying the suggested amount", () => {
    const expenses = [
      { amount: 1001, payerId: "a", participants: participants(["a", 1], ["b", 1]) },
      { amount: 333, payerId: "b", participants: participants(["a", 2], ["b", 1], ["c", 1]) },
      { amount: 1, payerId: "c", participants: participants(["a", 1], ["b", 1], ["c", 1]) },
    ];
    const before = calculateBalanceMatrix(group(["a", "b", "c"], expenses));

    // Every debtor pays every creditor what the matrix says they owe, as the payment page suggests
    const payments: TestPayment[] = [];
    for (const [debtorId, row] of Object.entries(before)) {
      for (const [creditorId, balance] of Object.entries(row)) {
        if (balance < 0) {
          payments.push({ payerId: debtorId, payeeId: creditorId, amount: -balance });
        }
      }
    }

    const after = calculateBalanceMatrix(group(["a", "b", "c"], expenses, payments));
    for (const row of Object.values(after)) {
      for (const balance of Object.values(row)) {
        assert.equal(balance, 0);
      }
    }
  });

  test("keeps personal balances summing to zero", () => {
    const matrix = calculateBalanceMatrix(
      group(
        ["a", "b", "c"],
        [
          { amount: 1001, payerId: "a", participants: participants(["a", 1], ["b", 1]) },
          { amount: 777, payerId: "b", participants: participants(["a", 1.5], ["b", 1], ["c", 0.5]) },
        ],
        [{ amount: 250, payerId: "c", payeeId: "b" }],
      ),
    );
    assert.equal(sum(Object.values(calculatePersonalBalances(matrix))), 0);
  });

  test("handles payers and participants who are no longer members", () => {
    const matrix = calculateBalanceMatrix(
      group(
        ["a"],
        [{ amount: 100, payerId: "gone", participants: participants(["a", 1], ["left", 1]) }],
        [{ amount: 10, payerId: "a", payeeId: "gone" }],
      ),
    );
    assert.deepEqual(matrix, { a: { gone: -40 }, gone: { a: 40, left: 50 }, left: { gone: -50 } });
  });

  test("ignores expenses nobody participates in", () => {
    const matrix = calculateBalanceMatrix(group(["a", "b"], [{ amount: 100, payerId: "a", participants: [] }]));
    assert.deepEqual(matrix, { a: {}, b: {} });
  });
});

describe("calculateSuggestedPayerId", () => {
  test("suggests the participant who owes the most", () => {
    assert.equal(calculateSuggestedPayerId({ a: 500, b: -300, c: -200 }, ["a", "b", "c"]), "b");
  });

  test("only considers participants", () => {
    assert.equal(calculateSuggestedPayerId({ a: 500, b: -300, c: -200 }, ["a", "c"]), "c");
  });

  test("treats members without a balance as even", () => {
    assert.equal(calculateSuggestedPayerId({ a: 100 }, ["a", "new"]), "new");
  });
});

/** Applies transfers to balances: paying raises the payer's balance and lowers the payee's */
function applyTransfers(balances: Record<string, number>, transfers: Transfer[]) {
  const result = { ...balances };
  for (const { payerId, payeeId, amount } of transfers) {
    result[payerId] = (result[payerId] ?? 0) + amount;
    result[payeeId] = (result[payeeId] ?? 0) - amount;
  }
  return result;
}

function assertSettles(balances: Record<string, number>, transfers: Transfer[]) {
  for (const [id, balance] of Object.entries(applyTransfers(balances, transfers))) {
    assert.equal(balance, 0, `balance of ${id} after ${JSON.stringify(transfers)}`);
  }
  for (const { amount } of transfers) {
    assert.ok(Number.isInteger(amount) && amount > 0, `transfer of ${amount}`);
  }
  const nonzero = Object.values(balances).filter((balance) => balance !== 0).length;
  assert.ok(transfers.length <= Math.max(nonzero - 1, 0), `${transfers.length} transfers for ${nonzero} balances`);
}

describe("calculateSettlement", () => {
  test("needs no transfers when everyone is even", () => {
    assert.deepEqual(calculateSettlement({ a: 0, b: 0 }), []);
    assert.deepEqual(calculateSettlement({}), []);
  });

  test("lets a debtor pay a creditor they owe nothing to directly", () => {
    // A paid for A and B, B paid the same for B and C: B is even, and C pays A directly
    const matrix = calculateBalanceMatrix(
      group(
        ["a", "b", "c"],
        [
          { amount: 2000, payerId: "a", participants: participants(["a", 1], ["b", 1]) },
          { amount: 2000, payerId: "b", participants: participants(["b", 1], ["c", 1]) },
        ],
      ),
    );
    assert.deepEqual(calculateSettlement(calculatePersonalBalances(matrix)), [
      { payerId: "c", payeeId: "a", amount: 1000 },
    ]);
  });

  test("pairs exactly matching amounts first", () => {
    // Largest first alone would take four transfers: c -> a 400, d -> a 100, d -> b 200 and e -> b 100
    const balances = { a: 500, b: 300, c: -400, d: -300, e: -100 };
    assert.deepEqual(calculateSettlement(balances), [
      { payerId: "d", payeeId: "b", amount: 300 },
      { payerId: "c", payeeId: "a", amount: 400 },
      { payerId: "e", payeeId: "a", amount: 100 },
    ]);
  });

  test("gives the same plan regardless of the order of balances", () => {
    const balances = { a: 500, b: 500, c: -500, d: -250, e: -250 };
    const reversed = Object.fromEntries(Object.entries(balances).reverse());
    assert.deepEqual(calculateSettlement(balances), calculateSettlement(reversed));
  });

  test("settles random balances with fewer transfers than balances", () => {
    // A small deterministic generator, so that failures can be reproduced
    let seed = 1;
    const random = (max: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % max;
    };

    for (let round = 0; round < 500; round++) {
      const memberCount = 2 + random(8);
      const balances: Record<string, number> = {};
      let sum = 0;
      for (let i = 0; i < memberCount - 1; i++) {
        balances[`m${i}`] = random(20001) - 10000;
        sum += balances[`m${i}`];
      }
      balances[`m${memberCount - 1}`] = -sum;

      assertSettles(balances, calculateSettlement(balances));
    }
  });

  test("a plan stays valid as its transfers are paid one by one", () => {
    const balances = { a: 1234, b: 766, c: -1000, d: -700, e: -300 };
    let remaining: Record<string, number> = balances;

    for (let paid = 0; paid < 10; paid++) {
      const plan = calculateSettlement(remaining);
      if (plan.length === 0) {
        break;
      }
      assertSettles(remaining, plan);
      // Pay the last transfer of the plan, then plan again
      remaining = applyTransfers(remaining, plan.slice(-1));
    }

    assert.deepEqual(calculateSettlement(remaining), []);
  });
});

describe("transfersToMatrix", () => {
  test("records what each payer pays each payee", () => {
    assert.deepEqual(
      transfersToMatrix([
        { payerId: "c", payeeId: "a", amount: 300 },
        { payerId: "c", payeeId: "b", amount: 200 },
      ]),
      { a: { c: 300 }, b: { c: 200 }, c: { a: -300, b: -200 } },
    );
  });
});
