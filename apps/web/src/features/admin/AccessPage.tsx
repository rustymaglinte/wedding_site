import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addMemberSchema, type AddMemberInput } from '@wedding/shared';
import { Button, Field, FormAlert, Select, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { formatLongDate } from '../../lib/dates';
import { useAddMember, useMembers, useRemoveMember } from './api';
import { Badge, Card, ConfirmButton, EmptyState } from './ui';
import { useWeddingContext } from './wedding-context';

/** Who from the couple's side can sign in to see this wedding's replies. */
export function AccessPage() {
  const { wedding } = useWeddingContext();
  const members = useMembers(wedding.id);
  const add = useAddMember(wedding.id);
  const remove = useRemoveMember(wedding.id);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddMemberInput>({
    resolver: zodResolver(addMemberSchema),
    defaultValues: { email: '', name: '', role: 'OWNER' },
  });

  const onSubmit = handleSubmit((v) => add.mutate(v, { onSuccess: () => reset() }));

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section>
        <h2 className="mb-4 text-lg font-semibold">People with access</h2>
        {members.isPending ? (
          <p className="text-muted">Loading…</p>
        ) : members.error ? (
          <FormAlert>{members.error.message}</FormAlert>
        ) : members.data.length === 0 ? (
          <EmptyState title="Only your team has access">
            Add the couple so they can sign in and follow their replies.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-frame rounded-2xl border border-frame bg-surface">
            {members.data.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.user.name ?? m.user.email}</p>
                  {m.user.name && <p className="text-sm text-muted">{m.user.email}</p>}
                  <p className="mt-1 text-xs text-muted">
                    {m.user.lastSignInAt
                      ? `Last signed in ${formatLongDate(m.user.lastSignInAt, wedding.timezone)}`
                      : 'Hasn’t signed in yet'}
                  </p>
                </div>
                <Badge tone={m.role === 'OWNER' ? 'blue' : 'neutral'}>
                  {m.role === 'OWNER' ? 'Owner' : 'Viewer'}
                </Badge>
                <ConfirmButton
                  label={
                    <>
                      Remove<span className="sr-only"> {m.user.email}</span>
                    </>
                  }
                  className="text-sm font-semibold text-danger underline-offset-4 hover:underline"
                  title={`Remove ${m.user.email}?`}
                  message="They’ll no longer be able to see this wedding. Their account isn’t deleted."
                  confirmLabel="Remove access"
                  onConfirm={() => remove.mutateAsync(m.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card className="h-fit">
        <h2 className="text-lg font-semibold">Give access</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          They sign in at <strong>{window.location.host}/login</strong> with this email. No
          password; we email them a link. Their RSVP dashboard is coming in the next phase.
        </p>
        <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
          {add.error && (
            <FormAlert>
              {add.error instanceof ApiError ? add.error.message : 'Could not add'}
            </FormAlert>
          )}
          <Field label="Email" error={errors.email?.message}>
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                type="email"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                {...register('email')}
              />
            )}
          </Field>
          <Field label="Name (optional)">
            {({ id }) => <TextInput id={id} {...register('name')} />}
          </Field>
          <Field label="Access" hint="Owners will be able to manage guests; viewers can only look.">
            {({ id, describedBy }) => (
              <Select id={id} aria-describedby={describedBy} {...register('role')}>
                <option value="OWNER">Owner (the couple)</option>
                <option value="VIEWER">Viewer (e.g. parents)</option>
              </Select>
            )}
          </Field>
          <Button type="submit" variant="solid" className="w-full" disabled={add.isPending}>
            {add.isPending ? 'Adding…' : 'Give access'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
