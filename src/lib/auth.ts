import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import type { SessionUser, UserRole } from "@/types/domain";
import {
  SESSION_COOKIE,
  createSessionToken,
  verifySessionToken,
} from "./crypto-auth";
import { hashPassword, verifyPassword } from "./password";

export {
  SESSION_COOKIE,
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const session = await getSessionUser();
  if (!session) {
    return {
      error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  // Re-verify live user and restaurant status in DB so suspended accounts are revoked immediately
  const dbUser = await db.get<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    restaurant_id: string | null;
    is_active: number;
  }>(
    `SELECT id, email, full_name, role, restaurant_id, is_active FROM users WHERE id = ?`,
    [session.id]
  );

  if (!dbUser || !dbUser.is_active) {
    return {
      error: NextResponse.json({ error: "Account is inactive or revoked." }, { status: 401 }),
    };
  }

  if (dbUser.restaurant_id) {
    const rest = await db.get<{ is_active: number; subscription_status: string }>(
      `SELECT is_active, subscription_status FROM restaurants WHERE id = ?`,
      [dbUser.restaurant_id]
    );
    if (!rest || !rest.is_active || rest.subscription_status === "suspended") {
      return {
        error: NextResponse.json({ error: "Restaurant access is suspended." }, { status: 403 }),
      };
    }
  }

  if (!allowedRoles.includes(dbUser.role)) {
    return {
      error: NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 }),
    };
  }

  return {
    user: {
      ...session,
      email: dbUser.email,
      fullName: dbUser.full_name,
      role: dbUser.role,
      restaurantId: dbUser.restaurant_id,
    },
  };
}

export function resolveScopedRestaurantId(
  user: SessionUser,
  requestedRestaurantId?: string | null
): string | null {
  if (user.role === "super_admin") {
    return requestedRestaurantId || user.restaurantId || null;
  }
  return user.restaurantId;
}
