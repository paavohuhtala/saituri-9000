import React from "react";
import { ViewContainer, ViewTitle } from "../common/layout";
import { Navigate, useNavigate, useParams } from "react-router";
import { useCreateExpenseMutation, useGetExpenseGroupQuery } from "../redux/saituriApi";
import { ExpenseEditor } from "./ExpenseEditor";
import { Breadcrumbs } from "../common/Breadcrumbs";
import type { CreateExpenseRequest } from "../../common/api";
import { SuccessAnimation } from "../common/Success";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { delayMs } from "../delay";
import { skipToken } from "@reduxjs/toolkit/query";
import { MutationError } from "../common/MutationError";

export function NewExpenseForm() {
  const navigate = useNavigate();
  const { expenseGroupId } = useParams();
  const { data: expenseGroup } = useGetExpenseGroupQuery(expenseGroupId ?? skipToken);
  const members = expenseGroup?.members ?? [];
  const [createExpense, createExpenseStatus] = useCreateExpenseMutation();

  if (!expenseGroupId) {
    return <Navigate to="/" replace />;
  }

  if (!expenseGroup) {
    return (
      <ViewContainer>
        <LoadingIndicator />
      </ViewContainer>
    );
  }

  if (createExpenseStatus.isSuccess) {
    return <SuccessAnimation title="Kulu luotu!" />;
  }

  const onSaveExpense = async (expense: CreateExpenseRequest) => {
    if (createExpenseStatus.isLoading) {
      return;
    }

    const result = await createExpense({
      ...expense,
      expenseGroupId: expenseGroupId,
    });

    if (result.error) {
      return;
    }

    setTimeout(() => {
      navigate(`/expense-group/${expenseGroupId}`);
    }, delayMs(1000));
  };

  return (
    <ViewContainer>
      <Breadcrumbs expenseGroup={expenseGroup} />
      {createExpenseStatus.isLoading && <ViewTitle>Luodaan kulua...</ViewTitle>}
      <MutationError error={createExpenseStatus.error} />
      <ExpenseEditor
        hidden={createExpenseStatus.isLoading}
        expenseGroup={expenseGroup}
        members={members}
        onSaveExpense={onSaveExpense}
      />
    </ViewContainer>
  );
}
