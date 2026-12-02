import React from "react";
import { ViewContainer, ViewTitle } from "../common/layout";
import { Navigate, useNavigate, useParams } from "react-router";
import { useGetExpenseGroupQuery, useUpdateExpenseMutation } from "../redux/saituriApi";
import { ExpenseEditor } from "./ExpenseEditor";
import { ButtonLink } from "../common/Button";
import { Breadcrumbs } from "../common/Breadcrumbs";
import type { CreateExpenseRequest } from "../../common/api";
import { SuccessAnimation } from "../common/Success";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { delayMs } from "../delay";
import { skipToken } from "@reduxjs/toolkit/query";
import { MutationError } from "../common/MutationError";

export function EditExpenseForm() {
  const navigate = useNavigate();
  const { expenseGroupId, expenseId } = useParams();

  // Use currentData to ensure we get the latest data from the server
  const { currentData: expenseGroup } = useGetExpenseGroupQuery(expenseGroupId ?? skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const members = expenseGroup?.members ?? [];
  const [updateExpense, updateExpenseStatus] = useUpdateExpenseMutation();

  if (!expenseGroupId || !expenseId) {
    return <Navigate to="/" replace />;
  }

  if (!expenseGroup) {
    return (
      <ViewContainer>
        <LoadingIndicator />
      </ViewContainer>
    );
  }

  const expense = expenseGroup?.expenses.find((e) => e.id === expenseId);

  if (!expense) {
    return (
      <ViewContainer>
        <ViewTitle>Pyydettyä kulua ei löytynyt :(</ViewTitle>
        <ButtonLink to={`/expense-group/${expenseGroupId}`}>Palaa kuluryhmään</ButtonLink>
      </ViewContainer>
    );
  }

  if (updateExpenseStatus.isSuccess) {
    return <SuccessAnimation title="Kulu päivitetty!" />;
  }

  const onSaveExpense = async (expense: CreateExpenseRequest) => {
    if (updateExpenseStatus.isLoading) {
      return;
    }

    const result = await updateExpense({
      ...expense,
      expenseGroupId: expenseGroupId,
      expenseId: expenseId,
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
      <Breadcrumbs expenseGroup={expenseGroup} expense={expense} />
      {updateExpenseStatus.isLoading && <LoadingIndicator />}
      <MutationError error={updateExpenseStatus.error} />
      <ExpenseEditor
        hidden={updateExpenseStatus.isLoading}
        initialExpense={expense}
        expenseGroup={expenseGroup}
        members={members}
        onSaveExpense={onSaveExpense}
      />
    </ViewContainer>
  );
}
