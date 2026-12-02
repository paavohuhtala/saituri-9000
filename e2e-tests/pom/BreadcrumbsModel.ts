import type { Page } from "@playwright/test";

export class BreadcrumbsModel {
  public readonly locator;
  public readonly items;

  constructor(page: Page) {
    this.locator = page.getByTestId("breadcrumbs");
    this.items = this.locator.getByTestId("breadcrumb");
  }
}
