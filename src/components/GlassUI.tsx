"use client";

import React from "react";

export function StatusPill({
  children,
  className = "bg-white/10 text-slate-100 border-white/20",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium backdrop-blur-md ${className}`}
    >
      {children}
    </span>
  );
}

export function ModalGlass({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md animate-[fadeIn_0.15s_ease]"
      onClick={onClose}
    >
      <div
        className={`glass-panel w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-3xl p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-slate-300/75">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="glass-btn-secondary flex h-8 w-8 items-center justify-center rounded-full text-sm text-slate-200"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
