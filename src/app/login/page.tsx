'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Coffee, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function LoginPage() {
  const { signIn, configured } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast.error('Firebase is not configured. Check .env.local.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await signIn(email.trim(), password);
      toast.success(`Welcome back, ${session.user.name}`);
      router.replace(
        getDefaultRouteForRole(session.user.role, session.operationalAccess.allowed)
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Invalid email or password.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-700 text-white">
            <Coffee className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Sign in to CafeFlow</CardTitle>
          <CardDescription>
            Enter your credentials to access your restaurant dashboard
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="owner@cafe.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-amber-700 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </Button>
            <p className="text-center text-xs text-stone-500">
              New restaurant?{' '}
              <Link
                href="/register"
                className="font-medium text-amber-700 hover:underline"
              >
                Register your cafe
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
