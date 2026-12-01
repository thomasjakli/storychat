import { ApiError } from '../../shared/errors.ts';

export function createApi(onUnauthorized: () => void, fetcher: typeof fetch = fetch) {
  let epoch = 0;
  return {
    invalidate() {
      epoch++;
    },
    async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
      const current = epoch;
      let response: Response;
      try {
        response = await fetcher(path, {
          method,
          credentials: 'same-origin',
          cache: 'no-store',
          ...(body === undefined
            ? {}
            : body instanceof Blob
              ? { body, headers: { 'Content-Type': body.type || 'application/octet-stream' } }
              : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
        });
      } catch {
        throw new Error('Connection lost. Your draft is safe. Reconnect before trying again.');
      }
      if (current !== epoch)
        throw new ApiError(
          'stale_session',
          0,
          'The notebook was locked. Open it again to continue.',
        );
      let value: unknown;
      try {
        value = await response.json();
      } catch {
        throw new Error(
          'The server returned an unexpected response. Refresh once your connection is back.',
        );
      }
      if (current !== epoch)
        throw new ApiError(
          'stale_session',
          0,
          'The notebook was locked. Open it again to continue.',
        );
      if (!response.ok) {
        if (response.status === 401 && path !== '/api/login') onUnauthorized();
        const code =
          value &&
          typeof value === 'object' &&
          'error' in value &&
          value.error &&
          typeof value.error === 'object' &&
          'code' in value.error &&
          typeof value.error.code === 'string'
            ? value.error.code
            : 'unknown';
        throw new ApiError(code, response.status);
      }
      return value as T;
    },
  };
}
