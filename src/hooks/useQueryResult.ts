import { handleComponentError } from '@/utils/errorHandler';
import { captureException } from '@/utils/sentry';
import { useQueries } from 'convex/react';
import {
  getFunctionName,
  type FunctionArgs,
  type FunctionReference,
  type FunctionReturnType,
} from 'convex/server';
import { useCallback, useEffect, useMemo, useState } from 'react';

export interface QueryResult<T> {
  /** `undefined` while loading, and when the query failed: check `error` before saying "none". */
  data: T | undefined;
  error: Error | undefined;
  /** Drops the subscription and asks the server again. */
  retry: () => void;
}

/**
 * Like Convex's `useQuery`, but a failed query comes back as `error` instead of being thrown.
 *
 * `useQuery` throws while rendering, so one failed query replaces everything up to the nearest
 * error boundary. A page that reads several can use this to keep the parts that did load.
 */
export function useQueryResult<Query extends FunctionReference<'query'>>(
  query: Query,
  args: FunctionArgs<Query>
): QueryResult<FunctionReturnType<Query>> {
  const name = getFunctionName(query);
  const argsKey = JSON.stringify(args);
  const [resubscribing, setResubscribing] = useState(false);

  const request = useMemo(
    () => (resubscribing ? {} : { result: { query, args } }),
    // `query` and `args` are new objects on every render; their name and contents are not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, argsKey, resubscribing]
  );
  const { result } = useQueries(request as Parameters<typeof useQueries>[0]);
  const error = result instanceof Error ? result : undefined;

  useEffect(() => {
    if (resubscribing) setResubscribing(false);
  }, [resubscribing]);

  useEffect(() => {
    if (!error) return;
    captureException(error, { query: name });
    handleComponentError(`useQueryResult(${name})`, error, {});
  }, [error, name]);

  return {
    data: error ? undefined : result,
    error,
    retry: useCallback(() => setResubscribing(true), []),
  };
}
