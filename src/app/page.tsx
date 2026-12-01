'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Coffee,
  ChefHat,
  Receipt,
  ShieldCheck,
  Truck,
  ArrowRight,
  Store,
  BarChart3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth, getDefaultRouteForRole } from '@/providers/auth-provider';

export default function HomePage() {
  const { user, loading, operationalAccess } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace(getDefaultRouteForRole(user.role, operationalAccess.allowed));
    }
  }, [user, loading, operationalAccess.allowed, router]);

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-700 text-white">
              <Coffee className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-stone-900">
              CafeFlow
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Register Restaurant</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-3xl">
          <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Multi-Tenant Cafe & Restaurant Operating System
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
            Run POS, Kitchen Tickets, Billing, and Service in Real Time.
          </h1>
          <p className="mt-4 text-lg text-stone-600">
            CafeFlow unifies multi-restaurant tenant isolation, fast counter POS,
            immutable KOT amendments, live Kitchen Display Systems, Captain
            delivery tracking, thermal receipt printing, and server-verified
            analytics.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                Onboard Your Cafe
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Staff & Admin Sign In</Link>
            </Button>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Store,
              title: 'Fast POS & Draft Orders',
              desc: 'Category sidebar, modifiers, variants, table locking, draft saving, and instant KOT generation.',
            },
            {
              icon: ChefHat,
              title: 'Real-Time Kitchen Display',
              desc: 'Firestore-synced KOT queue with New → Accepted → Preparing → Ready workflow and amendment highlights.',
            },
            {
              icon: Truck,
              title: 'Captain Service Tracking',
              desc: 'Live ready-order queue, captain assignment, table handover, and delivery confirmation.',
            },
            {
              icon: Receipt,
              title: 'Billing & Thermal Receipts',
              desc: 'Server-computed bills, duplicate protection, Cash/UPI/Card/Other payments, and 58mm/80mm print layouts.',
            },
            {
              icon: BarChart3,
              title: 'Analytics & Audit Trail',
              desc: 'Daily, weekly, monthly, and custom sales reports with immutable operational audit logs.',
            },
            {
              icon: ShieldCheck,
              title: 'Strict Tenant Isolation',
              desc: 'Firebase Auth + Firestore Rules + Server Admin SDK verification with lifecycle expiry enforcement.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title}>
                <CardHeader>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="mt-2 text-base">{feat.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-stone-600">{feat.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
}
