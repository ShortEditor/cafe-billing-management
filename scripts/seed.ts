import fs from 'node:fs';
import path from 'node:path';
import { getAdminAuth, getAdminDb } from '../src/lib/firebase/admin';
import { DEFAULT_RESTAURANT_ID } from '../src/lib/constants';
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

async function ensureAuthUser(
  email: string,
  password: string,
  displayName: string
) {
  const auth = getAdminAuth();
  const existing = await auth.getUserByEmail(email).catch(() => null);
  if (existing) return existing;
  return auth.createUser({ email, password, displayName });
}

async function seed() {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const now = new Date().toISOString();
  const cafeId = DEFAULT_RESTAURANT_ID;

  // 1. Seed Super Admin (owns and manages the entire single cafe & staff)
  const superAdminEmail =
    process.env.SEED_SUPER_ADMIN_EMAIL || 'superadmin@cafeflow.app';
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD || 'SuperAdmin@123';

  const superUser = await ensureAuthUser(
    superAdminEmail,
    superAdminPassword,
    'Cafe Super Admin'
  );
  await auth.setCustomUserClaims(superUser.uid, {
    role: 'super_admin',
    restaurantId: cafeId,
  });

  const superProfile: UserProfile = {
    uid: superUser.uid,
    name: 'Cafe Super Admin',
    email: superAdminEmail,
    phone: '+91 90000 00000',
    role: 'super_admin',
    restaurantId: cafeId,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection('users').doc(superUser.uid).set(superProfile, { merge: true });

  const platformSettings: PlatformSettings = {
    id: 'default',
    platformName: 'CafeFlow',
    defaultTrialDays: 3650,
    autoApproveRestaurants: true,
    supportEmail: 'support@cafeflow.app',
    maintenanceMode: false,
    updatedAt: now,
  };
  await db
    .collection('platformSettings')
    .doc('default')
    .set(platformSettings, { merge: true });

  // 2. Seed Single Cafe Document
  const restaurant: Restaurant = {
    restaurantId: cafeId,
    restaurantName: 'Roast House Cafe',
    ownerUid: superUser.uid,
    ownerName: 'Cafe Super Admin',
    email: superAdminEmail,
    phone: '+91 98765 43210',
    address: '100 Feet Road, Indiranagar, Bengaluru',
    logoUrl: null,
    status: 'active',
    approved: true,
    rejectionReason: null,
    suspensionReason: null,
    expiryDate: null,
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
  const restRef = db.collection('restaurants').doc(cafeId);
  await restRef.set(restaurant, { merge: true });

  // 3. Seed Staff Accounts (Manager, Cashier, Kitchen Manager, Captain)
  const staffSeeds: Array<{
    email: string;
    password: string;
    name: string;
    phone: string;
    role: StaffMember['role'];
  }> = [
    {
      email: 'manager@cafeflow.app',
      password: 'Staff@123',
      name: 'Maya Verma',
      phone: '+91 98765 11111',
      role: 'restaurant_admin',
    },
    {
      email: 'cashier@cafeflow.app',
      password: 'Staff@123',
      name: 'Rohan Nair',
      phone: '+91 98765 22222',
      role: 'cashier',
    },
    {
      email: 'kitchen@cafeflow.app',
      password: 'Staff@123',
      name: 'Chef Kabir',
      phone: '+91 98765 33333',
      role: 'kitchen_manager',
    },
    {
      email: 'captain@cafeflow.app',
      password: 'Staff@123',
      name: 'Ananya Rao',
      phone: '+91 98765 44444',
      role: 'captain',
    },
  ];

  for (const s of staffSeeds) {
    const u = await ensureAuthUser(s.email, s.password, s.name);
    await auth.setCustomUserClaims(u.uid, {
      role: s.role,
      restaurantId: cafeId,
    });
    const profile: UserProfile = {
      uid: u.uid,
      name: s.name,
      email: s.email,
      phone: s.phone,
      role: s.role,
      restaurantId: cafeId,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    const staffDoc: StaffMember = {
      uid: u.uid,
      name: s.name,
      email: s.email,
      phone: s.phone,
      role: s.role,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection('users').doc(u.uid).set(profile, { merge: true });
    await restRef.collection('staff').doc(u.uid).set(staffDoc, { merge: true });
  }

  // 3b. Seed a demo Customer account
  const custEmail = 'customer@cafeflow.app';
  const custUser = await ensureAuthUser(custEmail, 'Customer@123', 'Aarav Guest');
  await auth.setCustomUserClaims(custUser.uid, {
    role: 'customer',
    restaurantId: cafeId,
  });
  await db.collection('users').doc(custUser.uid).set(
    {
      uid: custUser.uid,
      name: 'Aarav Guest',
      email: custEmail,
      phone: '+91 98765 55555',
      role: 'customer',
      restaurantId: cafeId,
      active: true,
      createdAt: now,
      updatedAt: now,
    } satisfies UserProfile,
    { merge: true }
  );

  // 4. Seed Menu Categories, Items & Tables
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

  console.log('Seed completed successfully (Single Cafe Mode):');
  console.log(`  Super Admin (/super-admin/login): ${superAdminEmail} / ${superAdminPassword}`);
  console.log(`  Customer (/customer/login): ${custEmail} / Customer@123`);
  console.log('  Staff Login (/login):');
  for (const s of staffSeeds) {
    console.log(`    ${s.role}: ${s.email} / ${s.password}`);
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
