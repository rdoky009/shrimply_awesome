export interface ActionGate {
  isPending(): boolean;
  tryBegin(background: boolean): boolean;
  end(background: boolean): void;
}

export function createActionGate(): ActionGate {
  let pending = false;
  return {
    isPending: () => pending,
    tryBegin(background: boolean): boolean {
      if (background) return true;
      if (pending) return false;
      pending = true;
      return true;
    },
    end(background: boolean): void {
      if (!background) pending = false;
    },
  };
}
