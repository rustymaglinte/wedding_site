import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { INVITE_CODE_PATTERN, type AdminInvitationDto } from '@wedding/shared';
import { Button, Field, FieldError, FormAlert, TextInput } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { formatCodeInput } from '../../rsvp/code-format';
import { useCreateInvitation, useUpdateInvitation } from '../api';

const formSchema = z.object({
  householdName: z.string().trim().min(1, 'Enter a household name').max(120),
  guests: z
    // `guestId` (not `id`): useFieldArray reserves `id` for its own row keys.
    .array(
      z.object({
        guestId: z.string().optional(),
        name: z.string().trim().min(1, 'Enter a name').max(120),
      }),
    )
    .min(1, 'Add at least one guest')
    .max(20),
  allowPlusOne: z.boolean(),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
  code: z.union([
    z.literal(''),
    z.string().regex(INVITE_CODE_PATTERN, 'Use the format ABCD-2345 (no 0, O, 1, I or L)'),
  ]),
});
type FormValues = z.infer<typeof formSchema>;

interface Props {
  weddingId: string;
  /** Edit this invitation; create a new one when omitted. */
  invitation?: AdminInvitationDto;
  onDone: () => void;
}

export function InvitationForm({ weddingId, invitation, onDone }: Props) {
  const create = useCreateInvitation(weddingId);
  const update = useUpdateInvitation(weddingId);
  const mutation = invitation ? update : create;

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: invitation
      ? {
          householdName: invitation.householdName,
          guests: invitation.guests
            .filter((g) => !g.isPlusOne)
            .map((g) => ({ guestId: g.id, name: g.name })),
          allowPlusOne: invitation.allowPlusOne,
          email: invitation.email ?? '',
          code: '',
        }
      : { householdName: '', guests: [{ name: '' }], allowPlusOne: false, email: '', code: '' },
  });
  const guests = useFieldArray({ control, name: 'guests' });
  const plusOne = invitation?.guests.find((g) => g.isPlusOne);
  const someoneReplied = Boolean(invitation?.guests.some((g) => !g.isPlusOne && g.rsvp));

  const onSubmit = handleSubmit((v) => {
    if (invitation) {
      update.mutate(
        {
          id: invitation.id,
          householdName: v.householdName,
          allowPlusOne: v.allowPlusOne,
          email: v.email,
          guests: v.guests.map((g) => ({ id: g.guestId, name: g.name })),
        },
        { onSuccess: onDone },
      );
    } else {
      create.mutate(
        {
          householdName: v.householdName,
          allowPlusOne: v.allowPlusOne,
          email: v.email,
          guests: v.guests.map((g) => g.name),
          code: v.code || undefined,
        },
        { onSuccess: onDone },
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {mutation.error && (
        <FormAlert>
          {mutation.error instanceof ApiError ? mutation.error.message : 'Could not save'}
        </FormAlert>
      )}

      <Field
        label="Household name"
        error={errors.householdName?.message}
        hint="Shown to guests: “Welcome, The Reyes Family”."
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            placeholder="The Reyes Family"
            {...register('householdName')}
          />
        )}
      </Field>

      <fieldset>
        <legend className="mb-2 font-display text-sm tracking-wide">
          Guests on this invitation
        </legend>
        <ul className="space-y-2">
          {guests.fields.map((field, i) => (
            <li key={field.id} className="flex items-start gap-2">
              <div className="flex-1">
                <TextInput
                  aria-label={`Guest ${i + 1} name`}
                  aria-invalid={Boolean(errors.guests?.[i]?.name)}
                  placeholder="Full name"
                  {...register(`guests.${i}.name`)}
                />
                {errors.guests?.[i]?.name && (
                  <FieldError>{errors.guests[i].name.message}</FieldError>
                )}
              </div>
              <button
                type="button"
                onClick={() => guests.remove(i)}
                disabled={guests.fields.length === 1}
                className="mt-1 h-10 rounded-lg px-3 text-sm text-muted hover:bg-panel hover:text-ink disabled:invisible"
              >
                Remove<span className="sr-only"> guest {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
        {errors.guests?.root?.message && <FieldError>{errors.guests.root.message}</FieldError>}
        {someoneReplied && (
          <p className="mt-2 text-xs text-muted">
            Removing a guest who already replied also removes their reply.
          </p>
        )}
        <button
          type="button"
          onClick={() => guests.append({ name: '' })}
          className="mt-3 text-sm font-semibold underline-offset-4 hover:underline"
        >
          + Add guest
        </button>
      </fieldset>

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-[var(--w-ink)]"
          {...register('allowPlusOne')}
        />
        <span>
          <span className="font-semibold">Allow a plus-one</span>
          <span className="block text-sm text-muted">
            The household can add one extra guest when they RSVP.
            {plusOne && ` Turning this off removes ${plusOne.name}.`}
          </span>
        </span>
      </label>

      <Field
        label="Email (optional)"
        error={errors.email?.message}
        hint="For your records and, later, reminders."
      >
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

      {!invitation && (
        <Field
          label="Invite code (optional)"
          error={errors.code?.message}
          hint="Leave blank to generate one. Fill in only if a code is already printed."
        >
          {({ id, describedBy, invalid }) => {
            const field = register('code');
            return (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className="font-mono uppercase tracking-widest"
                placeholder="ABCD-2345"
                autoComplete="off"
                {...field}
                onChange={(e) => setValue('code', formatCodeInput(e.target.value))}
              />
            );
          }}
        </Field>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="solid" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : invitation ? 'Save changes' : 'Add invitation'}
        </Button>
      </div>
    </form>
  );
}
