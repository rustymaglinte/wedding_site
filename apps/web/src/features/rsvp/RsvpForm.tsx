import type { ComponentProps } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { InvitationViewDto } from '@wedding/shared';
import {
  Button,
  Field,
  FieldError,
  FormAlert,
  Select,
  TextArea,
  TextInput,
} from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { formatLongDate } from '../../lib/dates';
import { useLeaveInvitation, useSubmitRsvp } from './api';
import {
  makeRsvpFormSchema,
  toFormValues,
  toSubmitInput,
  type RsvpFormValues,
} from './form-schema';

interface RsvpFormProps {
  slug: string;
  invitation: InvitationViewDto;
  timezone: string;
  onSubmitted: () => void;
}

export function RsvpForm({ slug, invitation, timezone, onSubmitted }: RsvpFormProps) {
  const submit = useSubmitRsvp(slug);
  const leave = useLeaveInvitation(slug);
  const { mealOptions } = invitation;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<RsvpFormValues>({
    resolver: zodResolver(makeRsvpFormSchema(mealOptions)),
    defaultValues: toFormValues(invitation),
  });

  const guests = useWatch({ control, name: 'guests' });
  const bringPlusOne = useWatch({ control, name: 'bringPlusOne' });
  const anyoneAttending = guests.some((g) => g.attending === 'yes');

  const onSubmit = handleSubmit((values) =>
    submit.mutate(toSubmitInput(values), { onSuccess: onSubmitted }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-2xl space-y-10">
      <div className="text-center">
        <p className="font-display text-xl">Welcome, {invitation.householdName}</p>
        {invitation.respondedAt && (
          <p className="mt-2 text-sm text-muted">
            You replied on {formatLongDate(invitation.respondedAt, timezone)}. You can update your
            answers below.
          </p>
        )}
        <Button type="button" variant="link" className="mt-3" onClick={() => leave.mutate()}>
          Not {invitation.householdName}? Use a different code
        </Button>
      </div>

      {invitation.guests
        .filter((g) => !g.isPlusOne)
        .map((guest, i) => (
          <fieldset
            key={guest.id}
            className="rounded-2xl border border-frame bg-surface p-6 sm:p-8"
          >
            <legend className="px-2 font-display text-lg">{guest.name}</legend>

            <div className="grid gap-3 sm:grid-cols-2">
              <ChoiceRadio
                label="Joyfully accepts"
                value="yes"
                {...register(`guests.${i}.attending`)}
              />
              <ChoiceRadio
                label="Regretfully declines"
                value="no"
                {...register(`guests.${i}.attending`)}
              />
            </div>
            {errors.guests?.[i]?.attending && (
              <FieldError>{errors.guests[i].attending.message}</FieldError>
            )}

            {guests[i]?.attending === 'yes' && (
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {mealOptions.length > 0 && (
                  <Field label="Meal" error={errors.guests?.[i]?.mealChoice?.message}>
                    {({ id, describedBy, invalid }) => (
                      <Select
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={invalid}
                        {...register(`guests.${i}.mealChoice`)}
                      >
                        <option value="">Choose a meal</option>
                        {mealOptions.map((meal) => (
                          <option key={meal}>{meal}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                )}
                <Field
                  label="Any food allergies?"
                  error={errors.guests?.[i]?.dietaryNotes?.message}
                  className={mealOptions.length === 0 ? 'sm:col-span-2' : undefined}
                >
                  {({ id, describedBy, invalid }) => (
                    <TextInput
                      id={id}
                      aria-describedby={describedBy}
                      aria-invalid={invalid}
                      placeholder="e.g. nuts, shellfish"
                      {...register(`guests.${i}.dietaryNotes`)}
                    />
                  )}
                </Field>
              </div>
            )}
          </fieldset>
        ))}

      {invitation.allowPlusOne && (
        <PlusOneFieldset
          register={register}
          errors={errors}
          enabled={bringPlusOne}
          anyoneAttending={anyoneAttending}
          mealOptions={mealOptions}
        />
      )}

      <Field label="Questions and comments" error={errors.message?.message}>
        {({ id, describedBy, invalid }) => (
          <TextArea
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            rows={4}
            placeholder="A note for the couple (optional)"
            {...register('message')}
          />
        )}
      </Field>

      {submit.error && (
        <FormAlert>
          {submit.error instanceof ApiError
            ? submit.error.message
            : 'Something went wrong. Please try again.'}
        </FormAlert>
      )}

      <div className="text-center">
        <Button type="submit" disabled={submit.isPending}>
          {submit.isPending
            ? 'Sending…'
            : invitation.respondedAt
              ? 'Update my RSVP'
              : 'Send my RSVP'}
        </Button>
      </div>
    </form>
  );
}

// React 19 passes `ref` as a normal prop, so register()'s ref reaches the input.
const ChoiceRadio = ({ label, ...props }: { label: string } & ComponentProps<'input'>) => (
  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-rule/50 px-4 py-3 transition-colors has-[:checked]:border-ink has-[:checked]:bg-ivory has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink">
    <input type="radio" className="size-4 accent-[var(--w-ink)]" {...props} />
    <span>{label}</span>
  </label>
);

interface PlusOneProps {
  register: ReturnType<typeof useForm<RsvpFormValues>>['register'];
  errors: ReturnType<typeof useForm<RsvpFormValues>>['formState']['errors'];
  enabled: boolean;
  anyoneAttending: boolean;
  mealOptions: string[];
}

function PlusOneFieldset({
  register,
  errors,
  enabled,
  anyoneAttending,
  mealOptions,
}: PlusOneProps) {
  return (
    <fieldset className="rounded-2xl border border-frame bg-surface p-6 sm:p-8">
      <legend className="px-2 font-display text-lg">Plus one</legend>
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="size-4 accent-[var(--w-ink)]"
          {...register('bringPlusOne')}
        />
        <span>I’m bringing a guest</span>
      </label>
      {!anyoneAttending && (
        <p className="mt-2 text-sm text-muted">
          Available once someone on your invitation is attending.
        </p>
      )}
      {errors.bringPlusOne && <FieldError>{errors.bringPlusOne.message}</FieldError>}

      {enabled && (
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <Field
            label="Name of your plus one"
            error={errors.plusOne?.name?.message}
            className="sm:col-span-2"
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                autoComplete="off"
                {...register('plusOne.name')}
              />
            )}
          </Field>
          {mealOptions.length > 0 && (
            <Field label="Meal" error={errors.plusOne?.mealChoice?.message}>
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  {...register('plusOne.mealChoice')}
                >
                  <option value="">Choose a meal</option>
                  {mealOptions.map((meal) => (
                    <option key={meal}>{meal}</option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field
            label="Any food allergies?"
            error={errors.plusOne?.dietaryNotes?.message}
            className={mealOptions.length === 0 ? 'sm:col-span-2' : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                {...register('plusOne.dietaryNotes')}
              />
            )}
          </Field>
        </div>
      )}
    </fieldset>
  );
}
