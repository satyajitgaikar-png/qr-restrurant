import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";
import type { PlatformSettings } from "@/types/domain";

const settingsSchema = z.object({
  platform_name: z.string().min(2).max(60),
  support_email: z.string().email(),
  default_currency: z.string().min(3).max(5),
  tax_rate_percent: z.number().min(0).max(35),
  service_fee_percent: z.number().min(0).max(25),
  allow_self_registration: z.union([z.boolean(), z.number().int().min(0).max(1)]),
  maintenance_mode: z.union([z.boolean(), z.number().int().min(0).max(1)]),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const body = await req.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings values." }, { status: 400 });
  }

  const d = parsed.data;
  await db.run(
    `UPDATE platform_settings
     SET platform_name = ?, support_email = ?, default_currency = ?, tax_rate_percent = ?, service_fee_percent = ?, allow_self_registration = ?, maintenance_mode = ?, updated_at = ?
     WHERE id = 1`,
    [
      d.platform_name.trim(),
      d.support_email.trim(),
      d.default_currency.trim().toUpperCase(),
      d.tax_rate_percent,
      d.service_fee_percent,
      Number(Boolean(d.allow_self_registration)),
      Number(Boolean(d.maintenance_mode)),
      new Date().toISOString(),
    ]
  );

  const settings = await db.get<PlatformSettings>(`SELECT * FROM platform_settings WHERE id = 1`);
  return NextResponse.json({ settings });
}
