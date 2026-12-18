export interface RequestEpoch {
  current(): number;
  bump(): number;
  isCurrent(token: number): boolean;
}

export function createRequestEpoch(): RequestEpoch {
  let epoch = 0;
  return {
    current: () => epoch,
    bump: () => {
      epoch += 1;
      return epoch;
    },
    isCurrent: (token: number) => token === epoch,
  };
}
