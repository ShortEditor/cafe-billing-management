'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Coffee, Loader2 } from 'lucide-react';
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

const formSchema = registerRestaurantSchema.extend({
  password: z.string().min(6, 'Password must be at least 6 characters'),
  logoUrlInput: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function RegisterRestaurantPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      const logoUrl =
        values.logoUrlInput && values.logoUrlInput.trim().startsWith('http')
          ? values.logoUrlInput.trim()
          : null;

      await apiFetch('/api/auth/register-restaurant', {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify({
          restaurantName: values.restaurantName,
          ownerName: values.ownerName,
          email: values.email,
          phone: values.phone,
          password: values.password,
          address: values.address,
          logoUrl,
        }),
      });

      const session = await signIn(values.email, values.password);
      toast.success('Registration submitted!');
      router.replace(
        getDefaultRouteForRole(session.user.role, session.operationalAccess.allowed)
      );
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

            <div className="space-y-1.5">
              <Label htmlFor="password">Account Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="At least 6 characters"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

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
            <Button type="submit" className="w-full" disabled={submitting}>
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
