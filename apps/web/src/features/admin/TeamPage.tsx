import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createStaffSchema, type CreateStaffInput, type UserRole } from '@wedding/shared';
import { Button, Field, FormAlert, Select, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { useCreateStaff, useDeleteUser, useUpdateUser, useUsers } from './api';
import { Badge, ConfirmButton, Dialog, PageHeader } from './ui';

const ROLE_LABEL: Record<UserRole, string> = { ADMIN: 'Admin', STAFF: 'Staff', CLIENT: 'Couple' };

/** Agency team management (admins only). Couples are added per wedding, under Couple access. */
export function TeamPage() {
  const me = useMe();
  const users = useUsers();
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    document.title = 'Team · Admin';
  }, []);

  if (me.data?.role !== 'ADMIN') return <Navigate to="/admin" replace />;

  const team = users.data?.filter((u) => u.role !== 'CLIENT') ?? [];
  const couples = users.data?.filter((u) => u.role === 'CLIENT') ?? [];

  return (
    <>
      <PageHeader
        title="Team"
        description="Admins manage everything, including the team. Staff manage weddings and guests."
        actions={
          <Button variant="solid" onClick={() => setAdding(true)}>
            Add team member
          </Button>
        }
      />
      {users.error && <FormAlert>{users.error.message}</FormAlert>}
      {(update.error ?? remove.error) && (
        <FormAlert>{((update.error ?? remove.error) as Error).message}</FormAlert>
      )}

      <div className="relative overflow-x-auto rounded-2xl border border-frame bg-surface">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Team members</caption>
          <thead className="border-b border-frame text-xs uppercase tracking-wider text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">
                Person
              </th>
              <th scope="col" className="px-4 py-3">
                Role
              </th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-frame">
            {team.map((u) => {
              const isMe = u.id === me.data?.id;
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold">
                      {u.name ?? u.email} {isMe && <Badge>You</Badge>}
                    </p>
                    {u.name && <p className="text-muted">{u.email}</p>}
                  </td>
                  <td className="w-40 px-4 py-3">
                    <Select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      disabled={isMe || update.isPending}
                      onChange={(e) =>
                        update.mutate({ id: u.id, role: e.target.value as UserRole })
                      }
                      className="py-1.5"
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="STAFF">Staff</option>
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!isMe && (
                      <ConfirmButton
                        label={
                          <>
                            Remove<span className="sr-only"> {u.email}</span>
                          </>
                        }
                        className="font-semibold text-danger underline-offset-4 hover:underline"
                        title={`Remove ${u.email}?`}
                        message="They’ll be signed out and lose access immediately."
                        confirmLabel="Remove"
                        onConfirm={() => remove.mutateAsync(u.id)}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {couples.length > 0 && (
        <p className="mt-6 text-sm text-muted">
          Plus {couples.length} couple account{couples.length > 1 && 's'} ({ROLE_LABEL.CLIENT}),
          managed from each wedding’s Couple access tab.
        </p>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add team member">
        <AddStaffForm onDone={() => setAdding(false)} />
      </Dialog>
    </>
  );
}

function AddStaffForm({ onDone }: { onDone: () => void }) {
  const create = useCreateStaff();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateStaffInput>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: { email: '', name: '', role: 'STAFF' },
  });
  return (
    <form
      onSubmit={handleSubmit((v) => create.mutate(v, { onSuccess: onDone }))}
      noValidate
      className="space-y-5"
    >
      {create.error && (
        <FormAlert>
          {create.error instanceof ApiError ? create.error.message : 'Could not add'}
        </FormAlert>
      )}
      <Field
        label="Email"
        error={errors.email?.message}
        hint="They sign in with a link sent to this address."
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
      <Field label="Name (optional)">
        {({ id }) => <TextInput id={id} {...register('name')} />}
      </Field>
      <Field label="Role">
        {({ id }) => (
          <Select id={id} {...register('role')}>
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </Select>
        )}
      </Field>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="solid" disabled={create.isPending}>
          {create.isPending ? 'Adding…' : 'Add'}
        </Button>
      </div>
    </form>
  );
}
