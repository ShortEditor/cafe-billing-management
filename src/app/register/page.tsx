'use client';

import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function RegisterNoticePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-700 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Staff Accounts Managed Internally</CardTitle>
          <CardDescription>
            CafeFlow is configured for single-cafe operations. All staff accounts
            and roles are created by the Super Admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-stone-600">
            Ask your Super Admin to provision your account email and role before
            signing in.
          </p>
        </CardContent>
        <CardFooter className="justify-center">
          <Button asChild>
            <Link href="/login">
              <ArrowLeft className="h-4 w-4" />
              Go to Staff Sign In
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
