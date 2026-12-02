import { isRecord } from './contracts.ts';
import type { Fetcher } from './contracts.ts';
export class ProviderError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}
export async function checkedFetch(fetcher: Fetcher, url: string, options: RequestInit = {}) {
  let response;
  try {
    response = await fetcher(url, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(30000),
      redirect: 'error',
    });
  } catch {
    throw new ProviderError(
      'network_error',
      'Request failed or timed out; no automatic retry was made.',
    );
  }
  if (!response.ok) {
    let code = 'http_' + response.status;
    try {
      const body: unknown = await response.json();
      const error = isRecord(body) ? body.error : undefined;
      const candidate = isRecord(error) ? error.code : error;
      if (typeof candidate === 'string' && /^[a-z_]{1,100}$/.test(candidate)) code = candidate;
    } catch {
      /* Response bodies are untrusted; retain the safe HTTP status code. */
    }
    throw new ProviderError(
      code,
      'Provider rejected the request. Check sign-in, selected account, and ChatGPT usage settings.',
    );
  }
  return response;
}
