-- GlassPlate Production PostgreSQL / Supabase Schema
-- Run this in the Supabase SQL Editor when deploying with PostgreSQL/Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS platform_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  platform_name TEXT NOT NULL DEFAULT 'GlassPlate',
  support_email TEXT NOT NULL DEFAULT 'support@glassplate.app',
  default_currency TEXT NOT NULL DEFAULT 'USD',
  tax_rate_percent DOUBLE PRECISION NOT NULL DEFAULT 8.5,
  service_fee_percent DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  allow_self_registration INTEGER NOT NULL DEFAULT 1,
  maintenance_mode INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_monthly DOUBLE PRECISION NOT NULL,
  max_tables INTEGER NOT NULL,
  max_menu_items INTEGER NOT NULL,
  features_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cuisine_type TEXT NOT NULL DEFAULT 'Contemporary',
  logo_url TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  opening_hours TEXT NOT NULL DEFAULT 'Mon-Sun: 11:00 AM - 11:00 PM',
  currency TEXT NOT NULL DEFAULT 'USD',
  tax_rate DOUBLE PRECISION NOT NULL DEFAULT 8.5,
  subscription_plan TEXT NOT NULL DEFAULT 'pro',
  subscription_status TEXT NOT NULL DEFAULT 'active',
  is_approved INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  owner_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'owner', 'kitchen', 'staff')),
  restaurant_id TEXT REFERENCES restaurants(id) ON DELETE CASCADE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'mobile')),
  target TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restaurant_tables (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  table_number TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 4,
  qr_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'reserved')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (restaurant_id, table_number)
);

CREATE TABLE IF NOT EXISTS menu_categories (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price DOUBLE PRECISION NOT NULL CHECK (price >= 0),
  image_url TEXT NOT NULL DEFAULT '',
  dietary_tags TEXT NOT NULL DEFAULT '',
  prep_time_mins INTEGER NOT NULL DEFAULT 15,
  is_available INTEGER NOT NULL DEFAULT 1,
  is_featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES restaurant_tables(id) ON DELETE RESTRICT,
  table_number TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Guest',
  customer_phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled')),
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('online', 'cash')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  subtotal DOUBLE PRECISION NOT NULL,
  tax_amount DOUBLE PRECISION NOT NULL,
  total_amount DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  preparing_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  item_name TEXT NOT NULL,
  unit_price DOUBLE PRECISION NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total DOUBLE PRECISION NOT NULL,
  special_instructions TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('online', 'cash')),
  provider TEXT NOT NULL DEFAULT 'cash_desk',
  transaction_ref TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  paid_by_name TEXT NOT NULL DEFAULT 'Guest',
  collected_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_restaurant ON users(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_tables_restaurant ON restaurant_tables(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_tables_qr ON restaurant_tables(qr_token);
CREATE INDEX IF NOT EXISTS idx_categories_restaurant ON menu_categories(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_items_restaurant ON menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON orders(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_restaurant ON payments(restaurant_id);

-- ============================================================================
-- Restaurant-Wise Database Isolation (Row-Level Security)
-- ============================================================================
-- Enables RLS on all multi-tenant tables so public anon/publishable clients
-- cannot bypass restaurant isolation, while authenticated Postgres server
-- connections and scoped policies enforce restaurant_id boundaries.

ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Public read-only policies for active storefronts & customer QR menu browsing
DROP POLICY IF EXISTS public_read_plans ON subscription_plans;
CREATE POLICY public_read_plans ON subscription_plans
  FOR SELECT USING (is_active = 1);

DROP POLICY IF EXISTS public_read_active_restaurants ON restaurants;
CREATE POLICY public_read_active_restaurants ON restaurants
  FOR SELECT USING (is_active = 1 AND is_approved = 1 AND subscription_status <> 'suspended');

DROP POLICY IF EXISTS public_read_active_tables ON restaurant_tables;
CREATE POLICY public_read_active_tables ON restaurant_tables
  FOR SELECT USING (is_active = 1);

DROP POLICY IF EXISTS public_read_active_categories ON menu_categories;
CREATE POLICY public_read_active_categories ON menu_categories
  FOR SELECT USING (is_active = 1);

DROP POLICY IF EXISTS public_read_menu_items ON menu_items;
CREATE POLICY public_read_menu_items ON menu_items
  FOR SELECT USING (true);

-- Tenant-scoped policies when using Supabase Auth JWT claims (restaurant_id)
DROP POLICY IF EXISTS tenant_manage_tables ON restaurant_tables;
CREATE POLICY tenant_manage_tables ON restaurant_tables
  FOR ALL USING (restaurant_id = current_setting('request.jwt.claims', true)::jsonb->>'restaurant_id');

DROP POLICY IF EXISTS tenant_manage_categories ON menu_categories;
CREATE POLICY tenant_manage_categories ON menu_categories
  FOR ALL USING (restaurant_id = current_setting('request.jwt.claims', true)::jsonb->>'restaurant_id');

DROP POLICY IF EXISTS tenant_manage_items ON menu_items;
CREATE POLICY tenant_manage_items ON menu_items
  FOR ALL USING (restaurant_id = current_setting('request.jwt.claims', true)::jsonb->>'restaurant_id');

DROP POLICY IF EXISTS tenant_manage_orders ON orders;
CREATE POLICY tenant_manage_orders ON orders
  FOR ALL USING (restaurant_id = current_setting('request.jwt.claims', true)::jsonb->>'restaurant_id');

DROP POLICY IF EXISTS tenant_manage_payments ON payments;
CREATE POLICY tenant_manage_payments ON payments
  FOR ALL USING (restaurant_id = current_setting('request.jwt.claims', true)::jsonb->>'restaurant_id');
