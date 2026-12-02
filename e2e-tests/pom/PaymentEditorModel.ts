import { type Page, expect } from "@playwright/test";

export class PaymentEditorModel {
  private readonly page: Page;

  public readonly payerSelect;
  public readonly payeeSelect;
  public readonly amountInput;
  public readonly saveButton;

  constructor(page: Page) {
    this.page = page;

    this.payerSelect = page.getByRole("combobox", { name: "Maksaja" });
    this.payeeSelect = page.getByRole("combobox", { name: "Saaja" });
    this.amountInput = page.getByRole("textbox", { name: "Summa €" });
    this.saveButton = page.getByRole("button", { name: "Tallenna maksu" });
  }

  /** Saves and waits until the app has returned to the expense group page */
  async save() {
    await this.saveButton.click();
    await expect(this.page.getByRole("heading", { name: "Kulut" })).toBeVisible();
  }

  /** Deletes the payment, confirming it, and waits until the app has returned to the expense group page */
  async delete() {
    await this.page.getByRole("button", { name: "Poista maksu" }).click();
    await this.page.getByRole("button", { name: "Poista", exact: true }).click();
    await expect(this.page.getByRole("heading", { name: "Kulut" })).toBeVisible();
  }
}
