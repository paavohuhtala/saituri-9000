import { type Page, expect } from "@playwright/test";
import { MemberEditorModel } from "./MemberEditorModel";
import { ExpenseGroupPageModel } from "./ExpenseGroupPageModel";

export class FrontPageModel {
  private readonly page: Page;

  public readonly header;

  public readonly membersSection;
  public readonly membersTable;
  public readonly memberNames;

  public readonly nameInput;
  public readonly addButton;

  public readonly expenseGroupsSection;
  public readonly expenseGroupNameInput;
  public readonly addExpenseGroupButton;

  constructor(page: Page) {
    this.page = page;

    this.header = page.getByRole("link", { name: "Saituri 9000" });

    this.membersSection = page.locator("section").filter({ hasText: "Kaikki jäsenet" });
    this.membersTable = this.membersSection.locator("table");
    this.memberNames = this.membersTable.locator("td:nth-child(1)");

    this.nameInput = this.membersSection.getByRole("textbox", { name: "Nimi" });
    this.addButton = this.membersSection.getByRole("button", { name: "Lisää jäsen" });

    this.expenseGroupsSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Kuluryhmät" }) });
    this.expenseGroupNameInput = this.expenseGroupsSection.getByRole("textbox", { name: "Kuluryhmän nimi" });
    this.addExpenseGroupButton = this.expenseGroupsSection.getByRole("button", { name: "Lisää kuluryhmä" });
  }

  async goto() {
    await this.page.goto("/");
    await expect(this.header).toBeVisible();
  }

  async addMember(name: string) {
    await this.nameInput.fill(name);
    await this.addButton.click();
    await expect(this.nameInput).toHaveValue("");
  }

  async addExpenseGroup(name: string) {
    await this.expenseGroupNameInput.fill(name);
    await this.addExpenseGroupButton.click();
    await expect(this.expenseGroupNameInput).toHaveValue("");
  }

  async openExpenseGroup(name: string): Promise<ExpenseGroupPageModel> {
    await this.expenseGroupsSection.getByRole("link", { name }).click();

    const expenseGroupPage = new ExpenseGroupPageModel(this.page);
    await expect(expenseGroupPage.expensesHeading).toBeVisible();
    return expenseGroupPage;
  }

  async openMemberEditor(name: string): Promise<MemberEditorModel> {
    const memberRow = this.membersTable.locator("tr", { hasText: name });
    const editButton = memberRow.getByRole("link", { name: "Muokkaa" });
    await editButton.click();

    const memberEditor = new MemberEditorModel(this.page);
    await expect(memberEditor.locator).toBeVisible();
    return memberEditor;
  }
}
