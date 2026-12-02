import React from "react";
import { ViewContainer, ViewTitle } from "../common/layout";
import { Members, MembersSkeleton } from "./Members";
import { useAddMemberMutation, useGetAllMembersQuery } from "../redux/saituriApi";
import { NewMember } from "./NewMember";
import { MutationError } from "../common/MutationError";

export function AllMembers() {
  const { data } = useGetAllMembersQuery();

  const [addMember, addMemberStatus] = useAddMemberMutation();

  return (
    <ViewContainer>
      <ViewTitle>Kaikki jäsenet</ViewTitle>
      {data ? (
        <>
          <Members members={data} />
          <NewMember onAddMember={(name) => addMember(name).unwrap()} />
          <MutationError error={addMemberStatus.error} action="Jäsenen lisääminen" />
        </>
      ) : (
        <MembersSkeleton />
      )}
    </ViewContainer>
  );
}
