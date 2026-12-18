export interface ActionGate {
  isPending(): boolean;
  hasActiveRequests(): boolean;
  tryBegin(background: boolean): boolean;
  end(background: boolean): void;
}

export function createActionGate(): ActionGate {
  let pending = false;
  let activeRequests = 0;
  return {
    isPending: () => pending,
    hasActiveRequests: () => activeRequests > 0,
    tryBegin(background: boolean): boolean {
      if (!background) {
        if (pending) return false;
        pending = true;
      }
      activeRequests += 1;
      return true;
    },
    end(background: boolean): void {
      if (activeRequests > 0) activeRequests -= 1;
      if (!background) pending = false;
    },
  };
}
