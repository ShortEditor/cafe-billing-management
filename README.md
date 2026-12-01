# CafeFlow — Multi-Tenant Cafe & Restaurant Management Platform

CafeFlow is a full-stack, multi-tenant POS, Kitchen Display System (KDS), Captain Service, Billing, and Restaurant Lifecycle platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui-style Radix components**, **Zustand**, **TanStack Query**, **Zod**, and **Firebase (Auth, Firestore, Storage, Admin SDK)**.

## Core Features

- **Multi-Tenant Architecture & Isolation**: Every restaurant has isolated subcollections (`staff`, `menuCategories`, `menuItems`, `tables`, `orders`, `kots`, `bills`, `payments`, `notifications`, `auditLogs`) enforced by both Firestore Security Rules and server-side Firebase Admin SDK verification.
- **5 Role-Based Dashboards**:
  - **Super Admin (`/super-admin`)**: Approve/reject registrations, activate, suspend, reactivate, manage expiry dates, platform reports, platform audit logs, and global settings.
  - **Restaurant Admin (`/admin`)**: Dashboard KPIs & sales trends, Menu & Category management (with variants, modifiers & Firebase Storage image uploads), Table management, Staff provisioning, Orders, Reports (daily/weekly/monthly/custom), Audit logs, and Restaurant settings.
  - **Cashier POS (`/pos`)**: Fast category/menu grid, modifiers/variants modal, draft orders (no KOT generated), order submission (server-side pricing & KOT generation), live order modification with **immutable Amendment KOTs**, Billing (duplicate-proof), Manual Payments (`Cash`, `UPI`, `Card`, `Other`), and **58mm / 80mm / Standard Receipt Printing**.
  - **Kitchen Manager (`/kitchen`)**: Real-time Firestore-synced Kitchen Display System (`New → Accepted → Preparing → Ready`), item-level ready toggles, unavailable item rejection, and Amendment/Cancellation KOT highlights.
  - **Captain (`/captain`)**: Real-time ready-order queue (`Ready → Assigned → Delivered`), table status overview, and delivery confirmation.
- **Server-Side Security & Expiry Enforcement**: All mutations execute through verified API routes using `firebase-admin`. Restaurant expiry and suspension are enforced server-side and in `firestore.rules`.

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Firebase Client and Admin SDK credentials:

```bash
cp .env.example .env.local
```

### 3. (Optional) Run with Firebase Emulator Suite

Make sure Java (JDK 11+) and Firebase CLI (`npm i -g firebase-tools`) are installed, then set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` and run:

```bash
firebase emulators:start
```

### 4. Seed Initial Super Admin & Demo Restaurant

```bash
npm run seed
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Testing & Verification

```bash
npm run typecheck
npm run lint
npm run test
```

To run Firestore Security Rules tests against the Firebase Emulator:

```bash
firebase emulators:exec --only firestore "npm run test:rules"
```

## Deployment (Vercel + Firebase)

1. Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules` to Firebase:
   ```bash
   firebase deploy --only firestore,storage
   ```
2. Deploy the Next.js app to Vercel and configure all `.env.example` variables in Vercel Project Settings.
