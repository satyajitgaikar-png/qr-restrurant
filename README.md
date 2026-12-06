# GlassPlate — Multi-Restaurant QR Ordering & Management SaaS

A full-stack, multi-tenant QR Code restaurant ordering & management platform crafted with an Apple-inspired **Liquid Glass** (iOS / visionOS) design system.

## Modules Included
1. **Super Admin Dashboard (`/admin`)**: Manage registered restaurants, subscriptions, platform users, and global settings.
2. **Restaurant Owner Studio (`/dashboard`)**: Manage venue details, menu categories & dishes (with image upload), tables, QR codes, orders, team accounts, and analytics.
3. **Customer QR Ordering (`/r/[slug]/t/[qrToken]` & `/scan`)**: Auto-detects table via QR code, displays full restaurant details, searchable menu, cart, online/cash checkout, and live SSE order status tracking.
4. **Kitchen Display System (`/kitchen`)**: Real-time order queue with sound alerts and one-tap preparation transitions.
5. **Staff Floor Dashboard (`/staff`)**: Live table occupancy grid, order serving, and cash payment collection.
6. **Dynamic QR Management**: Generates high-res PNG/SVG QR codes and print-ready table tent cards.
7. **Payment Management**: Integrated online checkout (`GlassPay`) and floor cash confirmation backed by a `payments` ledger.
8. **Reports & Analytics**: Revenue trends, popular dishes, payment breakdown, and CSV export.

## Demo Accounts (Password: `Demo1234!`)
- **Super Admin**: `admin@glassplate.app`
- **Owner (Lumiere Sky Bistro)**: `owner@lumiere.app`
- **Kitchen (Lumiere)**: `kitchen@lumiere.app`
- **Staff (Lumiere)**: `staff@lumiere.app`
- **Owner (Verdant Kitchen — 2nd Tenant)**: `owner@verdant.app`

## Local Setup & Run
```bash
npm install
npm run dev
```
The app initializes and seeds SQLite automatically at `data/glassplate.db` on startup—no external database daemon is required for local development.

## Production Deployment (Vercel + Supabase PostgreSQL)
1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the **Supabase SQL Editor**.
2. Push this repository to GitHub and import it into **Vercel**.
3. Configure Environment Variables in Vercel:
   - `DATABASE_URL`: Your Supabase PostgreSQL connection string (`postgresql://postgres:...@db.*.supabase.co:5432/postgres`)
   - `AUTH_SECRET`: A strong random 32+ character JWT secret
   - `NEXT_PUBLIC_APP_URL`: Your production domain (e.g. `https://glassplate.vercel.app`)
4. Deploy (`vercel --prod` or via GitHub integration).
