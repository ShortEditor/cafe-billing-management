'use client';

import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useRealtimeNotifications } from '@/hooks/use-restaurant-realtime';
import { useAuth } from '@/providers/auth-provider';
import { apiFetch } from '@/lib/client/api';
import { formatTimeAgo } from '@/lib/utils';

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { data: notifications } = useRealtimeNotifications(user?.restaurantId);

  const visible = notifications.filter(
    (n) =>
      n.recipientUid === user?.uid ||
      n.recipientUid === 'all' ||
      n.recipientRole === user?.role
  );
  const unread = visible.filter((n) => !n.read);

  async function markAllRead() {
    if (unread.length === 0) return;
    try {
      await apiFetch('/api/restaurant/notifications', {
        method: 'PATCH',
        body: JSON.stringify({
          notificationIds: unread.map((n) => n.notificationId),
        }),
      });
    } catch {
      // Ignore silent read update errors
    }
  }

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative"
      >
        <Bell className="h-5 w-5 text-stone-600" />
        {unread.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-xl border border-stone-200 bg-white shadow-xl z-50">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Notifications</span>
              {unread.length > 0 && <Badge>{unread.length} new</Badge>}
            </div>
            {unread.length > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
            {visible.length === 0 ? (
              <p className="p-4 text-center text-xs text-stone-500">
                No notifications yet.
              </p>
            ) : (
              visible.slice(0, 15).map((n) => (
                <div
                  key={n.notificationId}
                  className={`px-4 py-3 text-sm ${
                    n.read ? 'bg-white' : 'bg-amber-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-stone-900">{n.title}</p>
                    <span className="text-[11px] text-stone-400 shrink-0">
                      {formatTimeAgo(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-600">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
