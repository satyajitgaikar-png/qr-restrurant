import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GlassPlate — QR Restaurant Management & Ordering",
  description:
    "Multi-restaurant QR code ordering, kitchen display, staff floor management, payments, and analytics crafted in Apple-inspired Liquid Glass.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="liquid-canvas min-h-screen text-slate-50 antialiased selection:bg-sky-400/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
