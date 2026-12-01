'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RoleGuard } from '@/components/layout/role-guard';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { apiFetch } from '@/lib/client/api';
import { formatDateTime } from '@/lib/utils';
import type { AuditLog } from '@/types';

export default function SuperAdminAuditLogsPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-audit-logs'],
    queryFn: () => apiFetch<{ logs: AuditLog[] }>('/api/super-admin/audit-logs'),
  });

  const logs = (data?.logs ?? []).filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.entityId.toLowerCase().includes(q) ||
      (l.actorName || '').toLowerCase().includes(q)
    );
  });

  return (
    <RoleGuard allowedRoles={['super_admin']} requireOperational={false}>
      <AppShell title="Platform Audit Logs">
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-base">Immutable Platform Events</CardTitle>
            <Input
              className="sm:w-72"
              placeholder="Filter by action, actor, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="py-8 text-center text-sm text-stone-500">
                Loading audit logs...
              </p>
            ) : logs.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">
                No audit logs recorded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
                      <th className="py-2.5 pr-4">Timestamp</th>
                      <th className="py-2.5 pr-4">Action</th>
                      <th className="py-2.5 pr-4">Actor</th>
                      <th className="py-2.5 pr-4">Entity</th>
                      <th className="py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {logs.map((log) => (
                      <tr key={log.logId}>
                        <td className="py-2.5 pr-4 text-xs text-stone-500 whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="outline">{log.action}</Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-xs">
                          <span className="font-medium text-stone-900">
                            {log.actorName || log.actorUid}
                          </span>{' '}
                          <span className="text-stone-400">({log.actorRole})</span>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-stone-600">
                          {log.entityType}:{log.entityId.slice(0, 8)}
                        </td>
                        <td className="py-2.5 text-xs text-stone-600 max-w-md truncate">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </AppShell>
    </RoleGuard>
  );
}
