import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { sendBrevoEmail, sendSmsOtp } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  channel: z.enum(["email", "mobile"]),
  identifier: z.string().min(4).max(120),
});

function normalizeDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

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
        { error: "Please provide a valid email address or mobile number." },
        { status: 400 }
      );
    }

    const { channel, identifier } = parsed.data;
    const cleaned = identifier.trim();

    let user:
      | { id: string; email: string; phone: string; full_name: string; is_active: number }
      | undefined;

    if (channel === "email") {
      user = await db.get(
        `SELECT id, email, phone, full_name, is_active FROM users WHERE lower(email) = ?`,
        [cleaned.toLowerCase()]
      );
    } else {
      const targetDigits = normalizeDigits(cleaned);
      if (targetDigits.length < 7) {
        return NextResponse.json(
          { error: "Please enter a valid mobile number (at least 7 digits)." },
          { status: 400 }
        );
      }

      const candidates = await db.query<{
        id: string;
        email: string;
        phone: string;
        full_name: string;
        is_active: number;
        restaurant_id: string | null;
      }>(`SELECT id, email, phone, full_name, is_active, restaurant_id FROM users`);

      user = candidates.find((u) => {
        const d = normalizeDigits(u.phone || "");
        if (!d) return false;
        return d === targetDigits || d.endsWith(targetDigits) || targetDigits.endsWith(d);
      });

      // Fallback: match owner by their restaurant's contact phone if users.phone is blank
      if (!user) {
        const rests = await db.query<{ id: string; owner_id: string | null; phone: string }>(
          `SELECT id, owner_id, phone FROM restaurants`
        );
        const matchedRest = rests.find((r) => {
          const d = normalizeDigits(r.phone || "");
          return d && (d === targetDigits || d.endsWith(targetDigits) || targetDigits.endsWith(d));
        });
        if (matchedRest?.owner_id) {
          user = candidates.find((u) => u.id === matchedRest.owner_id);
        }
      }
    }

    const genericResponse = {
      ok: true,
      message:
        channel === "email"
          ? "If an account exists for that email, a 6-digit verification code has been sent."
          : "If an account exists for that mobile number, a 6-digit verification code has been sent.",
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
        [now, user!.id]
      );
      await tx.run(
        `INSERT INTO password_reset_tokens (id, user_id, channel, target, otp_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [tokenId, user!.id, channel, cleaned, hashOtp(otp), expiresAt, now]
      );
    });

    let delivered = false;
    let deliveryNote = "";

    if (channel === "email") {
      const emailRes = await sendBrevoEmail({
        toEmail: user.email,
        toName: user.full_name,
        subject: "GlassPlate Password Reset Verification Code",
        htmlContent: `
          <div style="font-family: -apple-system, sans-serif; padding: 24px; background: #090e1c; color: #f8fafc; border-radius: 16px;">
            <h2 style="margin: 0 0 12px; color: #38bdf8;">Password Reset Code</h2>
            <p style="margin: 0 0 12px; color: #cbd5e1;">Hi ${user.full_name}, use the code below to reset your GlassPlate password. It expires in 15 minutes.</p>
            <div style="display: inline-block; padding: 12px 24px; font-size: 24px; font-weight: bold; letter-spacing: 6px; background: #1e293b; color: #38bdf8; border-radius: 12px;">
              ${otp}
            </div>
          </div>
        `,
      });
      delivered = emailRes.sent;
      if (!emailRes.sent) {
        deliveryNote = emailRes.error || "Email delivery unavailable.";
      }
    } else {
      const smsRes = await sendSmsOtp({
        recipient: user.phone || cleaned,
        content: `Your GlassPlate password reset code is ${otp}. Valid for 15 minutes.`,
      });
      delivered = smsRes.sent;
      if (!smsRes.sent) {
        // Also attempt backup email notification if user has an email
        const emailBackup = await sendBrevoEmail({
          toEmail: user.email,
          toName: user.full_name,
          subject: "GlassPlate Mobile Reset Verification Code",
          htmlContent: `<p>Your GlassPlate password reset code (requested for mobile ${cleaned}) is: <strong>${otp}</strong> (valid 15 mins).</p>`,
        });
        if (emailBackup.sent) {
          delivered = true;
          deliveryNote = "Code delivered to your linked account email.";
        } else {
          deliveryNote = smsRes.error || "SMS gateway not configured.";
        }
      }
    }

    const isLocalHost =
      req.nextUrl.hostname === "localhost" || req.nextUrl.hostname === "127.0.0.1";

    return NextResponse.json({
      ...genericResponse,
      delivered,
      deliveryMethod:
        channel === "email"
          ? delivered
            ? "brevo_email"
            : "none"
          : delivered
          ? deliveryNote.includes("email")
            ? "email_backup"
            : "sms"
          : "none",
      ...(isLocalHost && !delivered
        ? {
            localPreviewOtp: otp,
            deliveryNote: `${deliveryNote} (Localhost test preview enabled)`,
          }
        : {}),
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json({ error: "Failed to initiate password reset." }, { status: 500 });
  }
}
