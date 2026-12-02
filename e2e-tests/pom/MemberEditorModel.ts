import type { Page } from "@playwright/test";
import { BreadcrumbsModel } from "./BreadcrumbsModel";

export class MemberEditorModel {
  public readonly breadcrumbs;

  public readonly locator;
  public readonly nameInput;
  public readonly phoneNumberInput;
  public readonly emailInput;
  public readonly saveButton;

  constructor(page: Page) {
    this.breadcrumbs = new BreadcrumbsModel(page);

    this.locator = page.getByTestId("member-editor");
    this.nameInput = this.locator.getByRole("textbox", { name: "Nimi" });
    this.phoneNumberInput = this.locator.getByRole("textbox", { name: "Puhelinnumero" });
    this.emailInput = this.locator.getByRole("textbox", { name: "Sähköposti" });
    this.saveButton = this.locator.getByRole("button", { name: "Tallenna" });
  }
}
