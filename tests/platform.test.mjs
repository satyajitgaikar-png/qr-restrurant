import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import QRCode from "qrcode";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "glassplate-test-"));
process.env.SQLITE_PATH = path.join(tmpDir, "test.db");
process.env.AUTH_SECRET = "test-secret-key-minimum-32-characters-long";

const { db, ensureDbReady } = await import("../src/db/client.ts");
const { createSessionToken, verifySessionToken } = await import("../src/lib/crypto-auth.ts");
const { verifyPassword, hashPassword } = await import("../src/lib/password.ts");
const { formatE164Phone } = await import("../src/lib/email.ts");

test("1. Database initializes and seeds multi-restaurant data", async () => {
  await ensureDbReady();
  const restaurants = await db.query("SELECT id, slug, name FROM restaurants");
  assert.ok(restaurants.length >= 2, "Should seed at least 2 restaurants");

  const tables = await db.query("SELECT id, qr_token FROM restaurant_tables");
  assert.ok(tables.length >= 6, "Should seed tables with QR tokens");
});

test("2. Authentication: password hashing and JWT session signing/verification", async () => {
  const hash = await hashPassword("SecretPass123!");
  assert.equal(await verifyPassword("SecretPass123!", hash), true);
  assert.equal(await verifyPassword("WrongPass", hash), false);

  const token = await createSessionToken({
    id: "usr_test",
    email: "owner@lumiere.app",
    fullName: "Marcus Sterling",
    role: "owner",
    restaurantId: "rest_lumiere",
    restaurantSlug: "lumiere-sky-bistro",
  });
  const verified = await verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.role, "owner");
  assert.equal(verified.restaurantId, "rest_lumiere");
});

test("3. Dynamic QR code generator produces valid PNG Data URL & SVG", async () => {
  const url = "http://localhost:3000/r/lumiere-sky-bistro/t/lum-t01-sky";
  const dataUrl = await QRCode.toDataURL(url);
  assert.ok(dataUrl.startsWith("data:image/png;base64,"));
  const svg = await QRCode.toString(url, { type: "svg" });
  assert.ok(svg.includes("<svg"));
});

test("4. E.164 phone formatting normalizes Indian and international numbers", () => {
  assert.equal(formatE164Phone("9881295864", "+91"), "+919881295864");
  assert.equal(formatE164Phone("09881295864", "+91"), "+919881295864");
  assert.equal(formatE164Phone("+1 (415) 890-4410", "+91"), "+14158904410");
});
