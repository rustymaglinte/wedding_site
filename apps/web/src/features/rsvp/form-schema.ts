import { z } from 'zod';
import type { InvitationViewDto, SubmitRsvpInput } from '@wedding/shared';

/**
 * Client-side shape of the RSVP form. It mirrors the inputs (radio values are
 * strings, empty fields are '') and is converted to the API payload on submit.
 * The API re-validates everything; this just gives guests instant feedback.
 */
export interface RsvpFormValues {
  guests: {
    guestId: string;
    name: string;
    attending: '' | 'yes' | 'no';
    mealChoice: string;
    dietaryNotes: string;
  }[];
  bringPlusOne: boolean;
  plusOne: { name: string; mealChoice: string; dietaryNotes: string };
  message: string;
}

export function makeRsvpFormSchema(mealOptions: string[]) {
  const asksMeal = mealOptions.length > 0;

  return z
    .object({
      guests: z.array(
        z.object({
          guestId: z.string(),
          name: z.string(),
          attending: z.enum(['', 'yes', 'no']),
          mealChoice: z.string(),
          dietaryNotes: z.string().max(500, 'Please keep this under 500 characters'),
        }),
      ),
      bringPlusOne: z.boolean(),
      plusOne: z.object({
        name: z.string().max(120),
        mealChoice: z.string(),
        dietaryNotes: z.string().max(500, 'Please keep this under 500 characters'),
      }),
      message: z.string().max(2000, 'Please keep your message under 2000 characters'),
    })
    .superRefine((values, ctx) => {
      values.guests.forEach((guest, i) => {
        if (guest.attending === '') {
          ctx.addIssue({
            code: 'custom',
            path: ['guests', i, 'attending'],
            message: `Please let us know if ${guest.name} can make it`,
          });
        }
        if (guest.attending === 'yes' && asksMeal && !guest.mealChoice) {
          ctx.addIssue({
            code: 'custom',
            path: ['guests', i, 'mealChoice'],
            message: 'Please choose a meal',
          });
        }
      });

      if (values.bringPlusOne) {
        if (!values.guests.some((g) => g.attending === 'yes')) {
          ctx.addIssue({
            code: 'custom',
            path: ['bringPlusOne'],
            message: 'A guest can only join if someone on the invitation is attending',
          });
        }
        if (!values.plusOne.name.trim()) {
          ctx.addIssue({
            code: 'custom',
            path: ['plusOne', 'name'],
            message: 'Please enter your guest’s name',
          });
        }
        if (asksMeal && !values.plusOne.mealChoice) {
          ctx.addIssue({
            code: 'custom',
            path: ['plusOne', 'mealChoice'],
            message: 'Please choose a meal',
          });
        }
      }
    });
}

/** Pre-fills the form from the invitation (including previous answers). */
export function toFormValues(view: InvitationViewDto): RsvpFormValues {
  const plusOne = view.guests.find((g) => g.isPlusOne);
  return {
    guests: view.guests
      .filter((g) => !g.isPlusOne)
      .map((g) => ({
        guestId: g.id,
        name: g.name,
        attending: g.rsvp ? (g.rsvp.attending ? 'yes' : 'no') : '',
        mealChoice: g.rsvp?.mealChoice ?? '',
        dietaryNotes: g.rsvp?.dietaryNotes ?? '',
      })),
    bringPlusOne: Boolean(plusOne),
    plusOne: {
      name: plusOne?.name ?? '',
      mealChoice: plusOne?.rsvp?.mealChoice ?? '',
      dietaryNotes: plusOne?.rsvp?.dietaryNotes ?? '',
    },
    message: '',
  };
}

export function toSubmitInput(values: RsvpFormValues): SubmitRsvpInput {
  return {
    responses: values.guests.map((g) => {
      const attending = g.attending === 'yes';
      return {
        guestId: g.guestId,
        attending,
        mealChoice: attending && g.mealChoice ? g.mealChoice : undefined,
        dietaryNotes: attending && g.dietaryNotes.trim() ? g.dietaryNotes.trim() : undefined,
      };
    }),
    plusOne: values.bringPlusOne
      ? {
          name: values.plusOne.name.trim(),
          mealChoice: values.plusOne.mealChoice || undefined,
          dietaryNotes: values.plusOne.dietaryNotes.trim() || undefined,
        }
      : null,
    message: values.message.trim() || undefined,
  };
}
