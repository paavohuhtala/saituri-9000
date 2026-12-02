import React from "react";
import { styled } from "styled-components";
import { IconAlertTriangle } from "@tabler/icons-react";
import { red } from "../theme";

const ErrorMessage = styled.p`
  display: flex;
  align-items: center;
  gap: 8px;
  color: ${red.x400};
  font-weight: 500;
`;

function describeStatus(error: unknown): string | undefined {
  if (error && typeof error === "object" && "status" in error) {
    const { status } = error;
    if (typeof status === "number") {
      return `virhe ${status}`;
    }
    // The API's error responses are plain text, which fetchBaseQuery reports as a parsing error
    if (status === "PARSING_ERROR" && "originalStatus" in error && typeof error.originalStatus === "number") {
      return `virhe ${error.originalStatus}`;
    }
    if (status === "FETCH_ERROR") {
      return "palvelimeen ei saatu yhteyttä";
    }
  }
  return undefined;
}

interface Props {
  /** The `error` of a mutation's status; nothing is shown when it's undefined */
  error: unknown;
  /** What failed, e.g. "Tallennus" */
  action?: string;
}

/** Tells the user that a mutation failed, so that a failed save doesn't look like a successful one */
export function MutationError({ error, action = "Tallennus" }: Props) {
  if (!error) {
    return null;
  }

  const status = describeStatus(error);

  return (
    <ErrorMessage role="alert">
      <IconAlertTriangle size={20} aria-hidden />
      {action} epäonnistui{status ? ` (${status})` : ""}. Yritä uudelleen.
    </ErrorMessage>
  );
}
