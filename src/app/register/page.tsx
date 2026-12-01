'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Coffee, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { registerRestaurantSchema } from '@/lib/validators';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';
import { apiFetch } from '@/lib/client/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

const baseFormSchema = registerRestaurantSchema.extend({
  password: z.string().optional(),
  logoUrlInput: z.string().optional(),
});

type FormValues = z.infer<typeof baseFormSchema>;

function RegisterRestaurantForm() {
  const { firebaseUser, user, signIn, signInWithGoogle, refreshSession, configured } =
    useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isGoogleMode = Boolean(
    firebaseUser && !user && searchParams.get('mode') === 'google'
  );
  const [googleLinked, setGoogleLinked] = useState(isGoogleMode);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(baseFormSchema),
  });

  useEffect(() => {
    if (firebaseUser && !user) {
      setGoogleLinked(true);
      if (firebaseUser.displayName) {
        setValue('ownerName', firebaseUser.displayName);
      }
      if (firebaseUser.email) {
        setValue('email', firebaseUser.email);
      }
    }
  }, [firebaseUser, user, setValue]);

  async function handleGoogleContinue() {
    if (!configured) {
      toast.error('Firebase is not configured. Check .env.local.');
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result.needsRegistration) {
        toast.success(`Signed in as ${result.user.name}`);
        router.replace(
          getDefaultRouteForRole(
            result.user.role,
            result.operationalAccess.allowed
          )
        );
        return;
      }
      setGoogleLinked(true);
      if (result.firebaseUser.displayName) {
        setValue('ownerName', result.firebaseUser.displayName);
      }
      if (result.firebaseUser.email) {
        setValue('email', result.firebaseUser.email);
      }
      toast.success('Google account connected! Finish your restaurant details.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Google sign-in failed.'
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  async function onSubmit(values: FormValues) {
    if (!googleLinked && (!values.password || values.password.length < 6)) {
      toast.error('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const logoUrl =
        values.logoUrlInput && values.logoUrlInput.trim().startsWith('http')
          ? values.logoUrlInput.trim()
          : null;

      await apiFetch('/api/auth/register-restaurant', {
        method: 'POST',
        requireAuth: googleLinked,
        body: JSON.stringify({
          restaurantName: values.restaurantName,
          ownerName: values.ownerName,
          email: values.email,
          phone: values.phone,
          ...(googleLinked ? {} : { password: values.password }),
          address: values.address,
          logoUrl,
        }),
      });

      if (googleLinked) {
        await refreshSession();
        toast.success('Registration submitted!');
        router.replace('/account-status');
      } else {
        const session = await signIn(values.email, values.password!);
        toast.success('Registration submitted!');
        router.replace(
          getDefaultRouteForRole(
            session.user.role,
            session.operationalAccess.allowed
          )
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-4 py-10">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-700 text-white">
            <Coffee className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Register Your Restaurant</CardTitle>
          <CardDescription>
            Create your CafeFlow tenant account. Registrations are reviewed by
            the platform Super Admin before operational activation.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            {googleLinked && firebaseUser ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Connected with Google as <strong>{firebaseUser.email}</strong>
                </span>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleGoogleContinue}
                  disabled={googleLoading || submitting}
                >
                  {googleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <GoogleIcon />
                  )}
                  Continue with Google
                </Button>
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-stone-200" />
                  <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-stone-400">
                    or register with email
                  </span>
                  <div className="flex-grow border-t border-stone-200" />
                </div>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="restaurantName">Restaurant / Cafe Name</Label>
                <Input
                  id="restaurantName"
                  placeholder="Roast & Crumb Cafe"
                  {...register('restaurantName')}
                />
                {errors.restaurantName && (
                  <p className="text-xs text-red-600">
                    {errors.restaurantName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ownerName">Owner Name</Label>
                <Input
                  id="ownerName"
                  placeholder="Aarav Sharma"
                  {...register('ownerName')}
                />
                {errors.ownerName && (
                  <p className="text-xs text-red-600">
                    {errors.ownerName.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Owner Email</Label>
                <Input
                  id="email"
                  type="email"
                  readOnly={googleLinked}
                  placeholder="owner@roastcrumb.com"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  placeholder="+91 98765 43210"
                  {...register('phone')}
                />
                {errors.phone && (
                  <p className="text-xs text-red-600">{errors.phone.message}</p>
                )}
              </div>
            </div>

            {!googleLinked && (
              <div className="space-y-1.5">
                <Label htmlFor="password">Account Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="At least 6 characters"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-xs text-red-600">
                    {errors.password.message}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="address">Restaurant Address</Label>
              <Textarea
                id="address"
                placeholder="42 MG Road, Indiranagar, Bengaluru"
                {...register('address')}
              />
              {errors.address && (
                <p className="text-xs text-red-600">{errors.address.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logoUrlInput">Logo URL (Optional)</Label>
              <Input
                id="logoUrlInput"
                placeholder="https://example.com/logo.png"
                {...register('logoUrlInput')}
              />
              <p className="text-[11px] text-stone-400">
                You can also upload your restaurant logo directly to Firebase
                Storage once approved.
              </p>
            </div>
          </CardContent>
          <CardFooter className="flex-col gap-3">
            <Button
              type="submit"
              className="w-full"
              disabled={submitting || googleLoading}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Registration
            </Button>
            <p className="text-center text-xs text-stone-500">
              Already registered?{' '}
              <Link
                href="/login"
                className="font-medium text-amber-700 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

export default function RegisterRestaurantPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-stone-500">
          Loading registration...
        </div>
      }
    >
      <RegisterRestaurantForm />
    </Suspense>
  );
}
