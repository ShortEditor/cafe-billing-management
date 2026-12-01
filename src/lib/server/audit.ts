import { getAdminDb } from '@/lib/firebase/admin';
import type { AppNotification, AuditLog, UserRole } from '@/types';

export async function writeRestaurantAuditLog(
  restaurantId: string,
  params: {
    actorUid: string;
    actorRole: UserRole | 'system' | 'public';
    actorName?: string;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  const db = getAdminDb();
  const ref = db
    .collection('restaurants')
    .doc(restaurantId)
    .collection('auditLogs')
    .doc();

  const log: AuditLog = {
    logId: ref.id,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    actorName: params.actorName,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    details: params.details ?? {},
    timestamp: new Date().toISOString(),
  };

  await ref.set(log);
}

export async function writePlatformAuditLog(params: {
  actorUid: string;
  actorRole: UserRole | 'system' | 'public';
  actorName?: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const db = getAdminDb();
  const ref = db.collection('platformAuditLogs').doc();

  const log: AuditLog = {
    logId: ref.id,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    actorName: params.actorName,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    details: params.details ?? {},
    timestamp: new Date().toISOString(),
  };

  await ref.set(log);
}

export async function createNotification(
  restaurantId: string,
  params: {
    recipientUid: string;
    recipientRole?: UserRole | 'all';
    type: string;
    title: string;
    message: string;
    relatedOrderId?: string | null;
  }
): Promise<void> {
  const db = getAdminDb();
  const ref = db
    .collection('restaurants')
    .doc(restaurantId)
    .collection('notifications')
    .doc();

  const notification: AppNotification = {
    notificationId: ref.id,
    recipientUid: params.recipientUid,
    recipientRole: params.recipientRole ?? 'all',
    type: params.type,
    title: params.title,
    message: params.message,
    relatedOrderId: params.relatedOrderId ?? null,
    read: false,
    createdAt: new Date().toISOString(),
  };

  await ref.set(notification);
}
