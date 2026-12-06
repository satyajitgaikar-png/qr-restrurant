import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "glassplate-e2e-"));
const sqlitePath = path.join(tmpDir, "e2e.db");

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/api/public/restaurants`);
      if (res.ok) return;
    } catch {
      // waiting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not become ready in time.");
}

async function loginAs(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login should succeed for ${email}`);
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie, "Session cookie must be returned");
  const data = await res.json();
  return { cookie, user: data.user };
}

async function run() {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    env: {
      ...process.env,
      SQLITE_PATH: sqlitePath,
      AUTH_SECRET: "e2e-test-secret-minimum-32-characters-long",
      NODE_ENV: "production",
    },
    stdio: "pipe",
  });

  try {
    await waitForServer();
    console.log("E2E server ready.");

    // 1. Public QR resolution & restaurant list
    const restRes = await fetch(`${BASE}/api/public/restaurants`);
    const restJson = await restRes.json();
    assert.ok(restJson.restaurants.length >= 2);

    const qrRes = await fetch(`${BASE}/api/public/qr/lum-t01-sky`);
    assert.equal(qrRes.status, 200);
    const qrJson = await qrRes.json();
    assert.equal(qrJson.table.table_number, "T-01");
    assert.ok(qrJson.items.length >= 6);

    // 2. Customer places an ONLINE order and pays
    const ordRes = await fetch(`${BASE}/api/public/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        qrToken: "lum-t01-sky",
        customerName: "E2E Diner",
        paymentMethod: "online",
        items: [{ menuItemId: "itm_lum_1", quantity: 2 }],
      }),
    });
    assert.equal(ordRes.status, 201);
    const createdOrd = await ordRes.json();
    assert.equal(createdOrd.order.payment_status, "unpaid");

    const payRes = await fetch(`${BASE}/api/public/payments/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: createdOrd.order.id,
        cardHolderName: "E2E Diner",
        cardLast4: "4242",
        provider: "glasspay_card",
      }),
    });
    assert.equal(payRes.status, 200);
    const payJson = await payRes.json();
    assert.equal(payJson.order.payment_status, "paid");

    // 3. RBAC enforcement
    const unauthAdmin = await fetch(`${BASE}/api/admin/overview`);
    assert.equal(unauthAdmin.status, 401);

    const kitchenSession = await loginAs("kitchen@lumiere.app", "Demo1234!");
    const kitchenToAdmin = await fetch(`${BASE}/api/admin/overview`, {
      headers: { Cookie: kitchenSession.cookie },
    });
    assert.equal(kitchenToAdmin.status, 403);

    // 4. Kitchen KDS advances order: pending -> accepted -> preparing -> ready
    for (const status of ["accepted", "preparing", "ready"]) {
      const kRes = await fetch(`${BASE}/api/restaurant/orders/${createdOrd.order.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: kitchenSession.cookie,
        },
        body: JSON.stringify({ status }),
      });
      assert.equal(kRes.status, 200);
      assert.equal((await kRes.json()).order.status, status);
    }

    // 5. Staff marks order completed & collects cash on a cash order
    const staffSession = await loginAs("staff@lumiere.app", "Demo1234!");
    const servedRes = await fetch(`${BASE}/api/restaurant/orders/${createdOrd.order.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: staffSession.cookie,
      },
      body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(servedRes.status, 200);

    const cashOrdRes = await fetch(`${BASE}/api/public/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        qrToken: "lum-t02-terrace",
        customerName: "Cash Guest",
        paymentMethod: "cash",
        items: [{ menuItemId: "itm_lum_7", quantity: 1 }],
      }),
    });
    const cashOrd = await cashOrdRes.json();
    const collectRes = await fetch(
      `${BASE}/api/restaurant/orders/${cashOrd.order.id}/collect-cash`,
      {
        method: "POST",
        headers: { Cookie: staffSession.cookie },
      }
    );
    assert.equal(collectRes.status, 200);
    assert.equal((await collectRes.json()).order.payment_status, "paid");

    // 6. Owner creates table, generates QR PNG/SVG, adds dish, checks analytics CSV
    const ownerSession = await loginAs("owner@lumiere.app", "Demo1234!");
    const tblRes = await fetch(`${BASE}/api/restaurant/tables`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerSession.cookie,
      },
      body: JSON.stringify({ table_number: "PATIO-9", label: "Sunset", capacity: 4 }),
    });
    assert.equal(tblRes.status, 201);
    const createdTbl = (await tblRes.json()).table;

    const qrGenRes = await fetch(`${BASE}/api/restaurant/qr/${createdTbl.id}`, {
      headers: { Cookie: ownerSession.cookie },
    });
    assert.equal(qrGenRes.status, 200);
    const qrGenJson = await qrGenRes.json();
    assert.ok(qrGenJson.pngDataUrl.startsWith("data:image/png;base64,"));
    assert.ok(qrGenJson.svg.includes("<svg"));

    const csvRes = await fetch(`${BASE}/api/restaurant/analytics?format=csv`, {
      headers: { Cookie: ownerSession.cookie },
    });
    assert.equal(csvRes.status, 200);
    assert.ok((await csvRes.text()).includes("OrderNumber,Table,Customer"));

    // 7. Super Admin overview & settings
    const adminSession = await loginAs("admin@glassplate.app", "Demo1234!");
    const adminOverview = await fetch(`${BASE}/api/admin/overview`, {
      headers: { Cookie: adminSession.cookie },
    });
    assert.equal(adminOverview.status, 200);
    const adminJson = await adminOverview.json();
    assert.ok(adminJson.summary.totalRestaurants >= 2);

    // Super Admin provisions a new client restaurant & downloads backup JSON
    const provRes = await fetch(`${BASE}/api/admin/restaurants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminSession.cookie,
      },
      body: JSON.stringify({
        restaurantName: "Saffron Palace",
        ownerName: "Aarav Mehta",
        ownerEmail: "aarav@saffronpalace.com",
        ownerPhone: "+919876543210",
        ownerPassword: "ClientPass2026!",
        city: "Pune",
        subscriptionPlan: "enterprise",
      }),
    });
    assert.equal(provRes.status, 201);

    const backupRes = await fetch(`${BASE}/api/admin/export`, {
      headers: { Cookie: adminSession.cookie },
    });
    assert.equal(backupRes.status, 200);
    const backupJson = await backupRes.json();
    assert.ok(Array.isArray(backupJson.restaurants));
    assert.ok(Array.isArray(backupJson.orders));

    // 8. Weak password rejected & valid New Restaurant Registration succeeds
    const weakRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Weak Test",
        email: "weak@test.com",
        password: "password",
        restaurantName: "Weak Bistro",
      }),
    });
    assert.equal(weakRegRes.status, 400);

    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Nadia Fox",
        email: "nadia@obsidianbistro.com",
        password: "Password123!",
        restaurantName: "Obsidian Bistro",
        cuisineType: "Nordic",
        city: "Seattle",
        subscriptionPlan: "pro",
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.user.role, "owner");
    assert.equal(regJson.restaurantSlug, "obsidian-bistro");

    // 9. Restaurant-wise tenant isolation: Lumiere owner cannot read or edit Verdant data
    const crossProfRes = await fetch(`${BASE}/api/restaurant/profile?restaurantId=rest_verdant`, {
      headers: { Cookie: ownerSession.cookie },
    });
    assert.equal(crossProfRes.status, 200);
    assert.equal((await crossProfRes.json()).restaurant.id, "rest_lumiere");

    const crossEditRes = await fetch(`${BASE}/api/restaurant/menu/itm_ver_1`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerSession.cookie,
      },
      body: JSON.stringify({ price: 0.01 }),
    });
    assert.equal(crossEditRes.status, 404);

    // 10. Super Admin credential update (private Super Admin setup)
    const chgRes = await fetch(`${BASE}/api/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminSession.cookie,
      },
      body: JSON.stringify({
        currentPassword: "Demo1234!",
        newEmail: "private.admin@glassplate.app",
        newPassword: "PrivateAdmin2026!",
      }),
    });
    assert.equal(chgRes.status, 200);
    await loginAs("private.admin@glassplate.app", "PrivateAdmin2026!");

    // 11. Forgot Password via Email
    const fpEmailRes = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "email", identifier: "owner@lumiere.app" }),
    });
    assert.equal(fpEmailRes.status, 200);
    const fpEmailJson = await fpEmailRes.json();
    assert.ok(fpEmailJson.localPreviewOtp, "Localhost preview OTP should be returned");

    const rpEmailRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "email",
        identifier: "owner@lumiere.app",
        otp: fpEmailJson.localPreviewOtp,
        newPassword: "ResetEmail2026!",
      }),
    });
    assert.equal(rpEmailRes.status, 200);
    await loginAs("owner@lumiere.app", "ResetEmail2026!");

    // 12. Forgot Password via Mobile Number
    const fpMobileRes = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "mobile", identifier: "4158904410" }),
    });
    assert.equal(fpMobileRes.status, 200);
    const fpMobileJson = await fpMobileRes.json();
    assert.ok(fpMobileJson.localPreviewOtp, "Localhost mobile OTP should be returned");

    const rpMobileRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "mobile",
        identifier: "4158904410",
        otp: fpMobileJson.localPreviewOtp,
        newPassword: "ResetMobile2026!",
      }),
    });
    assert.equal(rpMobileRes.status, 200);
    await loginAs("owner@lumiere.app", "ResetMobile2026!");

    console.log("All 12 E2E live HTTP integration & security checks PASSED!");
  } finally {
    server.kill();
  }
}

run().catch((err) => {
  console.error("E2E test failed:", err);
  process.exit(1);
});
