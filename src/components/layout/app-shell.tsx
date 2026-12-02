'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Coffee,
  LayoutDashboard,
  UtensilsCrossed,
  Grid2x2,
  Users,
  ShoppingBag,
  Receipt,
  CreditCard,
  BarChart3,
  Settings,
  ChefHat,
  Truck,
  ShieldCheck,
  FileText,
  LogOut,
  Menu,
  X,
  ClipboardList,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { NotificationBell } from './notification-bell';
import type { UserRole } from '@/types';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavItems(role: UserRole): NavItem[] {
  switch (role) {
    case 'super_admin':
      return [
        { label: 'Overview', href: '/super-admin', icon: LayoutDashboard },
        { label: 'Staff Management', href: '/admin/staff', icon: Users },
        { label: 'Menu & Categories', href: '/admin/menu', icon: UtensilsCrossed },
        { label: 'Tables', href: '/admin/tables', icon: Grid2x2 },
        { label: 'POS Terminal', href: '/pos', icon: ShoppingBag },
        { label: 'Kitchen (KDS)', href: '/kitchen', icon: ChefHat },
        { label: 'Captain Service', href: '/captain', icon: Truck },
        { label: 'Orders', href: '/admin/orders', icon: ClipboardList },
        { label: 'Billing & Payments', href: '/pos/billing', icon: Receipt },
        { label: 'Reports', href: '/admin/reports', icon: BarChart3 },
        { label: 'Audit Logs', href: '/admin/audit-logs', icon: FileText },
        { label: 'Cafe Settings', href: '/admin/settings', icon: Settings },
      ];
    case 'restaurant_admin':
      return [
        { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
        { label: 'POS Terminal', href: '/pos', icon: ShoppingBag },
        { label: 'Kitchen (KDS)', href: '/kitchen', icon: ChefHat },
        { label: 'Captain Service', href: '/captain', icon: Truck },
        { label: 'Menu & Categories', href: '/admin/menu', icon: UtensilsCrossed },
        { label: 'Tables', href: '/admin/tables', icon: Grid2x2 },
        { label: 'Staff', href: '/admin/staff', icon: Users },
        { label: 'Orders', href: '/admin/orders', icon: ClipboardList },
        { label: 'Billing & Payments', href: '/pos/billing', icon: Receipt },
        { label: 'Reports', href: '/admin/reports', icon: BarChart3 },
        { label: 'Audit Logs', href: '/admin/audit-logs', icon: FileText },
        { label: 'Settings & Profile', href: '/admin/settings', icon: Settings },
      ];
    case 'cashier':
      return [
        { label: 'POS Terminal', href: '/pos', icon: ShoppingBag },
        { label: 'Orders & Drafts', href: '/pos/orders', icon: ClipboardList },
        { label: 'Billing & Receipts', href: '/pos/billing', icon: Receipt },
        { label: 'Payments', href: '/pos/payments', icon: CreditCard },
      ];
    case 'kitchen_manager':
      return [
        { label: 'Kitchen Display', href: '/kitchen', icon: ChefHat },
      ];
    case 'captain':
      return [
        { label: 'Service & Delivery', href: '/captain', icon: Truck },
      ];
    case 'customer':
      return [
        { label: 'Order Menu', href: '/customer', icon: ShoppingBag },
      ];
    default:
      return [];
  }
}

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, restaurant, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const navItems = getNavItems(user.role);

  async function handleLogout() {
    const role = user?.role;
    await signOut();
    if (role === 'super_admin') {
      router.push('/super-admin/login');
    } else if (role === 'customer') {
      router.push('/customer/login');
    } else {
      router.push('/login');
    }
  }

  return (
    <div className="flex min-h-screen bg-[#faf8f5]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-stone-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-stone-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-700 text-white">
            <Coffee className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-stone-900">
              {restaurant?.restaurantName || 'CafeFlow'}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              {user.role.replace('_', ' ')}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/admin' &&
                item.href !== '/super-admin' &&
                item.href !== '/pos' &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-amber-50 text-amber-800'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-stone-200 p-4 space-y-3">
          {restaurant?.expiryDate && (
            <div className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
              <span className="font-medium">Valid until: </span>
              {new Date(restaurant.expiryDate).toLocaleDateString()}
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-stone-900">
                {user.name}
              </p>
              <p className="truncate text-xs text-stone-500">{user.email}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              title="Sign Out"
            >
              <LogOut className="h-4 w-4 text-stone-500" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-stone-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 bg-white shadow-xl flex flex-col">
            <div className="flex h-16 items-center justify-between border-b border-stone-200 px-5">
              <div className="flex items-center gap-2">
                <Coffee className="h-5 w-5 text-amber-700" />
                <span className="font-bold text-stone-900">
                  {restaurant?.restaurantName || 'CafeFlow'}
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-amber-50 text-amber-800'
                        : 'text-stone-600 hover:bg-stone-100'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-stone-200 p-4">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-stone-200 bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-stone-600 hover:bg-stone-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-semibold text-stone-900">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user.role === 'super_admin' && (
              <Badge variant="info" className="hidden sm:inline-flex gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Super Admin
              </Badge>
            )}
            {user.restaurantId && <NotificationBell />}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
