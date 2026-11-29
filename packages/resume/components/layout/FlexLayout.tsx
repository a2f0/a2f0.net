import styled from "styled-components";

import { mobileMediaQuery } from "../../lib/breakpoints";

interface FlexLeftAlignProps {
  $scale: number;
}

export const FlexColumn = styled.div`
  flex: 1;
`;

export const FlexContainerCenterAlign = styled.div`
  display: flex;
  justify-content: center;
`;

export const FlexContainerColumnPageWidth = styled.div`
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
`;

export const FlexContainerLeftAlign = styled.div<FlexLeftAlignProps>`
  display: flex;
  justify-content: flex-start;

  ${(props) => mobileMediaQuery(props.$scale)} {
    padding-left: 5px;
  }
`;

export const FlexContainerRightAlign = styled.div`
  display: flex;
  justify-content: flex-end;
`;
