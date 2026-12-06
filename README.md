# GlassPlate — Multi-Restaurant QR Ordering & Management SaaS

A full-stack, multi-tenant QR Code restaurant ordering & management platform crafted with an Apple-inspired **Liquid Glass** (iOS / visionOS) design system, architected for **Render + Supabase PostgreSQL**.

## Architecture Overview
- **Frontend & SSR:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4
- **Backend & Real-Time:** Next.js Route Handlers (`/api/**`), JWT HTTP-only cookie auth (`jose` + `bcryptjs`), rate limiting, and Server-Sent Events (`/api/events`) for live Kitchen/Staff/Customer updates
- **Database:** Dual-mode SQL adapter (`src/db/client.ts`) — zero-config local SQLite (`data/glassplate.db`) locally, and automatic **Supabase PostgreSQL (`pg`)** in production when `DATABASE_URL` is set
- **Transactional Email:** Brevo REST API (`src/lib/email.ts`) for onboarding & password reset OTPs

## Core Modules
1. **Super Admin Control Center (`/admin`)**: Provision client restaurants, manage subscriptions & platform settings, inspect any tenant, and export full JSON backups.
2. **Restaurant Owner Studio (`/dashboard`)**: Manage venue details, menu categories & items, tables, dynamic QR codes (PNG download & print cards), team accounts, orders, and analytics (CSV export).
3. **Customer QR Ordering (`/r/[slug]/t/[qrToken]` & `/scan`)**: Auto-detects table via QR code, displays restaurant info, searchable menu, cart, online/cash checkout, and live order tracking.
4. **Kitchen Display System (`/kitchen`)**: Real-time SSE ticket queue with chime toggle and preparation state transitions.
5. **Staff Floor Dashboard (`/staff`)**: Live table occupancy controls, order serving, and cash collection.
6. **Password Recovery (`/forgot-password`)**: OTP password reset via both Email and Mobile Number.

## Local Development
```bash
npm install
npm run dev
```
The app initializes and seeds SQLite automatically at `data/glassplate.db` on startup.

## Render + Supabase Production Deployment
1. **Database (Supabase):**
   - Open your Supabase project **SQL Editor** and execute [`supabase/schema.sql`](supabase/schema.sql).
   - Copy your PostgreSQL connection string URI (`DATABASE_URL`).
2. **Push to GitHub (Secrets Safe):**
   - `.gitignore` automatically hides `.env*`, `data/`, `*.db`, `public/uploads/*`, and `*.tsbuildinfo`.
3. **Deploy on Render:**
   - Connect your GitHub repository in **Render** (uses [`render.yaml`](render.yaml) Blueprint or manual Web Service):
     - **Build Command:** `npm ci && npm run build`
     - **Start Command:** `npm run start`
     - **Health Check Path:** `/api/health`
   - Add Environment Variables in Render Dashboard:
     - `NODE_ENV=production`
     - `RENDER=true`
     - `AUTH_SECRET` (32+ random characters)
     - `DATABASE_URL` (your Supabase PostgreSQL URI)
     - `NEXT_PUBLIC_APP_URL` (`https://your-service.onrender.com`)
     - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
     - `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
