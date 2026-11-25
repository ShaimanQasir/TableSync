import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Backdrop } from '@/components/shared/backdrop';
import { FadeIn } from '@/components/shared/fade-in';
import { Logo } from '@/components/shared/logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoginForm } from '@/features/auth/login-form';

export const metadata: Metadata = { title: 'Staff sign in' };

export default function LoginPage() {
  return (
    <main className="relative grid min-h-screen place-items-center px-4 py-12">
      <Backdrop />
      <FadeIn className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>
        <Card className="shadow-xl shadow-primary/5">
          <CardHeader>
            <CardTitle className="text-xl">Welcome back</CardTitle>
            <CardDescription>Sign in to run the floor, the kitchen and the bills.</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense>
              <LoginForm />
            </Suspense>
          </CardContent>
        </Card>
        <p className="text-center text-sm text-muted-foreground">
          Eating here? Scan the QR code on your table, or <Link href="/" className="text-primary underline-offset-4 hover:underline">go home</Link>.
        </p>
      </FadeIn>
    </main>
  );
}
