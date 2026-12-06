import Link from "next/link";
import { Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white">
          <Sparkles className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-semibold text-white">Page Not Found</h1>
        <p className="mt-2 text-sm text-slate-300/80">
          The page or table QR route you requested could not be found.
        </p>
        <Link
          href="/"
          className="glass-btn-primary mt-6 inline-block rounded-full px-6 py-2.5 text-xs font-semibold"
        >
          Back to GlassPlate
        </Link>
      </div>
    </div>
  );
}
