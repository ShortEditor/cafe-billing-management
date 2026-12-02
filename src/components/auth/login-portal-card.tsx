'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, type LucideIcon } from 'lucide-react';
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
import type { UserRole } from '@/types';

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

interface LoginPortalCardProps {
  title: string;
  description: string;
  portalLabel: string;
  icon: LucideIcon;
  accentClassName?: string;
  allowedRoles: UserRole[];
  wrongPortalMessage: string;
  emailPlaceholder?: string;
  allowGoogle?: boolean;
  allowGoogleRegistrationRedirect?: boolean;
  autoRegisterGoogleAsCustomer?: boolean;
  showRegisterLink?: boolean;
  registerLink?: {
    prompt: string;
    label: string;
    href: string;
  };
  alternateLink?: {
    prompt: string;
    label: string;
    href: string;
  };
}

export function LoginPortalCard({
  title,
  description,
  portalLabel,
  icon: Icon,
  accentClassName = 'bg-amber-700 text-white',
  allowedRoles,
  wrongPortalMessage,
  emailPlaceholder = 'you@cafe.com',
  allowGoogle = true,
  allowGoogleRegistrationRedirect = false,
  autoRegisterGoogleAsCustomer = false,
  showRegisterLink = false,
  registerLink,
  alternateLink,
}: LoginPortalCardProps) {
  const { signIn, signInWithGoogle, signOut, refreshSession, configured } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast.error('Firebase is not configured. Check .env.local.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await signIn(email.trim(), password);
      if (!allowedRoles.includes(session.user.role)) {
        await signOut();
        toast.error(wrongPortalMessage);
        return;
      }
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

  async function handleGoogleLogin() {
    if (!configured) {
      toast.error('Firebase is not configured. Check .env.local.');
      return;
    }

    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.needsRegistration) {
        if (autoRegisterGoogleAsCustomer) {
          await apiFetch('/api/auth/register-customer', {
            method: 'POST',
            body: JSON.stringify({
              name: result.firebaseUser.displayName || 'Cafe Guest',
              email: result.firebaseUser.email || '',
              phone: result.firebaseUser.phoneNumber || '',
            }),
          });
          await refreshSession();
          toast.success('Welcome to CafeFlow!');
          router.replace('/customer');
        } else if (allowGoogleRegistrationRedirect) {
          toast.info('Complete your restaurant registration to continue.');
          router.replace('/register?mode=google');
        } else {
          await signOut();
          toast.error(
            'No staff account found for this Google email. Ask your Super Admin to add you.'
          );
        }
        return;
      }
      if (!allowedRoles.includes(result.user.role)) {
        await signOut();
        toast.error(wrongPortalMessage);
        return;
      }
      toast.success(`Welcome back, ${result.user.name}`);
      router.replace(
        getDefaultRouteForRole(result.user.role, result.operationalAccess.allowed)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div
            className={`mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl ${accentClassName}`}
          >
            <Icon className="h-6 w-6" />
          </div>
          <div className="flex justify-center mb-1">
            <Badge variant="secondary">{portalLabel}</Badge>
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {allowGoogle && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleGoogleLogin}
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
                    or email & password
                  </span>
                  <div className="flex-grow border-t border-stone-200" />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder={emailPlaceholder}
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
            <Button
              type="submit"
              className="w-full"
              disabled={submitting || googleLoading}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </Button>

            {showRegisterLink && (
              <p className="text-center text-xs text-stone-500">
                New restaurant?{' '}
                <Link
                  href="/register"
                  className="font-medium text-amber-700 hover:underline"
                >
                  Register your cafe
                </Link>
              </p>
            )}

            {registerLink && (
              <p className="text-center text-xs text-stone-500">
                {registerLink.prompt}{' '}
                <Link
                  href={registerLink.href}
                  className="font-medium text-amber-700 hover:underline"
                >
                  {registerLink.label}
                </Link>
              </p>
            )}

            {alternateLink && (
              <p className="text-center text-xs text-stone-500">
                {alternateLink.prompt}{' '}
                <Link
                  href={alternateLink.href}
                  className="font-medium text-amber-700 hover:underline"
                >
                  {alternateLink.label}
                </Link>
              </p>
            )}
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
