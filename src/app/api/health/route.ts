import { NextResponse } from 'next/server';
import { isFirebaseConfigured } from '@/lib/firebase/client';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'cafeflow',
    firebaseClientConfigured: isFirebaseConfigured(),
    firebaseAdminConfigured: Boolean(
      process.env.FIREBASE_PROJECT_ID || process.env.FIRESTORE_EMULATOR_HOST
    ),
    timestamp: new Date().toISOString(),
  });
}
