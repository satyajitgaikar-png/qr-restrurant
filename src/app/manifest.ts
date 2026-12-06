import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GlassPlate — QR Restaurant Management OS",
    short_name: "GlassPlate",
    description:
      "Multi-restaurant QR code ordering, kitchen display, staff floor, payments, and analytics.",
    start_url: "/",
    display: "standalone",
    background_color: "#05070e",
    theme_color: "#0a1020",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
