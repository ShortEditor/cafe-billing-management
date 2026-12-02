'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';
import { Skeleton } from '@/components/ui/skeleton';
import type { UserRole } from '@/types';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  requireOperational?: boolean;
  children: React.ReactNode;
}

function getLoginRouteForRoles(allowedRoles: UserRole[]): string {
  if (allowedRoles.length === 1 && allowedRoles[0] === 'super_admin') {
    return '/super-admin/login';
  }
  if (allowedRoles.length === 1 && allowedRoles[0] === 'customer') {
    return '/customer/login';
  }
  return '/login';
}

export function RoleGuard({
  allowedRoles,
  requireOperational = true,
  children,
}: RoleGuardProps) {
  const { user, loading, operationalAccess, configured } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || !configured) return;

    if (!user) {
      router.replace(getLoginRouteForRoles(allowedRoles));
      return;
    }

    if (!user.active) {
      router.replace('/account-status');
      return;
    }

    if (requireOperational && user.role !== 'super_admin' && !operationalAccess.allowed) {
      router.replace('/account-status');
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      router.replace(getDefaultRouteForRole(user.role, operationalAccess.allowed));
    }
  }, [
    user,
    loading,
    configured,
    operationalAccess.allowed,
    allowedRoles,
    requireOperational,
    router,
  ]);

  if (!configured) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
          <h2 className="text-lg font-semibold text-amber-900">
            Firebase Not Configured
          </h2>
          <p className="mt-2 text-sm text-amber-800">
            Copy <code className="font-mono">.env.example</code> to{' '}
            <code className="font-mono">.env.local</code> and configure your
            Firebase credentials or enable the Firebase Emulator Suite.
          </p>
        </div>
      </div>
    );
  }

  if (loading || !user || !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen p-6 space-y-4">
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return <>{children}</>;
}
