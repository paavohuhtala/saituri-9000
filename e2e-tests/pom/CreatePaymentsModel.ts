import type { Page } from "@playwright/test";

export class CreatePaymentsModel {
  public readonly payerSelect;
  public readonly markAsPaidButtons;
  public readonly noDebtsMessage;

  constructor(page: Page) {
    this.payerSelect = page.getByRole("combobox", { name: "Maksaja" });
    this.markAsPaidButtons = page.getByRole("button", { name: "Merkitse maksetuksi" });
    this.noDebtsMessage = page.getByText("Ei maksamattomia velkoja!");
  }

  async selectPayer(name: string) {
    await this.payerSelect.selectOption({ label: name });
  }
}
