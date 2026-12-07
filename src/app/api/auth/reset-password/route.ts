import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { hashPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const resetSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(100)
    .regex(/[A-Za-z]/, "Password must contain at least one letter.")
    .regex(/[0-9]/, "Password must contain at least one number."),
});

function hashOtp(otp: string): string {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`reset:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many verification attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset request." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await db.get<{ id: string; is_active: number }>(
      `SELECT id, is_active FROM users WHERE lower(email) = ?`,
      [email]
    );

    if (!user || !user.is_active) {
      return NextResponse.json(
        { error: "Invalid verification code or account not found." },
        { status: 400 }
      );
    }

    const token = await db.get<{
      id: string;
      otp_hash: string;
      expires_at: string;
      used_at: string | null;
    }>(
      `SELECT id, otp_hash, expires_at, used_at
       FROM password_reset_tokens
       WHERE user_id = ? AND channel = 'email' AND used_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.id]
    );

    if (!token) {
      return NextResponse.json(
        { error: "No active reset code found. Please request a new code." },
        { status: 400 }
      );
    }

    if (new Date(token.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Verification code has expired. Please request a new one." },
        { status: 400 }
      );
    }

    if (token.otp_hash !== hashOtp(parsed.data.otp)) {
      return NextResponse.json({ error: "Incorrect verification code." }, { status: 400 });
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(`UPDATE users SET password_hash = ? WHERE id = ?`, [newHash, user.id]);
      await tx.run(`UPDATE password_reset_tokens SET used_at = ? WHERE id = ?`, [now, token.id]);
    });

    return NextResponse.json({
      ok: true,
      message: "Password updated successfully. You can now sign in with your new password.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json({ error: "Failed to reset password." }, { status: 500 });
  }
}
