import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InvitationViewDto, PublicWeddingDto, SubmitRsvpInput } from '@wedding/shared';
import { formatCodeInput } from './code-format';
import { makeRsvpFormSchema, toFormValues, toSubmitInput } from './form-schema';
import { RsvpSection } from './RsvpSection';

const invitation: InvitationViewDto = {
  householdName: 'The Cruz Family',
  allowPlusOne: false,
  mealOptions: ['Beef', 'Fish'],
  rsvpDeadline: '2099-12-24T22:59:00.000Z',
  rsvpOpen: true,
  respondedAt: null,
  guests: [
    { id: 'g1', name: 'Carlo Cruz', isPlusOne: false, rsvp: null },
    { id: 'g2', name: 'Dina Cruz', isPlusOne: false, rsvp: null },
  ],
};

const wedding: PublicWeddingDto = {
  slug: 'ana-ben',
  partner1: 'Ana',
  partner2: 'Ben',
  headline: null,
  theme: {},
  timezone: 'Europe/Rome',
  rsvpDeadline: invitation.rsvpDeadline,
  rsvpOpen: true,
  heroImage: null,
  entourageImage: null,
  events: [],
  story: [],
  party: [],
  entourage: [],
};

describe('formatCodeInput', () => {
  it.each([
    ['abcd', 'ABCD'],
    ['abcd2', 'ABCD-2'],
    ['abcd-2345', 'ABCD-2345'],
    [' ab cd 23 45 99', 'ABCD-2345'],
  ])('%j → %j', (input, expected) => {
    expect(formatCodeInput(input)).toBe(expected);
  });
});

describe('RSVP form schema', () => {
  const schema = makeRsvpFormSchema(['Beef', 'Fish']);

  it('requires an answer and a meal for attending guests', () => {
    const values = toFormValues(invitation);
    values.guests[0]!.attending = 'yes';
    const result = schema.safeParse(values);
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(['guests.0.mealChoice', 'guests.1.attending']);
  });

  it('converts form values to the API payload', () => {
    const values = toFormValues(invitation);
    values.guests[0] = {
      ...values.guests[0]!,
      attending: 'yes',
      mealChoice: 'Fish',
      dietaryNotes: ' nuts ',
    };
    values.guests[1] = {
      ...values.guests[1]!,
      attending: 'no',
      mealChoice: 'Beef',
      dietaryNotes: 'x',
    };
    values.message = '  ';
    expect(toSubmitInput(values)).toEqual<SubmitRsvpInput>({
      responses: [
        { guestId: 'g1', attending: true, mealChoice: 'Fish', dietaryNotes: 'nuts' },
        // Declined guests don't send meal or dietary details.
        { guestId: 'g2', attending: false, mealChoice: undefined, dietaryNotes: undefined },
      ],
      plusOne: null,
      message: undefined,
    });
  });
});

describe('<RsvpSection />', () => {
  let submitted: SubmitRsvpInput | undefined;

  beforeEach(() => {
    submitted = undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const json = (status: number, body: unknown) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' },
          });

        if (url.endsWith('/invitation') && (!init?.method || init.method === 'GET')) {
          return json(200, null);
        }
        if (url.endsWith('/invitations/verify')) {
          const { code } = JSON.parse(String(init?.body)) as { code: string };
          return code === 'AAAA-2222'
            ? json(200, invitation)
            : json(404, { error: "We couldn't find an invitation with that code" });
        }
        if (url.endsWith('/rsvp')) {
          submitted = JSON.parse(String(init?.body)) as SubmitRsvpInput;
          return json(200, {
            ...invitation,
            respondedAt: new Date().toISOString(),
            guests: invitation.guests.map((g, i) => ({
              ...g,
              rsvp: { ...submitted!.responses[i]!, respondedAt: new Date().toISOString() },
            })),
          });
        }
        return json(404, { error: 'Not found' });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function renderSection() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/w/ana-ben']}>
          <RsvpSection wedding={wedding} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('walks a guest from invite code to thank-you', async () => {
    const user = userEvent.setup();
    renderSection();

    // Wrong code shows the server's message.
    const codeInput = await screen.findByLabelText('Invitation code');
    await user.type(codeInput, 'zzzz9999');
    expect(codeInput).toHaveValue('ZZZZ-9999');
    await user.click(screen.getByRole('button', { name: 'Find my invitation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("couldn't find an invitation");

    // Right code unlocks the household.
    await user.clear(codeInput);
    await user.type(codeInput, 'aaaa2222');
    await user.click(screen.getByRole('button', { name: 'Find my invitation' }));
    expect(await screen.findByText('Welcome, The Cruz Family')).toBeInTheDocument();

    // Submitting without answers shows inline errors and sends nothing.
    await user.click(screen.getByRole('button', { name: 'Send my RSVP' }));
    expect(
      await screen.findByText('Please let us know if Carlo Cruz can make it'),
    ).toBeInTheDocument();
    expect(submitted).toBeUndefined();

    const carlo = screen.getByRole('group', { name: 'Carlo Cruz' });
    const dina = screen.getByRole('group', { name: 'Dina Cruz' });
    await user.click(within(carlo).getByLabelText('Joyfully accepts'));
    await user.selectOptions(within(carlo).getByLabelText('Meal'), 'Fish');
    await user.type(within(carlo).getByLabelText('Any food allergies?'), 'Shellfish');
    await user.click(within(dina).getByLabelText('Regretfully declines'));
    await user.type(screen.getByLabelText('Questions and comments'), 'So happy for you!');
    await user.click(screen.getByRole('button', { name: 'Send my RSVP' }));

    expect(await screen.findByText('Thank you very much!')).toBeInTheDocument();
    expect(submitted).toEqual({
      responses: [
        { guestId: 'g1', attending: true, mealChoice: 'Fish', dietaryNotes: 'Shellfish' },
        { guestId: 'g2', attending: false },
      ],
      plusOne: null,
      message: 'So happy for you!',
    });
    expect(screen.getByText(/Attending · Fish/)).toBeInTheDocument();
    expect(screen.getByText('Not attending')).toBeInTheDocument();
  });
});
