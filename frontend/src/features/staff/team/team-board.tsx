'use client';

import { addMemberBody, MEMBER_ROLES, type MemberRole } from '@tablesync/contracts';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import type { z } from 'zod';
import { adminApi } from '@/api';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FadeIn } from '@/components/shared/fade-in';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useMembers } from '@/hooks/use-staff-data';
import { humanize } from '@/lib/format';
import { contractResolver } from '@/lib/form-errors';

type AddMemberValues = z.input<typeof addMemberBody>;
const ROLE_ITEMS = MEMBER_ROLES.map((role) => ({ value: role, label: humanize(role) }));

export function TeamBoard() {
  const { restaurantId, user } = useStaffContext();
  const members = useMembers(restaurantId);
  const refresh = restaurantId ? [keys.members(restaurantId)] : [];
  const changeRole = useAction((v: { userId: string; role: MemberRole }) => adminApi.changeRole(restaurantId as string, v.userId, v.role), refresh);
  const remove = useAction((userId: string) => adminApi.removeMember(restaurantId as string, userId), refresh);

  return (
    <>
      <PageHeader title="Team" description="Who works here and what they can do." actions={restaurantId ? <AddMemberDialog restaurantId={restaurantId} /> : null} />
      <QueryBoundary query={members}>
        {(list) => (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((member, index) => (
              <FadeIn key={member.userId} index={index}>
                <Card>
                  <CardContent className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{member.fullName}{member.userId === user?.id && <span className="ml-1.5 text-xs font-normal text-primary">you</span>}</p>
                      <p className="truncate text-sm text-muted-foreground">{member.email}</p>
                      {!member.active && <ToneBadge tone="danger">Deactivated</ToneBadge>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Select items={ROLE_ITEMS} value={member.role} disabled={changeRole.isPending || member.userId === user?.id} onValueChange={(role) => role && changeRole.mutate({ userId: member.userId, role: role as MemberRole })}>
                        <SelectTrigger size="sm" aria-label={`Role of ${member.fullName}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{ROLE_ITEMS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                      </Select>
                      {member.userId !== user?.id && (
                        <ConfirmDialog
                          trigger={<Button variant="ghost" size="sm" disabled={remove.isPending}>Remove</Button>}
                          title={`Remove ${member.fullName}?`}
                          description="They lose access to this restaurant immediately. Their account is kept."
                          confirmLabel="Remove"
                          destructive
                          onConfirm={() => remove.mutate(member.userId)}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </FadeIn>
            ))}
          </div>
        )}
      </QueryBoundary>
    </>
  );
}

function AddMemberDialog({ restaurantId }: { restaurantId: string }) {
  const [open, setOpen] = useState(false);
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<AddMemberValues>({ resolver: contractResolver(addMemberBody), defaultValues: { role: 'WAITER' } });
  const add = useAction((values: AddMemberValues) => adminApi.addMember(restaurantId, addMemberBody.parse(values)), [keys.members(restaurantId)]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}><UserPlus /> Add staff</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a team member</DialogTitle>
          <DialogDescription>They sign in with this email and the password you set. If the email already has an account, it is added to this restaurant.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          noValidate
          onSubmit={handleSubmit((values) => add.mutate(values, { onSuccess: () => { setOpen(false); reset(); } }))}
        >
          <FormField label="Full name" error={errors.fullName} {...register('fullName')} />
          <FormField label="Email" type="email" error={errors.email} {...register('email')} />
          <FormField label="Password" type="password" autoComplete="new-password" hint="At least 10 characters" error={errors.password} {...register('password')} />
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Controller control={control} name="role" render={({ field }) => (
              <Select items={ROLE_ITEMS} value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{ROLE_ITEMS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
            )} />
          </div>
          <LoadingButton type="submit" className="w-full" loading={add.isPending}>Add to team</LoadingButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
