'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import {
  Clock,
  ShieldAlert,
  XCircle,
  CalendarOff,
  CheckCircle2,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function AccountStatusPage() {
  const { user, restaurant, operationalAccess, refreshSession, signOut } = useAuth();
  const router = useRouter();

  async function handleCheckAgain() {
    await refreshSession();
    if (user && operationalAccess.allowed) {
      router.replace(getDefaultRouteForRole(user.role, true));
    }
  }

  async function handleSignOut() {
    const role = user?.role;
    await signOut();
    if (role === 'super_admin') {
      router.replace('/super-admin/login');
    } else {
      router.replace('/login');
    }
  }

  const status = restaurant?.status ?? 'pending';

  const statusMeta = (() => {
    if (user && !user.active) {
      return {
        icon: ShieldAlert,
        color: 'text-red-600 bg-red-50',
        badge: 'Account Disabled',
        variant: 'destructive' as const,
        title: 'User Account Disabled',
        message: 'Your staff account has been disabled by your Restaurant Admin.',
      };
    }
    switch (status) {
      case 'pending':
        return {
          icon: Clock,
          color: 'text-amber-700 bg-amber-50',
          badge: 'Pending Approval',
          variant: 'warning' as const,
          title: 'Application Under Review',
          message:
            'Your restaurant registration has been received and is awaiting Super Admin approval before operational features unlock.',
        };
      case 'approved':
        return {
          icon: CheckCircle2,
          color: 'text-sky-700 bg-sky-50',
          badge: 'Approved (Inactive)',
          variant: 'info' as const,
          title: 'Approved — Awaiting Activation',
          message:
            'Your registration is approved! Super Admin activation is required before opening POS and kitchen operations.',
        };
      case 'rejected':
        return {
          icon: XCircle,
          color: 'text-red-600 bg-red-50',
          badge: 'Rejected',
          variant: 'destructive' as const,
          title: 'Registration Rejected',
          message:
            restaurant?.rejectionReason ||
            'Your restaurant registration was not approved.',
        };
      case 'suspended':
        return {
          icon: ShieldAlert,
          color: 'text-red-600 bg-red-50',
          badge: 'Suspended',
          variant: 'destructive' as const,
          title: 'Restaurant Suspended',
          message:
            restaurant?.suspensionReason ||
            'Operational access has been temporarily suspended by the platform administrator.',
        };
      case 'expired':
        return {
          icon: CalendarOff,
          color: 'text-red-600 bg-red-50',
          badge: 'Expired',
          variant: 'destructive' as const,
          title: 'Subscription Expired',
          message:
            'Your restaurant subscription expiry date has passed. All operational data is safely preserved; contact Super Admin to renew and reactivate.',
        };
      case 'deactivated':
        return {
          icon: ShieldAlert,
          color: 'text-stone-700 bg-stone-100',
          badge: 'Deactivated',
          variant: 'secondary' as const,
          title: 'Restaurant Deactivated',
          message: 'This restaurant account has been deactivated.',
        };
      default:
        return {
          icon: CheckCircle2,
          color: 'text-emerald-700 bg-emerald-50',
          badge: 'Active',
          variant: 'success' as const,
          title: 'Restaurant Active',
          message: 'Your restaurant is active and operational.',
        };
    }
  })();

  const Icon = statusMeta.icon;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div
            className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${statusMeta.color}`}
          >
            <Icon className="h-6 w-6" />
          </div>
          <div className="flex justify-center mb-1">
            <Badge variant={statusMeta.variant}>{statusMeta.badge}</Badge>
          </div>
          <CardTitle className="text-xl">{statusMeta.title}</CardTitle>
          <CardDescription>
            {restaurant?.restaurantName || 'CafeFlow Account'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-center">
          <p className="text-sm text-stone-600">{statusMeta.message}</p>
          {restaurant?.expiryDate && (
            <p className="text-xs text-stone-500">
              Expiry Date: {new Date(restaurant.expiryDate).toLocaleString()}
            </p>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap justify-center gap-3">
          {operationalAccess.allowed && user ? (
            <Button
              onClick={() =>
                router.replace(getDefaultRouteForRole(user.role, true))
              }
            >
              Go to Dashboard
            </Button>
          ) : (
            <Button variant="outline" onClick={handleCheckAgain}>
              <RefreshCw className="h-4 w-4" />
              Refresh Status
            </Button>
          )}
          <Button variant="ghost" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
