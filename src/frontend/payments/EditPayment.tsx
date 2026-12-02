import React from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { skipToken } from "@reduxjs/toolkit/query";
import { IconCheck } from "@tabler/icons-react";
import { useDeletePaymentMutation, useGetExpenseGroupQuery, useUpdatePaymentMutation } from "../redux/saituriApi";
import { Form, FormField, FormLabel, InlineForm, ViewContainer, ViewTitle } from "../common/layout";
import { InputField, Select } from "../common/inputs";
import { Button, ButtonLink, SecondaryButtonLink } from "../common/Button";
import { Breadcrumbs } from "../common/Breadcrumbs";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { SuccessAnimation } from "../common/Success";
import { MutationError } from "../common/MutationError";
import { ConfirmDeleteButton } from "../common/ConfirmDeleteButton";
import { centsToFloatEur, floatEurToInputValue, parseDecimalInput } from "../../common/money";
import type { Member } from "../../common/domain";
import type { PaymentWithDetails } from "../../common/api";
import { delayMs } from "../delay";

interface PaymentEditorProps {
  payment: PaymentWithDetails;
  members: Member[];
  onSave: (payment: { payerId: string; payeeId: string; amount: number }) => void;
  cancelTo: string;
  hidden?: boolean;
}

function PaymentEditor({ payment, members, onSave, cancelTo, hidden }: PaymentEditorProps) {
  const [payerId, setPayerId] = React.useState(payment.payerId);
  const [payeeId, setPayeeId] = React.useState(payment.payeeId);
  const [amountInput, setAmountInput] = React.useState(() => floatEurToInputValue(centsToFloatEur(payment.amount)));
  const amount = parseDecimalInput(amountInput);

  const isFormValid = amount !== null && amount > 0 && payerId !== payeeId;

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isFormValid || amount === null) {
      return;
    }

    onSave({ payerId, payeeId, amount: Math.round(amount * 100) });
  };

  return (
    <Form onSubmit={onSubmit} hidden={hidden}>
      <FormField>
        <FormLabel>
          Maksaja
          <Select value={payerId} onChange={(event) => setPayerId(event.target.value)}>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </FormLabel>
      </FormField>
      <FormField>
        <FormLabel>
          Saaja
          <Select value={payeeId} onChange={(event) => setPayeeId(event.target.value)}>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </FormLabel>
        {payerId === payeeId && <p>Maksaja ja saaja eivät voi olla sama henkilö.</p>}
      </FormField>
      <FormField>
        <FormLabel>
          Summa €
          <InputField
            inputMode="decimal"
            placeholder="esim. 6,66"
            value={amountInput}
            onChange={(event) => setAmountInput(event.target.value)}
            onBlur={() => setAmountInput(floatEurToInputValue(amount))}
          />
        </FormLabel>
      </FormField>
      <InlineForm>
        <Button type="submit" disabled={!isFormValid}>
          <IconCheck />
          Tallenna maksu
        </Button>
        <SecondaryButtonLink to={cancelTo}>Peruuta</SecondaryButtonLink>
      </InlineForm>
    </Form>
  );
}

export function EditPayment() {
  const navigate = useNavigate();
  const { expenseGroupId, paymentId } = useParams();

  const { currentData: expenseGroup } = useGetExpenseGroupQuery(expenseGroupId ?? skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const [updatePayment, updatePaymentStatus] = useUpdatePaymentMutation();
  const [deletePayment, deletePaymentStatus] = useDeletePaymentMutation();
  const isSaving = updatePaymentStatus.isLoading || deletePaymentStatus.isLoading;

  if (!expenseGroupId || !paymentId) {
    return <Navigate to="/" replace />;
  }

  // Checked before the expense group, which is refetched after saving, and which no longer has a deleted payment
  if (updatePaymentStatus.isSuccess) {
    return <SuccessAnimation title="Maksu päivitetty!" />;
  }

  if (deletePaymentStatus.isSuccess) {
    return <SuccessAnimation title="Maksu poistettu!" />;
  }

  if (!expenseGroup) {
    return (
      <ViewContainer>
        <LoadingIndicator />
      </ViewContainer>
    );
  }

  const groupUrl = `/expense-group/${expenseGroupId}`;
  const payment = expenseGroup.payments.find((p) => p.id === paymentId);

  if (!payment) {
    return (
      <ViewContainer>
        <ViewTitle>Pyydettyä maksua ei löytynyt :(</ViewTitle>
        <ButtonLink to={groupUrl}>Palaa kuluryhmään</ButtonLink>
      </ViewContainer>
    );
  }

  const returnToGroup = () => {
    setTimeout(() => {
      navigate(groupUrl);
    }, delayMs(1000));
  };

  const onSave = async (changes: { payerId: string; payeeId: string; amount: number }) => {
    if (isSaving) {
      return;
    }

    const result = await updatePayment({ ...changes, expenseGroupId, paymentId });
    if (!result.error) {
      returnToGroup();
    }
  };

  const onDelete = async () => {
    if (isSaving) {
      return;
    }

    const result = await deletePayment({ expenseGroupId, paymentId });
    if (!result.error) {
      returnToGroup();
    }
  };

  return (
    <ViewContainer>
      <Breadcrumbs expenseGroup={expenseGroup} />
      {isSaving && <LoadingIndicator />}
      <MutationError error={updatePaymentStatus.error} />
      <MutationError error={deletePaymentStatus.error} action="Poistaminen" />
      <PaymentEditor
        payment={payment}
        members={expenseGroup.members}
        onSave={onSave}
        cancelTo={groupUrl}
        hidden={isSaving}
      />
      {!isSaving && <ConfirmDeleteButton label="Poista maksu" question="Poistetaanko maksu?" onDelete={onDelete} />}
    </ViewContainer>
  );
}
