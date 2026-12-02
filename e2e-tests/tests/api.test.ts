import { type APIRequestContext, expect } from "@playwright/test";
import { sTest } from "../sTest";

// Cases the UI doesn't let the user reach, checked against the API directly

async function post(request: APIRequestContext, url: string, data: unknown) {
  return request.post(`/api${url}`, { data });
}

async function createMember(request: APIRequestContext, name: string): Promise<string> {
  const response = await post(request, "/members", { name });
  expect(response.status()).toBe(200);
  return (await response.json()).id;
}

async function createGroup(request: APIRequestContext, name: string, memberIds: string[]): Promise<string> {
  const response = await post(request, "/expense-groups", { name });
  expect(response.status()).toBe(200);
  const { id } = await response.json();
  for (const memberId of memberIds) {
    expect((await post(request, `/expense-groups/${id}/members`, { memberId })).status()).toBe(200);
  }
  return id;
}

function expense(payerId: string, participantIds: string[], amount = 1000) {
  return {
    name: "Kulu",
    amount,
    payerId,
    participants: participantIds.map((memberId) => ({ memberId, weight: 1 })),
  };
}

async function createExpense(request: APIRequestContext, groupId: string, data: unknown): Promise<string> {
  const response = await post(request, `/expense-groups/${groupId}/expenses`, data);
  expect(response.status()).toBe(200);
  return (await response.json()).id;
}

async function getGroup(request: APIRequestContext, groupId: string) {
  const response = await request.get(`/api/expense-groups/${groupId}`);
  expect(response.status()).toBe(200);
  return response.json();
}

sTest("rejects invalid expenses and payments", async ({ request }) => {
  const a = await createMember(request, "A");
  const b = await createMember(request, "B");
  const group = await createGroup(request, "G", [a, b]);
  const url = `/expense-groups/${group}`;

  const invalidExpenses = [
    { ...expense(a, [a, b]), amount: 0 },
    { ...expense(a, [a, b]), amount: -100 },
    { ...expense(a, [a, b]), name: "  " },
    expense(a, []),
    { ...expense(a, [a]), participants: [{ memberId: a, weight: 0 }] },
    expense(a, [a, a]),
  ];
  for (const data of invalidExpenses) {
    expect((await post(request, `${url}/expenses`, data)).status(), JSON.stringify(data)).toBe(400);
  }

  expect((await post(request, `${url}/payments`, { payerId: a, payeeId: a, amount: 100 })).status()).toBe(400);
  expect((await post(request, `${url}/payments`, { payerId: a, payeeId: b, amount: 0 })).status()).toBe(400);
  expect((await post(request, "/members", { name: "" })).status()).toBe(400);
});

sTest("only members of the group can be in its expenses and payments", async ({ request }) => {
  const a = await createMember(request, "A");
  const outsider = await createMember(request, "Ulkopuolinen");
  const group = await createGroup(request, "G", [a]);
  const url = `/expense-groups/${group}`;

  expect((await post(request, `${url}/expenses`, expense(outsider, [a]))).status()).toBe(400);
  expect((await post(request, `${url}/expenses`, expense(a, [a, outsider]))).status()).toBe(400);
  expect((await post(request, `${url}/payments`, { payerId: a, payeeId: outsider, amount: 100 })).status()).toBe(400);

  const { expenses, payments } = await getGroup(request, group);
  expect(expenses).toHaveLength(0);
  expect(payments).toHaveLength(0);
});

sTest("a member with expenses can't be removed from the group", async ({ request }) => {
  const a = await createMember(request, "A");
  const b = await createMember(request, "B");
  const c = await createMember(request, "C");
  const group = await createGroup(request, "G", [a, b, c]);
  await createExpense(request, group, expense(a, [a, b]));

  expect((await request.delete(`/api/expense-groups/${group}/members/${a}`)).status()).toBe(409);
  expect((await request.delete(`/api/expense-groups/${group}/members/${b}`)).status()).toBe(409);
  expect((await request.delete(`/api/expense-groups/${group}/members/${c}`)).status()).toBe(200);

  const { members } = await getGroup(request, group);
  expect(members.map(({ id }: { id: string }) => id).sort()).toEqual([a, b].sort());
});

sTest("expenses can be deleted, but only through their own group", async ({ request }) => {
  const a = await createMember(request, "A");
  const b = await createMember(request, "B");
  const group = await createGroup(request, "G", [a, b]);
  const otherGroup = await createGroup(request, "Toinen", [a, b]);
  const expenseId = await createExpense(request, group, expense(a, [a, b]));

  const editUrl = (groupId: string) => `/api/expense-groups/${groupId}/expenses/${expenseId}`;
  expect((await request.put(editUrl(otherGroup), { data: expense(b, [a, b]) })).status()).toBe(404);
  expect((await request.delete(editUrl(otherGroup))).status()).toBe(404);
  expect((await getGroup(request, group)).expenses).toHaveLength(1);

  expect((await request.delete(editUrl(group))).status()).toBe(200);
  expect((await request.delete(editUrl(group))).status()).toBe(404);

  const { expenses, balanceMatrix } = await getGroup(request, group);
  expect(expenses).toHaveLength(0);
  expect(balanceMatrix).toEqual({ [a]: {}, [b]: {} });
});

sTest("payments can be edited and deleted only through their own group", async ({ request }) => {
  const a = await createMember(request, "A");
  const b = await createMember(request, "B");
  const group = await createGroup(request, "G", [a, b]);
  const otherGroup = await createGroup(request, "Toinen", [a, b]);

  const response = await post(request, `/expense-groups/${group}/payments`, { payerId: a, payeeId: b, amount: 100 });
  const { id: paymentId } = await response.json();

  const url = (groupId: string) => `/api/expense-groups/${groupId}/payments/${paymentId}`;
  const update = { payerId: b, payeeId: a, amount: 200 };
  expect((await request.put(url(otherGroup), { data: update })).status()).toBe(404);
  expect((await request.delete(url(otherGroup))).status()).toBe(404);

  expect((await request.put(url(group), { data: update })).status()).toBe(200);
  expect((await getGroup(request, group)).payments[0]).toMatchObject(update);

  expect((await request.delete(url(group))).status()).toBe(200);
  expect((await request.delete(url(group))).status()).toBe(404);
});

sTest("database conflicts are client errors", async ({ request }) => {
  const a = await createMember(request, "A");
  const group = await createGroup(request, "G", [a]);

  // Adding the same member twice
  expect((await post(request, `/expense-groups/${group}/members`, { memberId: a })).status()).toBe(409);
  // Adding a member that doesn't exist
  const missingId = "00000000-0000-0000-0000-000000000000";
  expect((await post(request, `/expense-groups/${group}/members`, { memberId: missingId })).status()).toBe(400);
  // Updating a member that doesn't exist
  expect((await request.put(`/api/members/${missingId}`, { data: { name: "X" } })).status()).toBe(404);
});

sTest("a new member can be created with contact details", async ({ request }) => {
  const response = await post(request, "/members", { name: "A", phone: "+358 40 1234567", email: "a@example.com" });
  expect(await response.json()).toMatchObject({ name: "A", phone: "+358 40 1234567", email: "a@example.com" });
});
