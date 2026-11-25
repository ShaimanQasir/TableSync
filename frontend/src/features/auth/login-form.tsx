'use client';

import { loginBody } from '@tablesync/contracts';
import { LogIn } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { authApi } from '@/api';
import { FormField } from '@/components/shared/form-field';
import { LoadingButton } from '@/components/shared/loading-button';
import { Button } from '@/components/ui/button';
import { HOME_BY_ROLE } from '@/config/routes';
import { useAction } from '@/hooks/use-action';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';
import { contractResolver } from '@/lib/form-errors';

type LoginValues = z.input<typeof loginBody>;

/** Seeded demo accounts, offered only while developing. */
const DEMO_ACCOUNTS = ['owner', 'manager', 'waiter', 'kitchen'] as const;
const DEMO_PASSWORD = 'Passw0rd!2026';

/** Only same-site paths are followed after sign-in, so a crafted `?next=` link cannot send someone elsewhere. */
const safeNext = (next: string | null): string | null => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<LoginValues>({ resolver: contractResolver(loginBody) });

  const login = useAction((values: LoginValues) => authApi.login(values.email, values.password));
  const submit = handleSubmit((values) =>
    login.mutate(values, {
      onSuccess: ({ user, accessToken }) => {
        useAuthStore.getState().signIn(user, accessToken);
        const role = selectActiveRole(useAuthStore.getState());
        router.replace(next ?? (role ? HOME_BY_ROLE[role] : '/'));
      },
    }),
  );

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormField label="Email" type="email" autoComplete="email" placeholder="you@restaurant.com" error={errors.email} {...register('email')} />
      <FormField label="Password" type="password" autoComplete="current-password" placeholder="At least 8 characters" error={errors.password} {...register('password')} />
      <LoadingButton type="submit" size="lg" className="w-full" loading={login.isPending}>
        <LogIn /> Sign in
      </LoadingButton>
      {process.env.NODE_ENV !== 'production' && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-xs text-muted-foreground">Demo accounts (development only)</p>
          <div className="flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((role) => (
              <Button
                key={role}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setValue('email', `${role}@democafe.test`, { shouldValidate: true });
                  setValue('password', DEMO_PASSWORD, { shouldValidate: true });
                }}
              >
                {role}
              </Button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
