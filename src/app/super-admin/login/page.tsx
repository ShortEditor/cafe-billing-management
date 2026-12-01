'use client';

import { ShieldCheck } from 'lucide-react';
import { LoginPortalCard } from '@/components/auth/login-portal-card';

export default function SuperAdminLoginPage() {
  return (
    <LoginPortalCard
      title="Platform Administration"
      description="Authorized Super Admin access only"
      portalLabel="Super Admin Console"
      icon={ShieldCheck}
      accentClassName="bg-stone-900 text-white"
      allowedRoles={['super_admin']}
      wrongPortalMessage="Access denied. This console is restricted to Platform Super Administrators."
      emailPlaceholder="superadmin@cafeflow.app"
      allowGoogle={false}
      allowGoogleRegistrationRedirect={false}
      showRegisterLink={false}
    />
  );
}
