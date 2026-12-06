import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireRole } from "@/lib/auth";
import { sendBrevoEmail } from "@/lib/email";

const testSchema = z.object({
  toEmail: z.string().email(),
  senderEmail: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return auth.error;

  const body = await req.json();
  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid recipient email is required." }, { status: 400 });
  }

  const settings = await db.get<{ platform_name: string; support_email: string }>(
    `SELECT platform_name, support_email FROM platform_settings WHERE id = 1`
  );

  const result = await sendBrevoEmail({
    toEmail: parsed.data.toEmail,
    toName: auth.user.fullName,
    senderEmail: parsed.data.senderEmail || process.env.BREVO_SENDER_EMAIL || settings?.support_email,
    senderName: settings?.platform_name || "GlassPlate",
    subject: "GlassPlate × Brevo Email Integration Active",
    htmlContent: `
      <div style="font-family: -apple-system, sans-serif; padding: 24px; background: #090e1c; color: #f8fafc; border-radius: 16px;">
        <h2 style="margin: 0 0 12px; color: #38bdf8;">GlassPlate Brevo Test Successful</h2>
        <p style="margin: 0 0 8px; color: #cbd5e1;">Your Brevo transactional email integration is active and working.</p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">Sent from Super Admin Control Center.</p>
      </div>
    `,
  });

  if (!result.sent) {
    return NextResponse.json(
      { ok: false, error: result.error || "Brevo rejected the email." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, messageId: result.messageId });
}
