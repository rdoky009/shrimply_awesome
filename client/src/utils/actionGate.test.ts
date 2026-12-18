import { describe, expect, it } from 'vitest';
import { createActionGate } from './actionGate';

describe('createActionGate', () => {
  it('blocks a second foreground action while one is pending', () => {
    const gate = createActionGate();
    expect(gate.tryBegin(false)).toBe(true);
    expect(gate.isPending()).toBe(true);
    expect(gate.tryBegin(false)).toBe(false);
    gate.end(false);
    expect(gate.isPending()).toBe(false);
    expect(gate.tryBegin(false)).toBe(true);
  });

  it('allows background actions while foreground pending without clearing lock on background end', () => {
    const gate = createActionGate();
    expect(gate.tryBegin(false)).toBe(true);
    expect(gate.tryBegin(true)).toBe(true);
    gate.end(true);
    expect(gate.isPending()).toBe(true);
    expect(gate.tryBegin(false)).toBe(false);
  });

  it('background begin/end never sets pending state', () => {
    const gate = createActionGate();
    expect(gate.tryBegin(true)).toBe(true);
    expect(gate.isPending()).toBe(false);
    gate.end(true);
    expect(gate.isPending()).toBe(false);
  });

  it('tracks any active request so polling can skip while actions run', () => {
    const gate = createActionGate();
    expect(gate.hasActiveRequests()).toBe(false);
    expect(gate.tryBegin(false)).toBe(true);
    expect(gate.hasActiveRequests()).toBe(true);
    expect(gate.tryBegin(true)).toBe(true);
    expect(gate.hasActiveRequests()).toBe(true);
    gate.end(true);
    expect(gate.hasActiveRequests()).toBe(true);
    gate.end(false);
    expect(gate.hasActiveRequests()).toBe(false);
    expect(gate.isPending()).toBe(false);
  });
});
