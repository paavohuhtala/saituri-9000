import React from "react";
import { ViewContainer, ViewTitle } from "../common/layout";
import { Navigate, useNavigate, useParams } from "react-router";
import { useDeleteExpenseMutation, useGetExpenseGroupQuery, useUpdateExpenseMutation } from "../redux/saituriApi";
import { ExpenseEditor } from "./ExpenseEditor";
import { ButtonLink } from "../common/Button";
import { Breadcrumbs } from "../common/Breadcrumbs";
import type { CreateExpenseRequest } from "../../common/api";
import { SuccessAnimation } from "../common/Success";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { delayMs } from "../delay";
import { skipToken } from "@reduxjs/toolkit/query";
import { MutationError } from "../common/MutationError";
import { ConfirmDeleteButton } from "../common/ConfirmDeleteButton";

export function EditExpenseForm() {
  const navigate = useNavigate();
  const { expenseGroupId, expenseId } = useParams();

  // Use currentData to ensure we get the latest data from the server
  const { currentData: expenseGroup } = useGetExpenseGroupQuery(expenseGroupId ?? skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const members = expenseGroup?.members ?? [];
  const [updateExpense, updateExpenseStatus] = useUpdateExpenseMutation();
  const [deleteExpense, deleteExpenseStatus] = useDeleteExpenseMutation();
  const isSaving = updateExpenseStatus.isLoading || deleteExpenseStatus.isLoading;

  if (!expenseGroupId || !expenseId) {
    return <Navigate to="/" replace />;
  }

  // Checked before the expense group, which is refetched after saving, and which no longer has a deleted expense
  if (updateExpenseStatus.isSuccess) {
    return <SuccessAnimation title="Kulu päivitetty!" />;
  }

  if (deleteExpenseStatus.isSuccess) {
    return <SuccessAnimation title="Kulu poistettu!" />;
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

  const returnToGroup = () => {
    setTimeout(() => {
      navigate(`/expense-group/${expenseGroupId}`);
    }, delayMs(1000));
  };

  const onSaveExpense = async (expense: CreateExpenseRequest) => {
    if (isSaving) {
      return;
    }

    const result = await updateExpense({
      ...expense,
      expenseGroupId: expenseGroupId,
      expenseId: expenseId,
    });

    if (!result.error) {
      returnToGroup();
    }
  };

  const onDeleteExpense = async () => {
    if (isSaving) {
      return;
    }

    const result = await deleteExpense({ expenseGroupId, expenseId });

    if (!result.error) {
      returnToGroup();
    }
  };

  return (
    <ViewContainer>
      <Breadcrumbs expenseGroup={expenseGroup} expense={expense} />
      {isSaving && <LoadingIndicator />}
      <MutationError error={updateExpenseStatus.error} />
      <MutationError error={deleteExpenseStatus.error} action="Poistaminen" />
      <ExpenseEditor
        hidden={isSaving}
        initialExpense={expense}
        expenseGroup={expenseGroup}
        members={members}
        onSaveExpense={onSaveExpense}
      />
      {!isSaving && (
        <ConfirmDeleteButton label="Poista kulu" question="Poistetaanko kulu?" onDelete={onDeleteExpense} />
      )}
    </ViewContainer>
  );
}
