"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, QrCode, Search, Sparkles, StopCircle } from "lucide-react";

interface PublicRestaurant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  cuisine_type: string;
  city: string;
  sampleTables: { table_number: string; label: string; qr_token: string }[];
}

export default function ScanPage() {
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<PublicRestaurant[]>([]);
  const [tokenInput, setTokenInput] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    fetch("/api/public/restaurants")
      .then((r) => r.json())
      .then((d) => setRestaurants(d.restaurants || []))
      .catch(() => {});

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function resolveAndGo(rawValue: string) {
    setError("");
    const cleaned = rawValue.trim();
    if (!cleaned) return;

    // Support either full QR URL (/r/slug/t/token) or bare token
    const urlMatch = cleaned.match(/\/r\/([^/]+)\/t\/([^/?#]+)/);
    if (urlMatch) {
      router.push(`/r/${urlMatch[1]}/t/${urlMatch[2]}`);
      return;
    }

    const res = await fetch(`/api/public/qr/${encodeURIComponent(cleaned)}`);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "QR code not recognized.");
      return;
    }
    router.push(`/r/${data.restaurant.slug}/t/${data.table.qr_token}`);
  }

  async function startCameraScan() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
        };
      }).BarcodeDetector;

      if (BarcodeDetectorCtor && videoRef.current) {
        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        const interval = setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            clearInterval(interval);
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              clearInterval(interval);
              stopCameraScan();
              resolveAndGo(codes[0].rawValue);
            }
          } catch {
            // frame not ready
          }
        }, 450);
      }
    } catch {
      setError(
        "Camera unavailable or permission denied. Enter a table QR token below or pick a live table."
      );
      setScanning(false);
    }
  }

  function stopCameraScan() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="glass-btn-secondary inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            Back to Home
          </Link>
          <Link href="/login" className="text-xs font-medium text-sky-300 hover:underline">
            Staff / Owner Login
          </Link>
        </div>

        <div className="glass-panel rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                Scan Table QR Code
              </h1>
              <p className="mt-1 text-sm text-slate-300/75">
                Point your camera at a table QR card, paste a QR code token, or launch any active table below.
              </p>
            </div>
            {!scanning ? (
              <button
                type="button"
                onClick={startCameraScan}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold"
              >
                <Camera className="h-4 w-4" />
                Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCameraScan}
                className="glass-btn-secondary inline-flex items-center gap-2 rounded-full border-rose-400/40 px-5 py-2.5 text-xs font-semibold text-rose-200"
              >
                <StopCircle className="h-4 w-4" />
                Stop Camera
              </button>
            )}
          </div>

          {scanning && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-white/20 bg-black/50">
              <video ref={videoRef} className="max-h-72 w-full object-cover" muted playsInline />
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              resolveAndGo(tokenInput);
            }}
            className="mt-5 flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Enter table QR token (e.g. lum-t01-sky) or full QR URL..."
                className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
              />
            </div>
            <button
              type="submit"
              className="glass-btn-primary rounded-2xl px-6 py-3 text-sm font-semibold"
            >
              Open Table Menu
            </button>
          </form>
        </div>

        {/* Live Directory */}
        <div className="grid gap-4 sm:grid-cols-2">
          {restaurants.map((rest) => (
            <div key={rest.id} className="glass-panel rounded-3xl p-5">
              <h2 className="text-base font-semibold text-white">{rest.name}</h2>
              <p className="text-xs text-sky-200/80">
                {rest.cuisine_type} • {rest.city}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {rest.sampleTables.map((t) => (
                  <Link
                    key={t.qr_token}
                    href={`/r/${rest.slug}/t/${t.qr_token}`}
                    className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
                  >
                    <QrCode className="h-3.5 w-3.5 text-sky-300" />
                    {t.table_number} — {t.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
