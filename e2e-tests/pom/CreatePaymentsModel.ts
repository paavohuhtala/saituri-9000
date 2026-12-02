import type { Page } from "@playwright/test";

export class CreatePaymentsModel {
  private readonly page: Page;

  public readonly payerSelect;
  public readonly markAsPaidButtons;
  public readonly noDebtsMessage;

  constructor(page: Page) {
    this.page = page;
    this.payerSelect = page.getByRole("combobox", { name: "Maksaja" });
    this.markAsPaidButtons = page.getByRole("button", { name: "Merkitse maksetuksi" });
    this.noDebtsMessage = page.getByText("Ei maksamattomia velkoja!");
  }

  /** The card for paying the member, which shows the amount */
  card(payeeName: string) {
    return this.page.locator("div").filter({ has: this.markAsPaidButtons, hasText: payeeName }).last();
  }

  async selectPayer(name: string) {
    await this.payerSelect.selectOption({ label: name });
  }
}
