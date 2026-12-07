import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { sendBrevoEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
});

function hashOtp(otp: string): string {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`forgot:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many reset requests. Please retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await db.get<{
      id: string;
      email: string;
      full_name: string;
      is_active: number;
    }>(`SELECT id, email, full_name, is_active FROM users WHERE lower(email) = ?`, [email]);

    const genericResponse = {
      ok: true,
      message: "If an account exists for that email, a 6-digit verification code has been sent.",
    };

    if (!user || !user.is_active) {
      return NextResponse.json(genericResponse);
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const tokenId = `rst_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL`,
        [now, user.id]
      );
      await tx.run(
        `INSERT INTO password_reset_tokens (id, user_id, channel, target, otp_hash, expires_at, created_at)
         VALUES (?, ?, 'email', ?, ?, ?, ?)`,
        [tokenId, user.id, user.email, hashOtp(otp), expiresAt, now]
      );
    });

    const emailRes = await sendBrevoEmail({
      toEmail: user.email,
      toName: user.full_name,
      subject: "GlassPlate Password Reset Verification Code",
      htmlContent: `
        <div style="font-family: -apple-system, sans-serif; padding: 24px; background: #0b0c10; color: #f8fafc; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; color: #f5b84c;">Password Reset Code</h2>
          <p style="margin: 0 0 12px; color: #cbd5e1;">Hi ${user.full_name}, use the code below to reset your GlassPlate password. It expires in 15 minutes.</p>
          <div style="display: inline-block; padding: 12px 24px; font-size: 24px; font-weight: bold; letter-spacing: 6px; background: #181b22; color: #f5b84c; border-radius: 12px; border: 1px solid #f5b84c;">
            ${otp}
          </div>
        </div>
      `,
    });

    const isLocalHost =
      req.nextUrl.hostname === "localhost" || req.nextUrl.hostname === "127.0.0.1";

    return NextResponse.json({
      ...genericResponse,
      delivered: emailRes.sent,
      deliveryMethod: emailRes.sent ? "brevo_email" : "none",
      ...(isLocalHost && !emailRes.sent
        ? {
            localPreviewOtp: otp,
            deliveryNote: `${emailRes.error || "Email delivery unavailable."} (Localhost test preview enabled)`,
          }
        : {}),
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json({ error: "Failed to initiate password reset." }, { status: 500 });
  }
}
