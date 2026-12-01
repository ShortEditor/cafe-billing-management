'use client';

import { Users } from 'lucide-react';
import { LoginPortalCard } from '@/components/auth/login-portal-card';

export default function StaffLoginPage() {
  return (
    <LoginPortalCard
      title="Staff Sign In"
      description="Sign in to access POS, Kitchen Display (KDS), Captain Service, or Operations"
      portalLabel="Staff Workspace"
      icon={Users}
      allowedRoles={['restaurant_admin', 'cashier', 'kitchen_manager', 'captain']}
      wrongPortalMessage="Please use the Super Admin login console for administrator access."
      emailPlaceholder="staff@cafeflow.app"
      allowGoogle={true}
      allowGoogleRegistrationRedirect={false}
      showRegisterLink={false}
    />
  );
}
