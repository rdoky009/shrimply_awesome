import { describe, expect, it } from 'vitest';
import { createRequestEpoch } from './requestEpoch';

describe('createRequestEpoch', () => {
  it('invalidates earlier tokens on bump', () => {
    const epoch = createRequestEpoch();
    const token = epoch.current();
    expect(epoch.isCurrent(token)).toBe(true);
    epoch.bump();
    expect(epoch.isCurrent(token)).toBe(false);
  });

  it('invalidates each intermediate token after consecutive bumps', () => {
    const epoch = createRequestEpoch();
    const first = epoch.current();
    epoch.bump();
    const second = epoch.current();
    epoch.bump();
    expect(epoch.isCurrent(first)).toBe(false);
    expect(epoch.isCurrent(second)).toBe(false);
    expect(epoch.isCurrent(epoch.current())).toBe(true);
  });
});
