"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Sparkles,
} from "lucide-react";

export default function ForgotPasswordPage() {
  const [channel, setChannel] = useState<"email" | "mobile">("email");
  const [identifier, setIdentifier] = useState("");
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [previewOtp, setPreviewOtp] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfoMsg("");
    setPreviewOtp("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, identifier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send verification code.");
        return;
      }
      setInfoMsg(data.message || "Verification code sent.");
      if (data.localPreviewOtp) {
        setPreviewOtp(data.localPreviewOtp);
      }
      setStep("verify");
    } catch {
      setError("Network error while requesting reset code.");
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          identifier,
          otp: otp.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Password reset failed.");
        return;
      }
      setStep("done");
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
          <span className="inline-flex items-center gap-1 text-xs text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            GlassPlate
          </span>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-white">Reset Password</h1>
        <p className="mt-1 text-sm text-slate-300/75">
          Recover your account using your registered Email or Mobile Number.
        </p>

        {/* Channel Switcher */}
        {step !== "done" && (
          <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setChannel("email");
                setIdentifier("");
                setError("");
                setStep("request");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
                channel === "email"
                  ? "glass-btn-primary font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </button>
            <button
              type="button"
              onClick={() => {
                setChannel("mobile");
                setIdentifier("");
                setError("");
                setStep("request");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition ${
                channel === "mobile"
                  ? "glass-btn-primary font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Phone className="h-3.5 w-3.5" />
              Mobile Number
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {infoMsg && step === "verify" && (
          <div className="mt-4 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-xs text-sky-100">
            {infoMsg}
          </div>
        )}

        {previewOtp && step === "verify" && (
          <div className="mt-3 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-xs text-amber-100">
            Localhost Test Code:{" "}
            <strong className="font-mono text-sm tracking-widest text-white">{previewOtp}</strong>
          </div>
        )}

        {step === "request" && (
          <form onSubmit={requestCode} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {channel === "email" ? "Registered Email Address" : "Registered Mobile Number"}
              </label>
              <div className="relative">
                {channel === "email" ? (
                  <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                ) : (
                  <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                )}
                <input
                  type={channel === "email" ? "email" : "tel"}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    channel === "email" ? "owner@restaurant.com" : "+1 415 890 4410"
                  }
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "Sending Code..." : "Send 6-Digit Reset Code"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {step === "verify" && (
          <form onSubmit={submitReset} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                6-Digit Verification Code
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 font-mono text-sm tracking-widest"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                New Password (8+ chars, letter + number)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "Resetting Password..." : "Reset Password"}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setStep("request")}
              className="w-full text-center text-xs text-slate-400 hover:text-white"
            >
              Request a different code
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-300/40 bg-emerald-400/20">
              <CheckCircle2 className="h-6 w-6 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Password Updated!</h2>
              <p className="mt-1 text-xs text-slate-300/80">
                Your password has been reset securely. Sign in with your new credentials.
              </p>
            </div>
            <Link
              href="/login"
              className="glass-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
            >
              Go to Sign In
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
