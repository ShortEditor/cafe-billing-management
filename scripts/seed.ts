import fs from 'node:fs';
import path from 'node:path';
import { getAdminAuth, getAdminDb } from '../src/lib/firebase/admin';
import type {
  MenuCategory,
  MenuItem,
  PlatformSettings,
  Restaurant,
  RestaurantTable,
  StaffMember,
  UserProfile,
} from '../src/types';

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile('.env');
loadEnvFile('.env.local');

async function seed() {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const now = new Date().toISOString();

  const superAdminEmail =
    process.env.SEED_SUPER_ADMIN_EMAIL || 'superadmin@cafeflow.app';
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD || 'SuperAdmin@123';

  let superUser = await auth.getUserByEmail(superAdminEmail).catch(() => null);
  if (!superUser) {
    superUser = await auth.createUser({
      email: superAdminEmail,
      password: superAdminPassword,
      displayName: 'Platform Super Admin',
    });
  }
  await auth.setCustomUserClaims(superUser.uid, { role: 'super_admin' });

  const superProfile: UserProfile = {
    uid: superUser.uid,
    name: 'Platform Super Admin',
    email: superAdminEmail,
    phone: '+91 90000 00000',
    role: 'super_admin',
    restaurantId: null,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection('users').doc(superUser.uid).set(superProfile, { merge: true });

  const platformSettings: PlatformSettings = {
    id: 'default',
    platformName: 'CafeFlow',
    defaultTrialDays: 30,
    autoApproveRestaurants: false,
    supportEmail: 'support@cafeflow.app',
    maintenanceMode: false,
    updatedAt: now,
  };
  await db
    .collection('platformSettings')
    .doc('default')
    .set(platformSettings, { merge: true });

  const demoRestId = 'demo-roast-house';
  const ownerEmail = 'owner@roasthouse.demo';
  let ownerUser = await auth.getUserByEmail(ownerEmail).catch(() => null);
  if (!ownerUser) {
    ownerUser = await auth.createUser({
      email: ownerEmail,
      password: 'Password@123',
      displayName: 'Maya Verma',
    });
  }
  await auth.setCustomUserClaims(ownerUser.uid, {
    role: 'restaurant_admin',
    restaurantId: demoRestId,
  });

  const expiry = new Date(Date.now() + 90 * 86_400_000).toISOString();
  const restaurant: Restaurant = {
    restaurantId: demoRestId,
    restaurantName: 'Roast House Cafe',
    ownerUid: ownerUser.uid,
    ownerName: 'Maya Verma',
    email: ownerEmail,
    phone: '+91 98765 43210',
    address: '100 Feet Road, Indiranagar, Bengaluru',
    logoUrl: null,
    status: 'active',
    approved: true,
    rejectionReason: null,
    suspensionReason: null,
    expiryDate: expiry,
    settings: {
      currency: 'INR',
      defaultTaxRate: 5,
      serviceChargeRate: 0,
      receiptHeader: 'Roast House Specialty Coffee',
      receiptFooter: 'Thank you for sipping with us!',
      allowOrderModification: true,
      autoAssignCaptain: false,
    },
    createdAt: now,
    updatedAt: now,
  };

  await db.collection('restaurants').doc(demoRestId).set(restaurant, { merge: true });
  await db.collection('users').doc(ownerUser.uid).set(
    {
      uid: ownerUser.uid,
      name: 'Maya Verma',
      email: ownerEmail,
      phone: '+91 98765 43210',
      role: 'restaurant_admin',
      restaurantId: demoRestId,
      active: true,
      createdAt: now,
      updatedAt: now,
    } satisfies UserProfile,
    { merge: true }
  );

  await db
    .collection('restaurants')
    .doc(demoRestId)
    .collection('staff')
    .doc(ownerUser.uid)
    .set(
      {
        uid: ownerUser.uid,
        name: 'Maya Verma',
        email: ownerEmail,
        phone: '+91 98765 43210',
        role: 'restaurant_admin',
        active: true,
        createdAt: now,
        updatedAt: now,
      } satisfies StaffMember,
      { merge: true }
    );

  const coffeeCat: MenuCategory = {
    categoryId: 'cat-coffee',
    name: 'Specialty Coffee',
    description: 'Freshly brewed espresso & pour-overs',
    displayOrder: 1,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  const foodCat: MenuCategory = {
    categoryId: 'cat-bakery',
    name: 'Artisan Bakery',
    description: 'Croissants, sourdough sandwiches & pastries',
    displayOrder: 2,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  const restRef = db.collection('restaurants').doc(demoRestId);
  await restRef.collection('menuCategories').doc(coffeeCat.categoryId).set(coffeeCat);
  await restRef.collection('menuCategories').doc(foodCat.categoryId).set(foodCat);

  const items: MenuItem[] = [
    {
      itemId: 'item-cappuccino',
      name: 'Cappuccino',
      description: 'Double espresso with velvety steamed milk',
      categoryId: coffeeCat.categoryId,
      imageUrl: null,
      price: 180,
      taxRate: 5,
      available: true,
      preparationTime: 6,
      variants: [
        { id: 'reg', name: 'Regular', price: 180 },
        { id: 'lrg', name: 'Large', price: 230 },
      ],
      modifiers: [
        { id: 'oat', name: 'Oat Milk', price: 45 },
        { id: 'shot', name: 'Extra Shot', price: 40 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      itemId: 'item-sandwich',
      name: 'Pesto Focaccia Sandwich',
      description: 'Grilled mozzarella, basil pesto & sun-dried tomatoes',
      categoryId: foodCat.categoryId,
      imageUrl: null,
      price: 290,
      taxRate: 5,
      available: true,
      preparationTime: 12,
      variants: [],
      modifiers: [{ id: 'cheese', name: 'Extra Mozzarella', price: 50 }],
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const item of items) {
    await restRef.collection('menuItems').doc(item.itemId).set(item);
  }

  for (let i = 1; i <= 6; i += 1) {
    const table: RestaurantTable = {
      tableId: `table-${i}`,
      tableName: `Table ${i}`,
      tableNumber: i,
      capacity: i <= 4 ? 4 : 6,
      status: 'available',
      active: true,
      currentOrderId: null,
      createdAt: now,
      updatedAt: now,
    };
    await restRef.collection('tables').doc(table.tableId).set(table);
  }

  console.log('Seed completed successfully:');
  console.log(`  Super Admin: ${superAdminEmail} / ${superAdminPassword}`);
  console.log(`  Demo Owner:  ${ownerEmail} / Password@123`);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
