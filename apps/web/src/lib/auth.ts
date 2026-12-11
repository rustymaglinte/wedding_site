import { useQuery } from '@tanstack/react-query';
import type { MeDto } from '@wedding/shared';
import { ApiError, api } from './api';

export const meKey = ['me'] as const;

/** The signed-in user (with their weddings), or null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async ({ signal }) => {
      try {
        return await api<MeDto>('/api/admin/me', { signal });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export const isStaffRole = (role: MeDto['role']) => role === 'ADMIN' || role === 'STAFF';

/** Home for a signed-in user: the admin for staff, the dashboard for couples. */
export const homeFor = (me: MeDto) => (isStaffRole(me.role) ? '/admin' : '/dashboard');

/** Only allow same-site relative paths as post-login destinations. */
export function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

/**
 * Posts to an Auth.js endpoint the way its own client does: with the CSRF token
 * and `X-Auth-Return-Redirect`, so it answers with JSON `{ url }` instead of a redirect.
 */
async function authPost(path: string, fields: Record<string, string>): Promise<string> {
  const csrf = await fetch('/auth/csrf', { credentials: 'same-origin' });
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Auth-Return-Redirect': '1',
    },
    body: new URLSearchParams({ ...fields, csrfToken }),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !data.url) {
    throw new ApiError(response.status, data.error ?? 'Sign-in failed. Please try again.');
  }
  return data.url;
}

export async function signInWithEmail(email: string, callbackUrl: string): Promise<void> {
  await authPost('/auth/signin/nodemailer', { email, callbackUrl });
}

/** Starts Google sign-in; resolves to the Google consent URL to navigate to. */
export function signInWithGoogle(callbackUrl: string): Promise<string> {
  return authPost('/auth/signin/google', { callbackUrl });
}

export async function signOut(): Promise<void> {
  await authPost('/auth/signout', {});
}

export function useAuthProviders() {
  return useQuery({
    queryKey: ['auth-providers'],
    queryFn: () => api<Record<string, { id: string; name: string }>>('/auth/providers'),
    staleTime: Infinity,
  });
}

const SIGN_IN_ERRORS: Record<string, string> = {
  Verification: 'That sign-in link has expired or was already used. Please request a new one.',
  AccessDenied: 'That account doesn’t have access. Please use the email address we have on file.',
  OAuthAccountNotLinked: 'Please sign in with the email address we have on file.',
};

export const signInErrorMessage = (code: string | null) =>
  code ? (SIGN_IN_ERRORS[code] ?? 'Something went wrong signing you in. Please try again.') : null;
