export type UserRole = "super_admin" | "owner" | "kitchen" | "staff";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export type PaymentMethod = "online" | "cash";
export type PaymentStatus = "unpaid" | "paid" | "refunded";
export type TableStatus = "available" | "occupied" | "reserved";
export type SubscriptionPlan = "starter" | "pro" | "enterprise";
export type SubscriptionStatus = "active" | "trial" | "past_due" | "suspended";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  restaurantId: string | null;
  restaurantSlug?: string | null;
  restaurantName?: string | null;
}

export interface PlatformSettings {
  id: number;
  platform_name: string;
  support_email: string;
  default_currency: string;
  tax_rate_percent: number;
  service_fee_percent: number;
  allow_self_registration: number;
  maintenance_mode: number;
  updated_at: string;
}

export interface SubscriptionPlanRecord {
  id: string;
  code: SubscriptionPlan;
  name: string;
  price_monthly: number;
  max_tables: number;
  max_menu_items: number;
  features_json: string;
  is_active: number;
}

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  cuisine_type: string;
  logo_url: string;
  cover_url: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  country: string;
  opening_hours: string;
  currency: string;
  tax_rate: number;
  subscription_plan: SubscriptionPlan;
  subscription_status: SubscriptionStatus;
  is_approved: number;
  is_active: number;
  owner_id: string | null;
  created_at: string;
}

export interface RestaurantTable {
  id: string;
  restaurant_id: string;
  table_number: string;
  label: string;
  capacity: number;
  qr_token: string;
  status: TableStatus;
  is_active: number;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: number;
  created_at: string;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  dietary_tags: string;
  prep_time_mins: number;
  is_available: number;
  is_featured: number;
  sort_order: number;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  special_instructions: string;
}

export interface Order {
  id: string;
  order_number: string;
  restaurant_id: string;
  table_id: string;
  table_number: string;
  customer_name: string;
  customer_phone: string;
  notes: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  items?: OrderItem[];
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  restaurant_id: string;
  method: PaymentMethod;
  provider: string;
  transaction_ref: string;
  amount: number;
  currency: string;
  status: "pending" | "succeeded" | "failed" | "refunded";
  paid_by_name: string;
  collected_by_user_id: string | null;
  created_at: string;
  paid_at: string | null;
}
