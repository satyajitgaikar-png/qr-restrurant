import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const auth = await requireRole(["super_admin", "owner"]);
  if ("error" in auth) return auth.error;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const allowed = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
    if (!allowed.has(file.type)) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, WebP, or SVG images are supported." },
        { status: 400 }
      );
    }

    const isEphemeralHost =
      process.env.RENDER === "true" || process.env.PERSIST_UPLOADS_INLINE === "true";
    const maxBytes = isEphemeralHost ? 750 * 1024 : 3 * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: isEphemeralHost
            ? "Image must be under 750KB on cloud instances (or paste an external image URL)."
            : "Image must be under 3MB.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // On ephemeral cloud hosts like Render without attached disk, persist inline data URI in DB
    if (isEphemeralHost) {
      const base64 = buffer.toString("base64");
      return NextResponse.json(
        { url: `data:${file.type};base64,${base64}` },
        { status: 201 }
      );
    }

    const extMap: Record<string, string> = {
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/webp": ".webp",
      "image/svg+xml": ".svg",
    };
    const filename = `img_${crypto.randomBytes(8).toString("hex")}${extMap[file.type] || ".png"}`;
    const uploadDir = path.join(process.cwd(), "public", "uploads");
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, filename), buffer);

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
