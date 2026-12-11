import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { verifyInvitationSchema, type VerifyInvitationInput } from '@wedding/shared';
import { Button, Field, FormAlert, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { useVerifyCode } from './api';
import { formatCodeInput } from './code-format';

interface CodeFormProps {
  slug: string;
  initialCode?: string;
  /** Error from an automatic invite-link verification, shown on first render. */
  initialError?: string;
}

export function CodeForm({ slug, initialCode = '', initialError }: CodeFormProps) {
  const verify = useVerifyCode(slug);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<VerifyInvitationInput>({
    resolver: zodResolver(verifyInvitationSchema),
    defaultValues: { code: formatCodeInput(initialCode) },
  });

  const onSubmit = handleSubmit(({ code }) => verify.mutate(code));
  const serverError =
    verify.error instanceof ApiError
      ? verify.error.message
      : verify.error
        ? 'Something went wrong'
        : initialError;
  const field = register('code');

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-md space-y-6">
      <p className="text-center leading-relaxed text-muted">
        Please enter the code printed on your invitation to see your RSVP.
      </p>
      {serverError && !verify.isPending && <FormAlert>{serverError}</FormAlert>}
      <Field label="Invitation code" error={errors.code?.message} hint="It looks like ABCD-2345.">
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            placeholder="ABCD-2345"
            className="text-center font-mono text-xl tracking-[0.3em]"
            {...field}
            onChange={(e) => {
              setValue('code', formatCodeInput(e.target.value));
            }}
          />
        )}
      </Field>
      <div className="text-center">
        <Button type="submit" disabled={verify.isPending}>
          {verify.isPending ? 'Finding your invitation…' : 'Find my invitation'}
        </Button>
      </div>
    </form>
  );
}
