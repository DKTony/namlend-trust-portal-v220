import { act, render, screen } from '@testing-library/react';
import { ConvexProvider, type ConvexReactClient } from 'convex/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/integrations/convex/api';
import { useQueryResult } from './useQueryResult';

const captureException = vi.fn();
vi.mock('@/utils/sentry', () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}));

// Convex's own hooks run for real; only the connection to the server is replaced.
let answer: unknown;
let subscriptions = 0;
const listeners = new Set<() => void>();
const client = {
  watchQuery: () => ({
    onUpdate: (listener: () => void) => {
      subscriptions += 1;
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    localQueryResult: () => {
      if (answer instanceof Error) throw answer;
      return answer;
    },
    journal: () => undefined,
  }),
} as unknown as ConvexReactClient;

const push = (next: unknown) =>
  act(() => {
    answer = next;
    listeners.forEach((listener) => listener());
  });

function Probe() {
  const { data, error, retry } = useQueryResult(api.loans.getMyLoans, {});
  return (
    <button onClick={retry}>{error ? 'failed' : data === undefined ? 'loading' : 'loaded'}</button>
  );
}
const renderProbe = () =>
  render(
    <ConvexProvider client={client}>
      <Probe />
    </ConvexProvider>
  );
const state = () => screen.getByRole('button').textContent;

describe('useQueryResult', () => {
  beforeEach(() => {
    answer = undefined;
    subscriptions = 0;
    listeners.clear();
    captureException.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns a failed query as a value instead of throwing it at the page', () => {
    renderProbe();
    expect(state()).toBe('loading');
    push(new Error('Server Error'));
    expect(state()).toBe('failed');
    push([]);
    expect(state()).toBe('loaded');
  });

  it('reports each failure once, with the query that failed', () => {
    renderProbe();
    const failure = new Error('Server Error');
    push(failure);
    push(failure);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(failure, { query: 'loans:getMyLoans' });
  });

  it('asks the server again on retry', () => {
    renderProbe();
    push(new Error('Server Error'));
    const before = subscriptions;
    act(() => screen.getByRole('button').click());
    expect(subscriptions).toBe(before + 1);
    expect(listeners.size).toBe(1);
    push([]);
    expect(state()).toBe('loaded');
  });
});
