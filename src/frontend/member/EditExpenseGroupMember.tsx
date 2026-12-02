import React from "react";
import { ViewContainer, ViewTitle } from "../common/layout";
import { useGetAllMembersQuery } from "../redux/saituriApi";
import { Navigate, useNavigate, useParams } from "react-router";
import { MemberEditor } from "./MemberEditor";
import { Breadcrumbs } from "../common/Breadcrumbs";
import { useGetExpenseGroupQuery } from "../redux/saituriApi";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { delayMs } from "../delay";
import { skipToken } from "@reduxjs/toolkit/query";

export function EditExpenseGroupMember() {
  const navigate = useNavigate();
  const { memberId, expenseGroupId } = useParams();
  const { currentData: members } = useGetAllMembersQuery();
  const { data: expenseGroup } = useGetExpenseGroupQuery(expenseGroupId ?? skipToken);

  if (!memberId || !expenseGroupId) {
    return <Navigate to="/" replace />;
  }

  if (!members || !expenseGroup) {
    return (
      <ViewContainer>
        <LoadingIndicator />
      </ViewContainer>
    );
  }

  const member = members.find((m) => m.id === memberId);

  if (!member) {
    return (
      <ViewContainer>
        <ViewTitle>Jäsentä ei löytynyt :(</ViewTitle>
      </ViewContainer>
    );
  }

  const onSaved = () => {
    setTimeout(() => {
      navigate(`/expense-group/${expenseGroupId}`);
    }, delayMs(1000));
  };

  return (
    <ViewContainer>
      <Breadcrumbs member={member} expenseGroup={expenseGroup} />
      <MemberEditor initialMember={member} onSaved={onSaved} />
    </ViewContainer>
  );
}
