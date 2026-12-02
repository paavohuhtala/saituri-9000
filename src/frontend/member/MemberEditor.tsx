import React from "react";
import { Form, FormField, FormLabel, ViewContainer, ViewTitle } from "../common/layout";
import type { Member } from "../../common/domain";
import { InputField } from "../common/inputs";
import { styled } from "styled-components";
import { useUpdateMemberMutation } from "../redux/saituriApi";
import { Button } from "../common/Button";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { MutationError } from "../common/MutationError";

const FieldInfo = styled.p`
  line-height: 1.5;
`;

const NameField = styled(InputField)`
  width: 45ch;
  max-width: 100%;
`;

interface Props {
  initialMember: Member;
  onSaved: () => void;
}

export function MemberEditor({ initialMember, onSaved }: Props) {
  const [name, setName] = React.useState<string>(initialMember.name);
  const [phone, setPhone] = React.useState<string>(initialMember.phone ?? "");
  const [email, setEmail] = React.useState<string>(initialMember.email ?? "");

  const [updateMember, updateMemberStatus] = useUpdateMemberMutation();

  const isFormValid = name.trim().length > 0;

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isFormValid) {
      return;
    }

    const result = await updateMember({
      id: initialMember.id,
      name,
      phone,
      email,
    });

    if (!result.error) {
      onSaved();
    }
  };

  if (updateMemberStatus.isSuccess) {
    return (
      <ViewContainer>
        <ViewTitle>Jäsen tallennettu!</ViewTitle>
      </ViewContainer>
    );
  }

  return (
    <>
      {updateMemberStatus.isLoading && <LoadingIndicator />}
      <MutationError error={updateMemberStatus.error} />
      {/* Hidden rather than unmounted while saving, so that the input survives a failed save */}
      <Form hidden={updateMemberStatus.isLoading} onSubmit={onSubmit} data-testid="member-editor">
        <FormField>
          <FormLabel>
            Nimi
            <NameField
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="esim. Jorma"
              maxLength={48}
            />
          </FormLabel>
        </FormField>

        <FormField>
          <FormLabel>
            Puhelinnumero
            <InputField
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="esim. +358 123456789"
            />
          </FormLabel>
          <FieldInfo>Syötä puhelinnumero kansainvälisessä muodossa.</FieldInfo>
        </FormField>

        <FormField>
          <FormLabel>
            Sähköposti
            <InputField
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="esim. foo@example.com"
            />
          </FormLabel>
        </FormField>

        <Button type="submit" disabled={!isFormValid}>
          Tallenna
        </Button>
      </Form>
    </>
  );
}
