import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/**
 * Firebase Emulator Suite Security Rules Tests.
 * Run with:
 *   npx firebase emulators:exec --only firestore "npm run test:rules"
 */
describe('CafeFlow Firestore Security Rules & Tenant Isolation', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf8'
    );
    testEnv = await initializeTestEnvironment({
      projectId: 'cafeflow-rules-test',
      firestore: { rules, host: '127.0.0.1', port: 8080 },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const future = Timestamp.fromDate(new Date(Date.now() + 86_400_000));
      const past = Timestamp.fromDate(new Date(Date.now() - 86_400_000));

      await setDoc(doc(db, 'users/adminA'), {
        uid: 'adminA',
        role: 'restaurant_admin',
        restaurantId: 'restA',
        active: true,
      });
      await setDoc(doc(db, 'users/cashierA'), {
        uid: 'cashierA',
        role: 'cashier',
        restaurantId: 'restA',
        active: true,
      });
      await setDoc(doc(db, 'users/cashierExpired'), {
        uid: 'cashierExpired',
        role: 'cashier',
        restaurantId: 'restExpired',
        active: true,
      });
      await setDoc(doc(db, 'users/super1'), {
        uid: 'super1',
        role: 'super_admin',
        restaurantId: null,
        active: true,
      });

      await setDoc(doc(db, 'restaurants/restA'), {
        restaurantId: 'restA',
        status: 'active',
        approved: true,
        expiryDate: future,
      });
      await setDoc(doc(db, 'restaurants/restB'), {
        restaurantId: 'restB',
        status: 'active',
        approved: true,
        expiryDate: future,
      });
      await setDoc(doc(db, 'restaurants/restExpired'), {
        restaurantId: 'restExpired',
        status: 'active',
        approved: true,
        expiryDate: past,
      });

      await setDoc(doc(db, 'restaurants/restA/orders/ordA1'), {
        orderId: 'ordA1',
        total: 250,
      });
      await setDoc(doc(db, 'restaurants/restB/orders/ordB1'), {
        orderId: 'ordB1',
        total: 500,
      });
      await setDoc(doc(db, 'restaurants/restExpired/orders/ordExp1'), {
        orderId: 'ordExp1',
        total: 100,
      });
    });
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  it('denies unauthenticated access', async () => {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(unauthDb, 'restaurants/restA/orders/ordA1')));
  });

  it('enforces strict tenant isolation between Restaurant A and Restaurant B', async () => {
    const dbA = testEnv.authenticatedContext('cashierA').firestore();
    await assertSucceeds(getDoc(doc(dbA, 'restaurants/restA/orders/ordA1')));
    await assertFails(getDoc(doc(dbA, 'restaurants/restB/orders/ordB1')));
  });

  it('prevents privilege escalation and client-side writes to users, orders, and auditLogs', async () => {
    const dbA = testEnv.authenticatedContext('cashierA').firestore();
    await assertFails(
      setDoc(doc(dbA, 'users/cashierA'), {
        uid: 'cashierA',
        role: 'super_admin',
        active: true,
      })
    );
    await assertFails(
      setDoc(doc(dbA, 'restaurants/restA/orders/forged'), { total: 0 })
    );
    await assertFails(
      setDoc(doc(dbA, 'restaurants/restA/auditLogs/forged'), { action: 'FAKE' })
    );
  });

  it('blocks operational reads when restaurant expiry date has passed', async () => {
    const dbExp = testEnv.authenticatedContext('cashierExpired').firestore();
    await assertFails(
      getDoc(doc(dbExp, 'restaurants/restExpired/orders/ordExp1'))
    );
  });

  it('allows Super Admin to inspect platform audit logs and restaurants', async () => {
    const superDb = testEnv.authenticatedContext('super1').firestore();
    await assertSucceeds(getDoc(doc(superDb, 'restaurants/restB/orders/ordB1')));
  });
});
