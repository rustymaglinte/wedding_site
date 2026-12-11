import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button, Field, FormAlert, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import {
  homeFor,
  safeNext,
  signInErrorMessage,
  signInWithEmail,
  signInWithGoogle,
  useAuthProviders,
  useMe,
} from '../../lib/auth';
import { LoadingPage } from '../../pages/StatusPages';
import { AuthShell } from './AuthShell';

export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const providers = useAuthProviders();
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(signInErrorMessage(params.get('error')));

  const next = safeNext(params.get('next'));
  if (me.isPending) return <LoadingPage />;
  if (me.data) return <Navigate to={next ?? homeFor(me.data)} replace />;

  const callbackUrl = next ?? '/admin';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await signInWithEmail(email.trim(), callbackUrl);
      navigate(`/login/check-email?email=${encodeURIComponent(email.trim())}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.');
      setPending(false);
    }
  }

  async function onGoogle() {
    setError(null);
    try {
      window.location.assign(await signInWithGoogle(callbackUrl));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Google sign-in failed.');
    }
  }

  return (
    <AuthShell title="Sign in">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <FormAlert>{error}</FormAlert>}
        <Field label="Email address" hint="We’ll email you a link to sign in. No password needed.">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" disabled={pending || !email.trim()}>
          {pending ? 'Sending link…' : 'Email me a sign-in link'}
        </Button>
      </form>

      {providers.data?.google && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted">
            <span className="h-px flex-1 bg-frame" /> or <span className="h-px flex-1 bg-frame" />
          </div>
          <button
            type="button"
            onClick={() => void onGoogle()}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl border border-rule/60 font-semibold transition-colors hover:bg-ivory"
          >
            <GoogleIcon /> Continue with Google
          </button>
        </>
      )}

      {import.meta.env.DEV && (
        <p className="mt-8 rounded-lg bg-ivory px-4 py-3 text-xs leading-relaxed text-muted">
          <strong>Development:</strong> no email is sent. The sign-in link is printed in the
          terminal running <code>npm run dev</code>.
        </p>
      )}
    </AuthShell>
  );
}

export function CheckEmailPage() {
  const [params] = useSearchParams();
  const email = params.get('email');
  return (
    <AuthShell title="Check your email">
      <p className="leading-relaxed text-muted">
        If {email ? <strong className="text-ink">{email}</strong> : 'that address'} has an account,
        we’ve sent it a sign-in link. The link works once and expires in 24 hours.
      </p>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        Nothing arrived after a few minutes? Check your spam folder, or ask your planner to confirm
        the address they added for you.
      </p>
      <a href="/login" className="mt-8 inline-block text-sm underline underline-offset-4">
        Use a different email
      </a>
    </AuthShell>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
