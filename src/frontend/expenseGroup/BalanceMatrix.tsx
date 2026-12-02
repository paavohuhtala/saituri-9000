import { styled } from "styled-components";
import type { Member } from "../../common/domain";
import type { BalanceMatrix as BalanceMatrixData } from "../../common/share";
import React from "react";
import { MoneyCell, Table } from "../common/Table";
import { centsToEurPrice } from "../../common/money";

interface Props {
  members: Member[];
  /** `matrix[a][b]` is what `b` pays `a` */
  matrix: BalanceMatrixData;
  showNegative: boolean;
}

const BalanceMatrixTable = styled(Table)<{ $memberCount: number }>`
  grid-template-columns: max-content repeat(${(props) => props.$memberCount}, minmax(max-content, 1fr));

  td {
    height: 100%;
  }

  th {
    display: flex;
    gap: 4px;

    p {
      max-width: 100px;
      text-overflow: ellipsis;
      display: inline-block;
      white-space: nowrap;
      overflow: hidden;
    }
  }
`;

export function BalanceMatrix({ members, matrix, showNegative }: Props) {
  return (
    <BalanceMatrixTable $memberCount={members.length}>
      <thead>
        <tr>
          <th />
          {members.map((member) => (
            <th key={member.id}>
              <p>{member.name}</p> saa
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {members.map((member) => (
          <tr key={member.id}>
            <th>
              <p>{member.name}</p> maksaa
            </th>
            {members.map((otherMember) => {
              const isSelf = member.id === otherMember.id;
              const balance = matrix[otherMember.id]?.[member.id] ?? 0;

              if (isSelf || Number.isNaN(balance) || (showNegative ? balance === 0 : balance <= 0)) {
                return <MoneyCell key={otherMember.id}>-</MoneyCell>;
              }

              return <MoneyCell key={otherMember.id}>{centsToEurPrice(balance)}</MoneyCell>;
            })}
          </tr>
        ))}
      </tbody>
    </BalanceMatrixTable>
  );
}
