import { type Page, expect } from "@playwright/test";
import { ExpenseEditorModel } from "./ExpenseEditorModel";
import { CreatePaymentsModel } from "./CreatePaymentsModel";
import { PaymentEditorModel } from "./PaymentEditorModel";

export class ExpenseGroupPageModel {
  private readonly page: Page;

  public readonly expensesHeading;

  public readonly membersTable;
  public readonly memberToAddSelect;
  public readonly addMemberButton;

  public readonly expensesTable;
  public readonly newExpenseLink;

  public readonly balanceMatrix;

  public readonly paymentsTable;
  public readonly payDebtsLink;

  constructor(page: Page) {
    this.page = page;

    this.expensesHeading = page.getByRole("heading", { name: "Kulut" });

    // The tables are told apart by their headers
    this.membersTable = page.locator("table").filter({ has: page.locator("th", { hasText: "Balanssi" }) });
    this.memberToAddSelect = page.getByRole("combobox", { name: "Lisättävä jäsen" });
    this.addMemberButton = page.getByRole("button", { name: "Lisää jäsen ryhmään" });

    this.expensesTable = page.locator("table").filter({ has: page.locator("th", { hasText: "Selite" }) });
    this.newExpenseLink = page.getByRole("link", { name: "Luo uusi kulu" });

    this.balanceMatrix = page.locator("table").filter({ has: page.locator("th", { hasText: "maksaa" }) });

    this.paymentsTable = page.locator("table").filter({ has: page.locator("th", { hasText: "Saaja" }) });
    this.payDebtsLink = page.getByRole("link", { name: "Maksa velat" });
  }

  async addMember(name: string) {
    await this.memberToAddSelect.selectOption({ label: name });
    await this.addMemberButton.click();
    await expect(this.memberRow(name)).toBeVisible();
  }

  memberRow(name: string) {
    return this.membersTable.locator("tr", { has: this.page.locator("td", { hasText: name }) });
  }

  /** The balance column of a member's row */
  memberBalance(name: string) {
    return this.memberRow(name).locator("td:nth-child(2)");
  }

  expenseRow(name: string) {
    return this.expensesTable.locator("tr", { hasText: name });
  }

  /** The row of the balance matrix that tells what the member owes to the others */
  debtsOf(name: string) {
    return this.balanceMatrix.locator("tr", { has: this.page.locator("th", { hasText: `${name} maksaa` }) });
  }

  async openNewExpense(): Promise<ExpenseEditorModel> {
    await this.newExpenseLink.click();
    return this.expectExpenseEditor();
  }

  async openExpense(name: string): Promise<ExpenseEditorModel> {
    await this.expenseRow(name).getByRole("link", { name: "Muokkaa" }).click();
    return this.expectExpenseEditor();
  }

  /** Opens the payment on the row that has all the given texts */
  async openPayment(...texts: string[]): Promise<PaymentEditorModel> {
    let row = this.paymentsTable.locator("tr");
    for (const text of texts) {
      row = row.filter({ hasText: text });
    }
    await row.getByRole("link", { name: "Muokkaa" }).click();

    const editor = new PaymentEditorModel(this.page);
    await expect(editor.amountInput).toBeVisible();
    return editor;
  }

  async openPayments(): Promise<CreatePaymentsModel> {
    await this.payDebtsLink.click();
    const payments = new CreatePaymentsModel(this.page);
    await expect(payments.payerSelect).toBeVisible();
    return payments;
  }

  private async expectExpenseEditor() {
    const editor = new ExpenseEditorModel(this.page);
    await expect(editor.nameInput).toBeVisible();
    return editor;
  }
}
