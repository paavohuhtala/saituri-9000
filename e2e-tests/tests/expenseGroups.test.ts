import { expect } from "@playwright/test";
import { sTest } from "../sTest";
import type { FrontPageModel } from "../pom/FrontPageModel";
import type { ExpenseGroupPageModel } from "../pom/ExpenseGroupPageModel";

/** Creates the members and a group with all of them, and opens the group */
async function createGroupWithMembers(frontPage: FrontPageModel, names = ["Aino", "Bertta"]) {
  await frontPage.goto();
  for (const name of names) {
    await frontPage.addMember(name);
  }
  await frontPage.addExpenseGroup("Mökkireissu");

  const groupPage = await frontPage.openExpenseGroup("Mökkireissu");
  for (const name of names) {
    await groupPage.addMember(name);
  }
  return groupPage;
}

sTest("can split an expense, edit it and settle the debt", async ({ frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);
  await expect(groupPage.memberBalance("Aino")).toHaveText("0,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("0,00 €");

  // Both members participate by default
  let editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Ruokaostokset");
  await editor.amountInput.fill("10");
  await editor.selectPayer("Aino");
  await editor.save();

  await expect(groupPage.expenseRow("Ruokaostokset")).toContainText("10,00 €");
  await expect(groupPage.memberBalance("Aino")).toHaveText("5,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("− 5,00 €");
  await expect(groupPage.debtsOf("Bertta")).toContainText("5,00 €");

  // Bertta's weight doubles and the amount triples. The form is submitted with Enter, without leaving the amount
  // field first, so the typed amount must be used even though the field never lost focus.
  editor = await groupPage.openExpense("Ruokaostokset");
  await expect(editor.amountInput).toHaveValue("10,00");
  await editor.weightInput("Bertta").fill("2");
  await editor.amountInput.fill("30");
  await editor.amountInput.press("Enter");
  await expect(groupPage.expensesHeading).toBeVisible();

  await expect(groupPage.expenseRow("Ruokaostokset")).toContainText("30,00 €");
  await expect(groupPage.memberBalance("Aino")).toHaveText("20,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("− 20,00 €");

  const payments = await groupPage.openPayments();
  await payments.selectPayer("Bertta");
  await expect(payments.markAsPaidButtons).toHaveCount(1);
  await payments.markAsPaidButtons.click();
  await expect(payments.noDebtsMessage).toBeVisible();

  await frontPage.goto();
  await frontPage.openExpenseGroup("Mökkireissu");
  await expect(groupPage.memberBalance("Aino")).toHaveText("0,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("0,00 €");
  await expect(groupPage.paymentsTable.locator("tr", { hasText: "Bertta" })).toContainText("20,00 €");
});

sTest("splits an odd amount without leaving a cent unpaid", async ({ frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);

  const editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Olut");
  await editor.amountInput.fill("10,01");
  await editor.selectPayer("Aino");
  await editor.save();

  // Who pays the extra cent depends on the member ids, so only check that the debt adds up on both sides
  await expect(groupPage.memberBalance("Aino")).toHaveText(/^5,0[01] €$/);
  const ainoBalance = await groupPage.memberBalance("Aino").textContent();
  await expect(groupPage.memberBalance("Bertta")).toHaveText(`− ${ainoBalance}`);

  const payments = await groupPage.openPayments();
  await payments.selectPayer("Bertta");
  await payments.markAsPaidButtons.click();
  await expect(payments.noDebtsMessage).toBeVisible();

  await frontPage.goto();
  await frontPage.openExpenseGroup("Mökkireissu");
  await expect(groupPage.memberBalance("Aino")).toHaveText("0,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("0,00 €");
});

sTest("shows an error and keeps the input when saving an expense fails", async ({ page, frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);
  const editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Polttopuut");
  await editor.amountInput.fill("25");
  await editor.selectPayer("Bertta");

  const expensesUrl = "**/api/expense-groups/*/expenses";
  await page.route(expensesUrl, (route) => route.fulfill({ status: 500, body: "Internal Server Error" }));
  await editor.saveButton.click();

  await expect(editor.error).toHaveText(/Tallennus epäonnistui \(virhe 500\)/);
  await expect(editor.nameInput).toHaveValue("Polttopuut");
  await expect(editor.amountInput).toHaveValue("25,00");

  await page.unroute(expensesUrl);
  await editor.save();
  await expect(groupPage.expenseRow("Polttopuut")).toContainText("25,00 €");
});

sTest("a participant can be given a fractional weight", async ({ frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);
  const editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Sauna");
  await editor.amountInput.fill("15");
  await editor.selectPayer("Aino");

  // Typing "0,5" passes through "0", which must not remove the participant midway
  await editor.weightInput("Bertta").fill("");
  await editor.weightInput("Bertta").pressSequentially("0,5", { delay: 20 });
  await expect(editor.weightInput("Bertta")).toHaveValue("0,5");
  await editor.save();

  // Aino pays 10 € and Bertta 5 €
  await expect(groupPage.memberBalance("Bertta")).toHaveText("− 5,00 €");
});

sTest("debts are settled with as few payments as possible", async ({ frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage, ["Aino", "Bertta", "Cecilia"]);

  // Aino pays for herself and Bertta, then Bertta pays the same for herself and Cecilia. Bertta is even, so instead of
  // Cecilia paying Bertta and Bertta paying Aino, Cecilia pays Aino directly.
  let editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Bensa");
  await editor.amountInput.fill("20");
  await editor.toggleParticipant("Cecilia");
  await editor.selectPayer("Aino");
  await editor.save();

  editor = await groupPage.openNewExpense();
  await editor.nameInput.fill("Ruoka");
  await editor.amountInput.fill("20");
  await editor.toggleParticipant("Aino");
  await editor.selectPayer("Bertta");
  await editor.save();

  await expect(groupPage.memberBalance("Aino")).toHaveText("10,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("0,00 €");
  await expect(groupPage.memberBalance("Cecilia")).toHaveText("− 10,00 €");
  await expect(groupPage.debtsOf("Cecilia")).toContainText("10,00 €");
  await expect(groupPage.debtsOf("Bertta")).not.toContainText("€");

  const payments = await groupPage.openPayments();
  await payments.selectPayer("Bertta");
  await expect(payments.noDebtsMessage).toBeVisible();

  await payments.selectPayer("Cecilia");
  await expect(payments.markAsPaidButtons).toHaveCount(1);
  await expect(payments.card("Aino")).toContainText("10,00 €");
  await payments.markAsPaidButtons.click();
  await expect(payments.noDebtsMessage).toBeVisible();

  await frontPage.goto();
  await frontPage.openExpenseGroup("Mökkireissu");
  for (const name of ["Aino", "Bertta", "Cecilia"]) {
    await expect(groupPage.memberBalance(name)).toHaveText("0,00 €");
    await expect(groupPage.debtsOf(name)).not.toContainText("€");
  }
});

/** Adds an expense split evenly between all members of the group */
async function addExpense(groupPage: ExpenseGroupPageModel, name: string, amount: string, payer: string) {
  const editor = await groupPage.openNewExpense();
  await editor.nameInput.fill(name);
  await editor.amountInput.fill(amount);
  await editor.selectPayer(payer);
  await editor.save();
}

sTest("can delete an expense after confirming", async ({ page, frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);
  await addExpense(groupPage, "Ruokaostokset", "10", "Aino");
  await addExpense(groupPage, "Polttopuut", "4", "Bertta");
  await expect(groupPage.memberBalance("Aino")).toHaveText("3,00 €");

  // Cancelling the confirmation keeps the expense
  const editor = await groupPage.openExpense("Ruokaostokset");
  await page.getByRole("button", { name: "Poista kulu" }).click();
  await page.getByRole("button", { name: "Peruuta" }).last().click();
  await expect(page.getByRole("button", { name: "Poista kulu" })).toBeVisible();

  await editor.delete();
  await expect(groupPage.expenseRow("Ruokaostokset")).toHaveCount(0);
  await expect(groupPage.expenseRow("Polttopuut")).toBeVisible();
  await expect(groupPage.memberBalance("Aino")).toHaveText("− 2,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("2,00 €");
});

sTest("can edit and delete a payment", async ({ frontPage }) => {
  const groupPage = await createGroupWithMembers(frontPage);
  await addExpense(groupPage, "Ruokaostokset", "10", "Aino");

  const payments = await groupPage.openPayments();
  await payments.selectPayer("Bertta");
  await payments.markAsPaidButtons.click();
  await expect(payments.noDebtsMessage).toBeVisible();

  await frontPage.goto();
  await frontPage.openExpenseGroup("Mökkireissu");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("0,00 €");

  // Bertta actually paid only 3 €
  let editor = await groupPage.openPayment("Bertta", "5,00 €");
  await expect(editor.payerSelect.locator("option:checked")).toHaveText("Bertta");
  await expect(editor.payeeSelect.locator("option:checked")).toHaveText("Aino");
  await expect(editor.amountInput).toHaveValue("5,00");
  await editor.amountInput.fill("3");
  await editor.save();

  await expect(groupPage.paymentsTable.locator("tr", { hasText: "Bertta" })).toContainText("3,00 €");
  await expect(groupPage.memberBalance("Bertta")).toHaveText("− 2,00 €");

  // A payment can't go from someone to themselves
  editor = await groupPage.openPayment("Bertta", "3,00 €");
  await editor.payeeSelect.selectOption({ label: "Bertta" });
  await expect(editor.saveButton).toBeDisabled();
  await editor.payeeSelect.selectOption({ label: "Aino" });

  await editor.delete();
  await expect(groupPage.paymentsTable).toHaveCount(0);
  await expect(groupPage.memberBalance("Bertta")).toHaveText("− 5,00 €");
});
