import { type Page, expect } from "@playwright/test";

export class ExpenseEditorModel {
  private readonly page: Page;

  public readonly nameInput;
  public readonly amountInput;
  public readonly payerSelect;
  public readonly saveButton;
  public readonly error;

  constructor(page: Page) {
    this.page = page;

    this.nameInput = page.getByRole("textbox", { name: "Kuvaus" });
    this.amountInput = page.getByRole("textbox", { name: "Summa €" });
    this.payerSelect = page.getByRole("combobox", { name: "Maksaja" });
    this.saveButton = page.getByRole("button", { name: "Tallenna kulu" });
    this.error = page.getByRole("alert");
  }

  participant(name: string) {
    return this.page.locator("li").filter({ has: this.page.getByRole("button", { name, exact: true }) });
  }

  weightInput(name: string) {
    return this.participant(name).getByRole("textbox", { name: "Kerroin" });
  }

  /** Adds the member to the participants or removes them */
  async toggleParticipant(name: string) {
    await this.participant(name).getByRole("button", { name, exact: true }).click();
  }

  async selectPayer(name: string) {
    await this.payerSelect.selectOption({ label: name });
  }

  /** Deletes the expense, confirming it, and waits until the app has returned to the expense group page */
  async delete() {
    await this.page.getByRole("button", { name: "Poista kulu" }).click();
    await this.page.getByRole("button", { name: "Poista", exact: true }).click();
    await expect(this.page.getByRole("heading", { name: "Kulut" })).toBeVisible();
  }

  /** Saves and waits until the app has returned to the expense group page */
  async save() {
    await this.saveButton.click();
    await expect(this.page.getByRole("heading", { name: "Kulut" })).toBeVisible();
  }
}
