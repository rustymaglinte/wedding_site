import type { ApiErrorBody } from '@wedding/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: ApiErrorBody['details'] = undefined,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/** Fetches JSON from the API, throwing ApiError with the server's message on failure. */
export async function api<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}) {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(
      0,
      'We couldn’t reach the server. Please check your connection and try again.',
    );
  }

  if (response.status === 204) return undefined as T;

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data as Partial<ApiErrorBody> | null;
    throw new ApiError(
      response.status,
      error?.error ?? 'Something went wrong. Please try again.',
      error?.details,
    );
  }
  return data as T;
}
