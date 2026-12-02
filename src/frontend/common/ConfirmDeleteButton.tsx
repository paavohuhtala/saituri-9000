import React from "react";
import { IconTrash } from "@tabler/icons-react";
import { DangerButton, SecondaryButton } from "./Button";
import { InlineForm } from "./layout";

interface Props {
  /** The button's text, e.g. "Poista kulu" */
  label: string;
  /** The question asked before deleting, e.g. "Poistetaanko kulu?" */
  question: string;
  onDelete: () => void;
  disabled?: boolean;
}

/** A delete button that asks for confirmation inline, so that a stray click doesn't delete anything */
export function ConfirmDeleteButton({ label, question, onDelete, disabled }: Props) {
  const [confirming, setConfirming] = React.useState(false);

  if (!confirming) {
    return (
      <DangerButton type="button" onClick={() => setConfirming(true)} disabled={disabled}>
        <IconTrash size={16} />
        {label}
      </DangerButton>
    );
  }

  return (
    <InlineForm role="group" aria-label={question}>
      <span>{question}</span>
      <DangerButton
        type="button"
        disabled={disabled}
        onClick={() => {
          setConfirming(false);
          onDelete();
        }}
      >
        <IconTrash size={16} />
        Poista
      </DangerButton>
      <SecondaryButton type="button" onClick={() => setConfirming(false)}>
        Peruuta
      </SecondaryButton>
    </InlineForm>
  );
}
