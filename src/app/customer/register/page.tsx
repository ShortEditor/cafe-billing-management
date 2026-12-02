'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Coffee, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';
import { apiFetch } from '@/lib/client/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function CustomerRegisterPage() {
  const { signIn, signInWithGoogle, refreshSession, configured } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast.error('Firebase is not configured.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/register-customer', {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      const session = await signIn(email.trim(), password);
      toast.success('Account created! Welcome to CafeFlow.');
      router.replace(
        getDefaultRouteForRole(session.user.role, session.operationalAccess.allowed)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    if (!configured) {
      toast.error('Firebase is not configured.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (res.needsRegistration) {
        await apiFetch('/api/auth/register-customer', {
          method: 'POST',
          body: JSON.stringify({
            name: res.firebaseUser.displayName || 'Cafe Guest',
            email: res.firebaseUser.email || '',
            phone: res.firebaseUser.phoneNumber || '',
          }),
        });
        await refreshSession();
        toast.success('Account created with Google!');
        router.replace('/customer');
        return;
      }
      router.replace(
        getDefaultRouteForRole(res.user.role, res.operationalAccess.allowed)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google sign-up failed.');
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
          <div className="flex justify-center mb-1">
            <Badge variant="secondary">Customer Account</Badge>
          </div>
          <CardTitle className="text-xl">Create Customer Account</CardTitle>
          <CardDescription>
            Order ahead or from your table and track kitchen status live
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGoogleSignup}
              disabled={submitting}
            >
              Continue with Google
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-stone-200" />
              <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-stone-400">
                or sign up with email
              </span>
              <div className="flex-grow border-t border-stone-200" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Full Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone (Optional)</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Account
            </Button>
            <p className="text-center text-xs text-stone-500">
              Already have an account?{' '}
              <Link
                href="/customer/login"
                className="font-medium text-amber-700 hover:underline"
              >
                Customer Sign In
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
