'use client';

import { Coffee } from 'lucide-react';
import { LoginPortalCard } from '@/components/auth/login-portal-card';

export default function CustomerLoginPage() {
  return (
    <LoginPortalCard
      title="Customer Sign In"
      description="Sign in to browse the menu, place dine-in or takeaway orders, and track your order live"
      portalLabel="Customer Portal"
      icon={Coffee}
      allowedRoles={['customer']}
      wrongPortalMessage="This portal is for cafe customers. Staff members should use the Staff Login."
      emailPlaceholder="you@example.com"
      allowGoogle={true}
      autoRegisterGoogleAsCustomer={true}
      registerLink={{
        prompt: 'New customer?',
        label: 'Create an account',
        href: '/customer/register',
      }}
    />
  );
}
