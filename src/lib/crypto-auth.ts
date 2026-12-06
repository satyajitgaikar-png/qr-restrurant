import { SignJWT, jwtVerify } from "jose";
import type { SessionUser, UserRole } from "../types/domain.ts";

export const SESSION_COOKIE = "glassplate_session";

function getSecretKey(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ||
    "glassplate-local-dev-secret-key-2026-secure-32chars";
  return new TextEncoder().encode(raw);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    restaurantId: user.restaurantId,
    restaurantSlug: user.restaurantSlug ?? null,
    restaurantName: user.restaurantName ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.id || !payload.role) return null;
    return {
      id: String(payload.id),
      email: String(payload.email ?? ""),
      fullName: String(payload.fullName ?? ""),
      role: payload.role as UserRole,
      restaurantId: payload.restaurantId ? String(payload.restaurantId) : null,
      restaurantSlug: payload.restaurantSlug ? String(payload.restaurantSlug) : null,
      restaurantName: payload.restaurantName ? String(payload.restaurantName) : null,
    };
  } catch {
    return null;
  }
}
