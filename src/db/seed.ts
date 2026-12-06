import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { rawDb } from "./client.ts";

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingSettings = await rawDb.get<{ id: number }>(
    "SELECT id FROM platform_settings WHERE id = 1"
  );
  if (existingSettings) {
    return;
  }

  // 1. Platform Settings
  await rawDb.run(
    `INSERT INTO platform_settings (id, platform_name, support_email, default_currency, tax_rate_percent, service_fee_percent, allow_self_registration, maintenance_mode)
     VALUES (1, 'GlassPlate', 'concierge@glassplate.app', 'USD', 8.5, 0, 1, 0)`
  );

  // 2. Subscription Plans
  const plans = [
    {
      id: "plan_starter",
      code: "starter",
      name: "Starter Bistro",
      price: 29,
      tables: 12,
      items: 60,
      features: ["Up to 12 QR Tables", "60 Menu Items", "Kitchen Display System", "Cash & Online Payments"],
    },
    {
      id: "plan_pro",
      code: "pro",
      name: "Pro Dining",
      price: 79,
      tables: 50,
      items: 300,
      features: ["Up to 50 QR Tables", "300 Menu Items", "Real-Time KDS & Staff App", "Full Revenue Analytics & CSV"],
    },
    {
      id: "plan_enterprise",
      code: "enterprise",
      name: "Hotel & Resort",
      price: 199,
      tables: 250,
      items: 2000,
      features: ["250+ Rooms & Tables", "Unlimited Menus", "Priority Multi-Kitchen Routing", "Dedicated Concierge SLA"],
    },
  ];
  for (const p of plans) {
    await rawDb.run(
      `INSERT INTO subscription_plans (id, code, name, price_monthly, max_tables, max_menu_items, features_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [p.id, p.code, p.name, p.price, p.tables, p.items, JSON.stringify(p.features)]
    );
  }

  const demoPasswordHash = await bcrypt.hash("Demo1234!", 10);
  const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || "admin@glassplate.app").trim().toLowerCase();
  const superAdminName = (process.env.SUPER_ADMIN_NAME || "Elena Vance (Super Admin)").trim();
  const superAdminHash = process.env.SUPER_ADMIN_PASSWORD
    ? await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 10)
    : demoPasswordHash;

  // 3. Super Admin
  await rawDb.run(
    `INSERT INTO users (id, email, password_hash, full_name, role, restaurant_id, is_active)
     VALUES ('usr_superadmin', ?, ?, ?, 'super_admin', NULL, 1)`,
    [superAdminEmail, superAdminHash, superAdminName]
  );

  // 4. Restaurant 1: Lumiere Sky Lounge & Hotel
  const r1Id = "rest_lumiere";
  const r1OwnerId = "usr_lumiere_owner";
  await rawDb.run(
    `INSERT INTO restaurants (id, slug, name, tagline, description, cuisine_type, logo_url, cover_url, phone, email, address, city, country, opening_hours, currency, tax_rate, subscription_plan, subscription_status, is_approved, is_active, owner_id)
     VALUES (?, 'lumiere-sky-bistro', 'Lumiere Sky Bistro & Hotel', 'Elevated coastal dining & rooftop cocktails', 'Perched on the 24th floor of The Lumiere Grand Hotel, offering wood-fired seafood, handmade pasta, and botanical zero-proof elixirs.', 'Modern Coastal & Grill', '/images/dishes/steak.svg', '/images/dishes/salmon.svg', '+1 (415) 890-4410', 'dining@lumieresky.com', '880 Embarcadero Skyway, Suite 2400', 'San Francisco', 'USA', 'Mon–Sun: 7:00 AM – 11:30 PM', 'USD', 8.5, 'enterprise', 'active', 1, 1, ?)`,
    [r1Id, r1OwnerId]
  );

  await rawDb.run(
    `INSERT INTO users (id, email, phone, password_hash, full_name, role, restaurant_id, is_active) VALUES
     (?, 'owner@lumiere.app', '+14158904410', ?, 'Marcus Sterling', 'owner', ?, 1),
     ('usr_lumiere_kitchen', 'kitchen@lumiere.app', '+14158904411', ?, 'Chef Yuki Tanaka', 'kitchen', ?, 1),
     ('usr_lumiere_staff', 'staff@lumiere.app', '+14158904412', ?, 'Sofia Morales', 'staff', ?, 1)`,
    [r1OwnerId, demoPasswordHash, r1Id, demoPasswordHash, r1Id, demoPasswordHash, r1Id]
  );

  // Tables for Restaurant 1
  const r1Tables = [
    { id: "tbl_lum_1", num: "T-01", label: "Skyline Window", cap: 2, token: "lum-t01-sky", status: "occupied" },
    { id: "tbl_lum_2", num: "T-02", label: "Terrace Lounge", cap: 4, token: "lum-t02-terrace", status: "available" },
    { id: "tbl_lum_3", num: "T-03", label: "Chef Counter", cap: 4, token: "lum-t03-chef", status: "occupied" },
    { id: "tbl_lum_4", num: "VIP-01", label: "Private Glass Pod", cap: 8, token: "lum-vip01-pod", status: "reserved" },
    { id: "tbl_lum_5", num: "RM-402", label: "Hotel Suite 402", cap: 2, token: "lum-rm402-suite", status: "available" },
  ];
  for (const t of r1Tables) {
    await rawDb.run(
      `INSERT INTO restaurant_tables (id, restaurant_id, table_number, label, capacity, qr_token, status, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [t.id, r1Id, t.num, t.label, t.cap, t.token, t.status]
    );
  }

  // Categories for Restaurant 1
  const r1Cats = [
    { id: "cat_lum_starters", name: "Small Plates", desc: "Artisanal starters & raw bar", sort: 1 },
    { id: "cat_lum_mains", name: "Signature Mains", desc: "Wood-fired & chef classics", sort: 2 },
    { id: "cat_lum_drinks", name: "Elixirs & Coffee", desc: "Craft beverages & espresso", sort: 3 },
    { id: "cat_lum_desserts", name: "Patisserie", desc: "Handcrafted desserts", sort: 4 },
  ];
  for (const c of r1Cats) {
    await rawDb.run(
      `INSERT INTO menu_categories (id, restaurant_id, name, description, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [c.id, r1Id, c.name, c.desc, c.sort]
    );
  }

  // Items for Restaurant 1
  const r1Items = [
    {
      id: "itm_lum_1",
      cat: "cat_lum_starters",
      name: "Truffle Burrata Tartine",
      desc: "Creamy Pugliese burrata, shaved black truffle, charred sourdough, wildflower honey.",
      price: 18.5,
      img: "/images/dishes/salad.svg",
      tags: "Vegetarian",
      prep: 10,
      featured: 1,
    },
    {
      id: "itm_lum_2",
      cat: "cat_lum_starters",
      name: "Yuzu Hamachi Crudo",
      desc: "Line-caught yellowtail, white soy yuzu vinaigrette, crispy shallots, micro shiso.",
      price: 22.0,
      img: "/images/dishes/salmon.svg",
      tags: "Gluten-Free",
      prep: 8,
      featured: 1,
    },
    {
      id: "itm_lum_3",
      cat: "cat_lum_mains",
      name: "Miso-Glazed King Salmon",
      desc: "Crispy skin Ora King salmon, forbidden rice, charred broccolini, ginger dashi.",
      price: 36.0,
      img: "/images/dishes/salmon.svg",
      tags: "Gluten-Free,High-Protein",
      prep: 18,
      featured: 1,
    },
    {
      id: "itm_lum_4",
      cat: "cat_lum_mains",
      name: "Wagyu Ribeye & Bone Marrow",
      desc: "10oz A5 seared ribeye, roasted garlic jus, truffle pomme puree.",
      price: 64.0,
      img: "/images/dishes/steak.svg",
      tags: "Chef Special",
      prep: 22,
      featured: 1,
    },
    {
      id: "itm_lum_5",
      cat: "cat_lum_mains",
      name: "Saffron Lobster Tagliolini",
      desc: "Fresh egg pasta, butter-poached Maine lobster, Calabrian chili, preserved lemon.",
      price: 42.0,
      img: "/images/dishes/pasta.svg",
      tags: "Signature",
      prep: 16,
      featured: 0,
    },
    {
      id: "itm_lum_6",
      cat: "cat_lum_mains",
      name: "Artisan Smash Burger",
      desc: "Dry-aged double patty, aged Gruyere, caramelized onion jam, brioche, rosemary fries.",
      price: 24.5,
      img: "/images/dishes/burger.svg",
      tags: "Popular",
      prep: 14,
      featured: 0,
    },
    {
      id: "itm_lum_7",
      cat: "cat_lum_drinks",
      name: "Midnight Yuzu Spritz",
      desc: "Sparkling botanical tonic, fresh Japanese yuzu, butterfly pea blossom, rosemary.",
      price: 13.0,
      img: "/images/dishes/drink.svg",
      tags: "Zero-Proof,Vegan",
      prep: 4,
      featured: 1,
    },
    {
      id: "itm_lum_8",
      cat: "cat_lum_desserts",
      name: "Valrhona Lava Sphere",
      desc: "70% dark chocolate dome, salted caramel core, Tahitian vanilla bean gelato.",
      price: 16.0,
      img: "/images/dishes/dessert.svg",
      tags: "Vegetarian",
      prep: 12,
      featured: 0,
    },
  ];
  for (let i = 0; i < r1Items.length; i++) {
    const it = r1Items[i];
    await rawDb.run(
      `INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price, image_url, dietary_tags, prep_time_mins, is_available, is_featured, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [it.id, r1Id, it.cat, it.name, it.desc, it.price, it.img, it.tags, it.prep, it.featured, i + 1]
    );
  }

  // 5. Restaurant 2: Verdant Kitchen & Garden (proving multi-restaurant isolation)
  const r2Id = "rest_verdant";
  const r2OwnerId = "usr_verdant_owner";
  await rawDb.run(
    `INSERT INTO restaurants (id, slug, name, tagline, description, cuisine_type, logo_url, cover_url, phone, email, address, city, country, opening_hours, currency, tax_rate, subscription_plan, subscription_status, is_approved, is_active, owner_id)
     VALUES (?, 'verdant-kitchen', 'Verdant Kitchen & Cafe', 'Farm-to-table bowls, wood-fired pizzas & cold brew', 'Bright botanical dining room serving organic seasonal salads, sourdough pizzas, and specialty coffee.', 'Mediterranean & Cafe', '/images/dishes/salad.svg', '/images/dishes/pizza.svg', '+1 (212) 555-0194', 'hello@verdantkitchen.co', '142 Mercer Street', 'New York', 'USA', 'Mon–Sun: 8:00 AM – 10:00 PM', 'USD', 8.875, 'pro', 'active', 1, 1, ?)`,
    [r2Id, r2OwnerId]
  );

  await rawDb.run(
    `INSERT INTO users (id, email, password_hash, full_name, role, restaurant_id, is_active) VALUES
     (?, 'owner@verdant.app', ?, 'Liam Chen', 'owner', ?, 1),
     ('usr_verdant_kitchen', 'kitchen@verdant.app', ?, 'Chef Nora Patel', 'kitchen', ?, 1)`,
    [r2OwnerId, demoPasswordHash, r2Id, demoPasswordHash, r2Id]
  );

  await rawDb.run(
    `INSERT INTO restaurant_tables (id, restaurant_id, table_number, label, capacity, qr_token, status, is_active) VALUES
     ('tbl_ver_1', ?, 'A-01', 'Patio Table 1', 2, 'ver-a01-patio', 'available', 1),
     ('tbl_ver_2', ?, 'A-02', 'Garden Booth', 4, 'ver-a02-garden', 'available', 1)`,
    [r2Id, r2Id]
  );

  await rawDb.run(
    `INSERT INTO menu_categories (id, restaurant_id, name, description, sort_order, is_active) VALUES
     ('cat_ver_bowls', ?, 'Artisan Bowls & Pizzas', 'Organic seasonal mains', 1, 1),
     ('cat_ver_sips', ?, 'Specialty Coffee', 'Single-origin roasts', 2, 1)`,
    [r2Id, r2Id]
  );

  await rawDb.run(
    `INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price, image_url, dietary_tags, prep_time_mins, is_available, is_featured, sort_order) VALUES
     ('itm_ver_1', ?, 'cat_ver_bowls', 'Burrata & Fig Sourdough Pizza', '48-hour fermented crust, San Marzano tomato, fresh burrata, basil oil.', 21.0, '/images/dishes/pizza.svg', 'Vegetarian', 12, 1, 1, 1),
     ('itm_ver_2', ?, 'cat_ver_bowls', 'Harvest Quinoa Crunch Bowl', 'Roasted squash, avocado, crispy chickpeas, lemon tahini.', 17.5, '/images/dishes/salad.svg', 'Vegan,Gluten-Free', 9, 1, 1, 2),
     ('itm_ver_3', ?, 'cat_ver_sips', 'Oat Milk Matcha Cloud', 'Ceremonial Uji matcha whisked over chilled oat milk.', 7.5, '/images/dishes/drink.svg', 'Vegan', 3, 1, 0, 3)`,
    [r2Id, r2Id, r2Id]
  );

  // 6. Seed Realistic Orders + Payments for Lumiere (covering every status & recent 5 days for Analytics)
  const now = Date.now();
  const isoAt = (minsAgo: number) => new Date(now - minsAgo * 60000).toISOString();

  const seedOrders = [
    {
      id: "ord_seed_1",
      num: "ORD-1001",
      tableId: "tbl_lum_1",
      tableNum: "T-01",
      cust: "Ariana Blake",
      status: "preparing",
      payMethod: "online",
      payStatus: "paid",
      created: isoAt(11),
      accepted: isoAt(9),
      preparing: isoAt(6),
      ready: null,
      completed: null,
      items: [
        { itemId: "itm_lum_4", name: "Wagyu Ribeye & Bone Marrow", price: 64.0, qty: 1, note: "Medium rare" },
        { itemId: "itm_lum_7", name: "Midnight Yuzu Spritz", price: 13.0, qty: 2, note: "" },
      ],
    },
    {
      id: "ord_seed_2",
      num: "ORD-1002",
      tableId: "tbl_lum_3",
      tableNum: "T-03",
      cust: "Devon Brooks",
      status: "pending",
      payMethod: "cash",
      payStatus: "unpaid",
      created: isoAt(3),
      accepted: null,
      preparing: null,
      ready: null,
      completed: null,
      items: [
        { itemId: "itm_lum_3", name: "Miso-Glazed King Salmon", price: 36.0, qty: 1, note: "Extra ginger dashi" },
        { itemId: "itm_lum_1", name: "Truffle Burrata Tartine", price: 18.5, qty: 1, note: "" },
      ],
    },
    {
      id: "ord_seed_3",
      num: "ORD-1003",
      tableId: "tbl_lum_2",
      tableNum: "T-02",
      cust: "Chloe Park",
      status: "ready",
      payMethod: "online",
      payStatus: "paid",
      created: isoAt(24),
      accepted: isoAt(22),
      preparing: isoAt(18),
      ready: isoAt(2),
      completed: null,
      items: [
        { itemId: "itm_lum_5", name: "Saffron Lobster Tagliolini", price: 42.0, qty: 2, note: "" },
        { itemId: "itm_lum_8", name: "Valrhona Lava Sphere", price: 16.0, qty: 1, note: "Serve after mains" },
      ],
    },
    {
      id: "ord_seed_4",
      num: "ORD-1004",
      tableId: "tbl_lum_5",
      tableNum: "RM-402",
      cust: "Julian Mercer",
      status: "completed",
      payMethod: "online",
      payStatus: "paid",
      created: isoAt(180),
      accepted: isoAt(178),
      preparing: isoAt(170),
      ready: isoAt(155),
      completed: isoAt(148),
      items: [
        { itemId: "itm_lum_6", name: "Artisan Smash Burger", price: 24.5, qty: 2, note: "" },
        { itemId: "itm_lum_7", name: "Midnight Yuzu Spritz", price: 13.0, qty: 2, note: "" },
      ],
    },
    {
      id: "ord_seed_5",
      num: "ORD-1005",
      tableId: "tbl_lum_4",
      tableNum: "VIP-01",
      cust: "Priya Kapoor",
      status: "completed",
      payMethod: "cash",
      payStatus: "paid",
      created: isoAt(1440),
      accepted: isoAt(1436),
      preparing: isoAt(1430),
      ready: isoAt(1410),
      completed: isoAt(1400),
      items: [
        { itemId: "itm_lum_4", name: "Wagyu Ribeye & Bone Marrow", price: 64.0, qty: 2, note: "" },
        { itemId: "itm_lum_2", name: "Yuzu Hamachi Crudo", price: 22.0, qty: 2, note: "" },
        { itemId: "itm_lum_8", name: "Valrhona Lava Sphere", price: 16.0, qty: 2, note: "" },
      ],
    },
    {
      id: "ord_seed_6",
      num: "ORD-1006",
      tableId: "tbl_lum_1",
      tableNum: "T-01",
      cust: "Oliver Grant",
      status: "completed",
      payMethod: "online",
      payStatus: "paid",
      created: isoAt(2880),
      accepted: isoAt(2876),
      preparing: isoAt(2870),
      ready: isoAt(2852),
      completed: isoAt(2845),
      items: [
        { itemId: "itm_lum_3", name: "Miso-Glazed King Salmon", price: 36.0, qty: 2, note: "" },
        { itemId: "itm_lum_5", name: "Saffron Lobster Tagliolini", price: 42.0, qty: 1, note: "" },
      ],
    },
  ];

  for (const o of seedOrders) {
    const subtotal = o.items.reduce((acc, it) => acc + it.price * it.qty, 0);
    const tax = Number((subtotal * 0.085).toFixed(2));
    const total = Number((subtotal + tax).toFixed(2));

    await rawDb.run(
      `INSERT INTO orders (id, order_number, restaurant_id, table_id, table_number, customer_name, customer_phone, notes, status, payment_method, payment_status, subtotal, tax_amount, total_amount, created_at, updated_at, accepted_at, preparing_at, ready_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        o.id,
        o.num,
        r1Id,
        o.tableId,
        o.tableNum,
        o.cust,
        o.status,
        o.payMethod,
        o.payStatus,
        subtotal,
        tax,
        total,
        o.created,
        o.completed || o.ready || o.preparing || o.created,
        o.accepted,
        o.preparing,
        o.ready,
        o.completed,
      ]
    );

    for (const it of o.items) {
      await rawDb.run(
        `INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity, line_total, special_instructions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid("oi"), o.id, it.itemId, it.name, it.price, it.qty, Number((it.price * it.qty).toFixed(2)), it.note]
      );
    }

    await rawDb.run(
      `INSERT INTO payments (id, order_id, restaurant_id, method, provider, transaction_ref, amount, currency, status, paid_by_name, collected_by_user_id, created_at, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?)`,
      [
        uid("pay"),
        o.id,
        r1Id,
        o.payMethod,
        o.payMethod === "online" ? "glasspay_card" : "cash_desk",
        `TXN-${o.num.replace("ORD-", "")}`,
        total,
        o.payStatus === "paid" ? "succeeded" : "pending",
        o.cust,
        o.payMethod === "cash" && o.payStatus === "paid" ? "usr_lumiere_staff" : null,
        o.created,
        o.payStatus === "paid" ? o.created : null,
      ]
    );
  }
}

if (typeof require !== "undefined" && require.main === module) {
  import("./client").then(async ({ ensureDbReady }) => {
    await ensureDbReady();
    console.log("GlassPlate database seeded and ready.");
    process.exit(0);
  });
}
